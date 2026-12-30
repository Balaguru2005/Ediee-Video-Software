//! Optional FFmpeg support: extra codecs for export and conversion of files the
//! web view cannot decode. FFmpeg runs as a separate process and is never required.
use crate::access::canonical;
use crate::error::{fail, Error, Result};
use crate::media::{body, describe, header, ImportedFile};
use crate::store::Store;
use serde::Deserialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::ipc::Request;
use tauri::State;

#[derive(Deserialize, Clone)]
pub struct Rational {
    num: u32,
    den: u32,
}
#[derive(Deserialize, Clone)]
pub struct Job {
    width: u32,
    height: u32,
    fps: Rational,
    codec: String,
    container: String,
    bitrate: u64,
}
struct Running {
    child: Child,
    stdin: Option<ChildStdin>,
    log: Arc<Mutex<String>>,
}
struct Session {
    job: Job,
    target: PathBuf,
    part: PathBuf,
    audio: Option<PathBuf>,
    running: Option<Running>,
}
type Shared = Arc<Mutex<Session>>;
#[derive(Default)]
pub struct Encoders(Mutex<HashMap<String, Shared>>);

fn command(program: &Path) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // No console window.
    }
    c
}

/// Looks for OVE_FFMPEG, then a copy beside the app, then the PATH.
fn find() -> Option<&'static PathBuf> {
    static FOUND: OnceLock<Option<PathBuf>> = OnceLock::new();
    FOUND
        .get_or_init(|| {
            let name = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
            let beside = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join(name)));
            [std::env::var_os("OVE_FFMPEG").map(PathBuf::from), beside, Some(PathBuf::from(name))]
                .into_iter()
                .flatten()
                .find(|p| command(p).arg("-version").stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success()))
        })
        .as_ref()
}
fn need() -> Result<&'static PathBuf> {
    find().ok_or_else(|| Error::Message("FFmpeg was not found. Install it, or set OVE_FFMPEG to its location.".into()))
}

