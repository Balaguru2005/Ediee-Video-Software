import { useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { updateTrack } from '@ove/timeline-engine';
import * as C from '../../state/commands';
import { edit, finishGesture, useEditor, useProject } from '../../state/store';
import { pickMedia } from '../../state/media';
import { Button, Check, Select, Slider } from '../../ui/controls';

export function AudioPanel() {
  const [rec, setRec] = useState(false), [every, setEvery] = useState(2), n = useEditor((s) => s.selection.length), tracks = useProject((p) => p.tracks);
  const audible = tracks.filter((t) => t.kind !== 'text');
  return (
    <div className="grid gap-5 p-3">
      <section><h3 className="mb-1.5 font-semibold">Voiceover</h3>
        <Button className="w-full" variant={rec ? 'danger' : 'plain'} onClick={() => void C.toggleRecording(setRec)}>{rec ? <Square size={14} aria-hidden /> : <Mic size={15} aria-hidden />}{rec ? 'Stop recording' : 'Record microphone'}</Button>
        <p className="mt-1.5 text-dim">{rec ? 'Recording. Use headphones so playback is not picked up.' : 'Starts at the playhead. The recording stays on this device.'}</p></section>
      <section><h3 className="mb-1.5 font-semibold">Tools</h3><div className="grid gap-1.5">
        <Button onClick={() => pickMedia(['.wav', '.mp3', '.aac', '.m4a', '.ogg', '.flac'])}>Import audio</Button>
        <Button disabled={!n} onClick={C.detachAudio}>Detach audio from video</Button>
        <Button disabled={!n} onClick={C.detectBeats}>Mark the beat</Button>
        <div className="flex gap-1.5"><Button className="flex-1" disabled={n < 2} title="Select the music and the clips to cut" onClick={() => C.cutToBeat(every)}>Cut clips to the beat</Button><Select hideLabel label="Beats per clip" value={String(every)} options={[['1', 'Every beat'], ['2', 'Every 2'], ['4', 'Every 4']]} onChange={(v) => setEvery(Number(v))} /></div>
        <Button disabled={n < 2} title="Select two clips that recorded the same sound" onClick={C.syncAudio}>Synchronize two clips</Button>
      </div></section>
      <section><h3 className="mb-1.5 font-semibold">Mixer</h3>
        {audible.map((t) => <div key={t.id} className="mb-2"><Slider label={t.name} value={t.volume} min={0} max={2} reset={1} onChange={(volume) => edit('Track volume', (p) => updateTrack(p, t.id, { volume }), `tv:${t.id}`)} onEnd={finishGesture} /><Check label="Lower ducked clips while this plays" checked={t.duckSource} onChange={(duckSource) => edit('Ducking source', (p) => updateTrack(p, t.id, { duckSource }))} /></div>)}</section>
    </div>
  );
}
