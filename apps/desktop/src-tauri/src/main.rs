#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod access;
mod error;
mod export;
mod ffmpeg;
mod media;
mod projects;
mod store;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let store = store::Store::open(&app.path().app_data_dir()?)?;
            app.manage(store);
            app.manage(export::Exports::default());
            app.manage(ffmpeg::Encoders::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            projects::choose_project_folder,
            projects::project_list,
            projects::project_load,
            projects::project_save,
            projects::project_remove,
            projects::project_snapshots,
            projects::setting_get,
            projects::setting_set,
            media::media_pick,
            media::media_create,
            media::media_append,
            media::media_size,
            media::media_read,
            media::media_exists,
            media::media_remove,
            media::media_list,
            export::export_pick,
            export::export_open,
            export::export_write,
            export::export_close,
            ffmpeg::ffmpeg_codecs,
            ffmpeg::ffmpeg_begin,
            ffmpeg::ffmpeg_audio,
            ffmpeg::ffmpeg_start,
            ffmpeg::ffmpeg_frame,
            ffmpeg::ffmpeg_finish,
            ffmpeg::ffmpeg_cancel,
            ffmpeg::ffmpeg_transcode,
        ])
        .run(tauri::generate_context!())
        .expect("the application could not start");
}