/// Encoders to try for each codec, hardware first.
fn candidates(codec: &str) -> &'static [&'static str] {
    match codec {
        "h264" => &["h264_nvenc", "h264_qsv", "h264_amf", "h264_videotoolbox", "libx264", "libopenh264"],
        "h265" => &["hevc_nvenc", "hevc_qsv", "hevc_amf", "hevc_videotoolbox", "libx265"],
        "av1" => &["av1_nvenc", "av1_qsv", "av1_amf", "libsvtav1", "libaom-av1"],
        "vp9" => &["libvpx-vp9"],
        _ => &[],
    }
}
/// First encoder that really works here; being listed does not mean the hardware exists.
fn encoder(codec: &str) -> Option<&'static str> {
    static CACHE: OnceLock<Mutex<HashMap<String, Option<&'static str>>>> = OnceLock::new();
    let ff = find()?;
    let mut cache = CACHE.get_or_init(Default::default).lock().unwrap();
    *cache.entry(codec.to_string()).or_insert_with(|| {
        candidates(codec).iter().copied().find(|e| {
            command(ff)
                .args(["-v", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.1", "-frames:v", "1", "-pix_fmt", "yuv420p", "-c:v", e, "-f", "null", "-"])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .is_ok_and(|s| s.success())
        })
    })
}

fn encode_args(job: &Job, encoder: &str, audio: Option<&Path>, out: &Path) -> Result<Vec<String>> {
    let muxer = match job.container.as_str() {
        "mp4" => "mp4",
        "mov" => "mov",
        "mkv" => "matroska",
        "webm" => "webm",
        "avi" => "avi",
        _ => return fail("Unsupported file format."),
    };
    if !(16..=8192).contains(&job.width) || !(16..=8192).contains(&job.height) || job.fps.num == 0 || job.fps.den == 0 {
        return fail("Unsupported video size or frame rate.");
    }
    let mut a: Vec<String> = ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s"].map(String::from).to_vec();
    a.extend([format!("{}x{}", job.width, job.height), "-r".into(), format!("{}/{}", job.fps.num, job.fps.den), "-i".into(), "pipe:0".into()]);
    if let Some(w) = audio {
        a.extend(["-i".into(), w.to_string_lossy().into(), "-c:a".into()]);
        a.push(match muxer { "webm" => "libopus", "avi" => "libmp3lame", _ => "aac" }.into());
        a.extend(["-b:a", "192k"].map(String::from));
    }
    a.extend(["-c:v".into(), encoder.into(), "-b:v".into(), job.bitrate.to_string()]);
    a.extend(["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"].map(String::from));
    if job.codec == "h265" && matches!(muxer, "mp4" | "mov") {
        a.extend(["-tag:v", "hvc1"].map(String::from));
    }
    if matches!(muxer, "mp4" | "mov") {
        a.extend(["-movflags", "+faststart"].map(String::from));
    }
    a.extend(["-f".into(), muxer.into(), out.to_string_lossy().into()]);
    Ok(a)
}

fn get(encoders: &Encoders, id: &str) -> Result<Shared> {
    encoders.0.lock().unwrap().get(id).cloned().ok_or_else(|| Error::Message("This export has ended.".into()))
}

#[tauri::command(async)]
pub fn ffmpeg_codecs() -> Vec<&'static str> {
    ["h264", "h265", "av1", "vp9"].into_iter().filter(|c| encoder(c).is_some()).collect()
}
#[tauri::command(async)]
pub fn ffmpeg_begin(store: State<Store>, encoders: State<Encoders>, job: Job, locator: String, has_audio: bool) -> Result<String> {
    need()?;
    let target = store.exportable(&locator)?;
    let id = uuid::Uuid::new_v4().to_string();
    let mut part = target.clone().into_os_string();
    part.push(".part");
    let audio = has_audio.then(|| store.media_dir.join(format!("{id}.wav")));
    if let Some(a) = &audio {
        std::fs::File::create_new(a)?;
    }
    encoders.0.lock().unwrap().insert(id.clone(), Arc::new(Mutex::new(Session { job, target, part: part.into(), audio, running: None })));
    Ok(id)
}
#[tauri::command(async)]
pub fn ffmpeg_audio(encoders: State<Encoders>, request: Request) -> Result<()> {
    let s = get(&encoders, &header(&request, "x-session")?)?;
    let s = s.lock().unwrap();
    let Some(a) = &s.audio else { return fail("This export has no audio.") };
    std::fs::OpenOptions::new().append(true).open(a)?.write_all(body(&request)?)?;
    Ok(())
}
#[tauri::command(async)]
pub fn ffmpeg_start(encoders: State<Encoders>, session: String) -> Result<()> {
    let s = get(&encoders, &session)?;
    let mut s = s.lock().unwrap();
    let enc = encoder(&s.job.codec).ok_or_else(|| Error::Message("FFmpeg cannot encode this codec on this computer.".into()))?;
    let args = encode_args(&s.job, enc, s.audio.as_deref(), &s.part)?;
    let mut child = command(need()?).args(args).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn()?;
    let log = Arc::new(Mutex::new(String::new()));
    if let Some(mut err) = child.stderr.take() {
        // Drained on its own thread: a full pipe would stall the encoder.
        let log = log.clone();
        std::thread::spawn(move || {
            let mut buf = [0u8; 4096];
            while let Ok(n) = err.read(&mut buf) {
                if n == 0 { break }
                let mut l = log.lock().unwrap();
                if l.len() < 16_384 { l.push_str(&String::from_utf8_lossy(&buf[..n])) }
            }
        });
    }
    let stdin = child.stdin.take();
    s.running = Some(Running { child, stdin, log });
    Ok(())
}
#[tauri::command(async)]
pub fn ffmpeg_frame(encoders: State<Encoders>, request: Request) -> Result<()> {
    let s = get(&encoders, &header(&request, "x-session")?)?;
    let mut s = s.lock().unwrap();
    let data = body(&request)?;
    if data.len() != s.job.width as usize * s.job.height as usize * 4 {
        return fail("Frame has the wrong size.");
    }
    let Some(r) = s.running.as_mut() else { return fail("The encoder is not running.") };
    let ok = r.stdin.as_mut().is_some_and(|i| i.write_all(data).is_ok());
    if ok { Ok(()) } else { fail(format!("FFmpeg stopped: {}", r.log.lock().unwrap().trim())) }
}
#[tauri::command(async)]
pub fn ffmpeg_finish(encoders: State<Encoders>, session: String) -> Result<()> {
    let s = get(&encoders, &session)?;
    let mut s = s.lock().unwrap();
    let Some(mut r) = s.running.take() else { return fail("The encoder is not running.") };
    drop(r.stdin.take());
    if !r.child.wait()?.success() {
        return fail(format!("FFmpeg failed: {}", r.log.lock().unwrap().trim()));
    }
    std::fs::rename(&s.part, &s.target)?;
    if let Some(a) = &s.audio {
        let _ = std::fs::remove_file(a);
    }
    encoders.0.lock().unwrap().remove(&session);
    Ok(())
}
#[tauri::command(async)]
pub fn ffmpeg_cancel(encoders: State<Encoders>, session: String) -> Result<()> {
    let Some(s) = encoders.0.lock().unwrap().remove(&session) else { return Ok(()) };
    let mut s = s.lock().unwrap();
    if let Some(mut r) = s.running.take() {
        let _ = r.child.kill();
        let _ = r.child.wait();
    }
    let _ = std::fs::remove_file(&s.part);
    if let Some(a) = &s.audio {
        let _ = std::fs::remove_file(a);
    }
    Ok(())
}
#[tauri::command(async)]
pub fn ffmpeg_transcode(store: State<Store>, locator: String) -> Result<ImportedFile> {
    let source = store.readable(&locator)?;
    let enc = encoder("h264").ok_or_else(|| Error::Message("This file needs converting, but FFmpeg was not found.".into()))?;
    let out = store.media_dir.join(format!("{}.mp4", uuid::Uuid::new_v4()));
    let done = command(need()?)
        // Local files only: a crafted playlist must not reach the network.
        .args(["-y", "-v", "error", "-protocol_whitelist", "file,pipe", "-i"])
        .arg(&source)
        .args(["-map", "0:v:0?", "-map", "0:a:0?", "-c:v", enc, "-b:v", "20M", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p", "-g", "30", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart"])
        .arg(&out)
        .stdin(Stdio::null())
        .output()?;
    if !done.status.success() {
        let _ = std::fs::remove_file(&out);
        return fail("FFmpeg could not convert this file. It may be damaged.");
    }
    describe(&canonical(&out)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn job(container: &str, codec: &str) -> Job {
        Job { width: 1280, height: 720, fps: Rational { num: 30000, den: 1001 }, codec: codec.into(), container: container.into(), bitrate: 5_000_000 }
    }

    #[test]
    fn builds_arguments_for_each_container() {
        let a = encode_args(&job("mp4", "h265"), "libx265", Some(Path::new("a.wav")), Path::new("o.part")).unwrap().join(" ");
        for part in ["-s 1280x720", "-r 30000/1001", "-c:a aac", "-tag:v hvc1", "-f mp4 o.part"] {
            assert!(a.contains(part), "{part} missing from {a}");
        }
        let b = encode_args(&job("webm", "vp9"), "libvpx-vp9", None, Path::new("o")).unwrap().join(" ");
        assert!(!b.contains("-c:a") && !b.contains("movflags"));
        assert!(encode_args(&job("exe", "h264"), "libx264", None, Path::new("o")).is_err());
    }
}
