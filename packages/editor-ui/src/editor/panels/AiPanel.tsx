import { useEffect, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { compatibility, downloadSize, LANGUAGES, MODELS, spokenLanguage, VOICES, type Detection, type ModelPurpose } from '@ove/ai-engine';
import * as A from '../../state/ai';
import * as C from '../../state/commands';
import { adapter } from '../../state/session';
import { errorText, toast, useEditor } from '../../state/store';
import { Button, IconButton, Section, Select, Slider } from '../../ui/controls';

const size = (n: number) => `${Math.round(n / 1e6)} MB`;

export function AiPanel() {
  const n = useEditor((s) => s.selection.length), busy = useEditor((s) => s.tasks.length > 0), { installed } = A.useModels();
  const [sens, setSens] = useState(0.5), [lang, setLang] = useState(''), [asr, setAsr] = useState(''), [text, setText] = useState(''), [voice, setVoice] = useState<string>('af_heart'), [speed, setSpeed] = useState(1), [found, setFound] = useState<Detection[]>([]);
  useEffect(() => { void A.refreshModels(); void adapter().settings.get<string>('speechLanguage').then((l) => { if (LANGUAGES.some(([k]) => k === l)) setLang(l!); }, () => {}); }, []);
  const chooseLang = (l: string) => { setLang(l); void adapter().settings.set('speechLanguage', l).catch(() => {}); };
  // A model made for the chosen language comes first; one made for another language is not offered.
  const spoken = spokenLanguage(lang), models = MODELS.filter((m) => m.purpose === 'speech-recognition' && (!m.language || m.language === spoken)).sort((a, b) => +!!b.language - +!!a.language);
  const special = models.find((m) => m.language), ready = models.filter((m) => installed.includes(m.id)), pick = ready.some((m) => m.id === asr) ? asr : (ready.find((m) => m.language) ?? ready.find((m) => m.id === 'whisper-base') ?? ready[0])?.id;
  return (
    <>
      <p className="border-b border-line p-3 text-dim">Everything here runs on this device. Only model downloads use the internet, and only when you press Download.</p>
      <Section title="Automatic subtitles">
        <Gate purpose="speech-recognition">
          <Select label="Language" value={lang} options={LANGUAGES} onChange={chooseLang} />
          {!!ready.length && <Select label="Model" value={pick ?? ''} options={ready.map((m) => [m.id, m.name] as const)} onChange={setAsr} />}
          {special && !installed.includes(special.id) && <div className="my-1.5 grid gap-1.5 rounded-lg bg-bg p-2.5"><p className="text-dim">{ready.length ? 'The other models make many mistakes in Tamil.' : 'Tamil needs its own model.'}</p><Button disabled={busy} className="h-auto! min-h-8 py-1 whitespace-normal!" onClick={() => A.installModel(special.id)}>Download {special.name} ({size(downloadSize(special))})</Button></div>}
          <Button className="mt-1 w-full" disabled={!n || busy || !pick} onClick={() => A.autoSubtitles(pick!, lang)}>Create subtitles from clip</Button>
        </Gate>
      </Section>
      <Section title="Remove background"><Gate purpose="background-removal"><p className="mb-2 text-dim">Works best on people. Turn it off or on later under Mask.</p><Button className="w-full" disabled={!n || busy} onClick={A.removeBackground}>Cut out the person</Button><Button className="mt-1.5 w-full" disabled={!n || busy} onClick={C.separateSubject}>Separate person, keep background</Button></Gate></Section>
      <Section title="Track and reframe">
        <Gate purpose="object-detection">
          <Button className="w-full" disabled={!n || busy} onClick={A.smartReframe}>Keep subject in frame</Button>
          <p className="my-2 text-dim">To pin text or an image to an object, select the video and the overlay, then choose the object.</p>
          <Button className="w-full" disabled={!n || busy} onClick={async () => setFound((await A.findObjects()) ?? [])}>Find objects at playhead</Button>
          {!!found.length && <ul className="mt-2 grid gap-1">{found.map((d, i) => <li key={i}><Button variant="ghost" className="w-full justify-between bg-bg" disabled={busy} onClick={() => A.followObject(d)}><span className="capitalize">{d.label}</span><span className="text-dim">{Math.round(d.score * 100)}% sure</span></Button></li>)}</ul>}
        </Gate>
      </Section>
      <Section title="Narration">
        <Gate purpose="text-to-speech">
          <textarea aria-label="Narration text" value={text} maxLength={5000} rows={4} placeholder="Type English text to speak" onChange={(e) => setText(e.target.value)} className="mb-1 w-full resize-y rounded bg-bg p-2" />
          <Select label="Voice" value={voice} options={VOICES} onChange={setVoice} />
          <Slider label="Speed" value={speed} min={0.5} max={2} step={0.05} reset={1} onChange={setSpeed} onEnd={() => {}} />
          <Button className="mt-1 w-full" disabled={!text.trim() || busy} onClick={() => A.narrate(text, voice, speed)}>Add narration at playhead</Button>
        </Gate>
      </Section>
      <Section title="Enhance image" open={false}><Gate purpose="image-upscale"><Button className="w-full" disabled={!n || busy} onClick={A.enhanceImage}>Double size and restore detail</Button></Gate></Section>
      <Section title="Scene detection"><Slider label="Sensitivity" value={sens} min={0} max={1} onChange={setSens} onEnd={() => {}} reset={0.5} /><Button className="mt-1 w-full" disabled={!n || busy} onClick={() => C.detectScenes(sens)}>Split at scene changes</Button></Section>
      <ModelManager />
    </>
  );
}

/** Shows a tool once one of its models is installed; until then, offers the download with its size. */
function Gate({ purpose, children }: { purpose: ModelPurpose; children: ReactNode }) {
  const { installed, ready } = A.useModels(), busy = useEditor((s) => s.tasks.length > 0), all = MODELS.filter((m) => m.purpose === purpose);
  if (!ready) return null;
  if (all.some((m) => installed.includes(m.id))) return children;
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5"><p className="text-dim">Needs a model, downloaded once and kept on this device.</p>{all.map((m) => <Button key={m.id} disabled={busy} title={m.description} className="h-auto! min-h-8 py-1 whitespace-normal!" onClick={() => A.installModel(m.id)}>Download {m.name}{m.language ? ', for Thanglish' : ''} ({size(downloadSize(m))})</Button>)}</div>;
}

function ModelManager() {
  const { installed } = A.useModels(), busy = useEditor((s) => s.tasks.length > 0);
  return (
    <Section title="AI models" open={false}>
      <ul className="grid gap-4">{MODELS.map((m) => { const on = installed.includes(m.id), c = compatibility(m); return (
        <li key={m.id}>
          <div className="flex items-center gap-2"><h4 className="flex-1 font-semibold">{m.name}</h4>{on ? <IconButton icon={Trash2} label={`Delete ${m.name}`} disabled={busy} onClick={() => A.uninstallModel(m.id).catch((e) => toast(errorText(e), 'error'))} /> : <Button className="h-6 px-2 text-xs" disabled={busy || !c.ok} onClick={() => A.installModel(m.id)}>Download</Button>}</div>
          <p className="text-dim">{m.description}</p>
          <p className="text-xs text-dim">{size(downloadSize(m))}{on ? ', installed' : ''}. {m.hardware}. {c.note} License: {m.license}. <a className="underline" href={m.source} target="_blank" rel="noreferrer">Source</a></p>
        </li>); })}</ul>
    </Section>
  );
}
