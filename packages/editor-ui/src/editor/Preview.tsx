import { useEffect, useRef, useState } from 'react';
import { ChevronFirst, ChevronLast, Gauge, Maximize, Minimize, Pause, Play, StepBack, StepForward, Volume2, VolumeX } from 'lucide-react';
import { formatTimecode, projectDuration } from '@ove/shared-types';
import { useShallow } from 'zustand/react/shallow';
import { lastFrame } from '../state/commands';
import { session } from '../state/session';
import { getEditor, setEditor, useEditor, useProject } from '../state/store';
import { IconButton, Select } from '../ui/controls';
import { TransformOverlay } from './TransformOverlay';

const Clock = () => { const at = useEditor((s) => s.playhead), fps = useProject((p) => p.settings.fps); return <>{formatTimecode(at, fps)}</>; };

export function Preview() {
  const host = useRef<HTMLDivElement>(null), area = useRef<HTMLDivElement>(null), room = useRef<HTMLElement>(null), [full, setFull] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const { width, height, fps } = useProject((p) => p.settings), total = useProject((p) => projectDuration(p.tracks));
  const { playing, previewScale, volume, useProxies } = useEditor(useShallow((s) => ({ playing: s.playing, previewScale: s.previewScale, volume: s.volume, useProxies: s.useProxies })));
  useEffect(() => {
    const c = session().canvas;
    c.className = 'block size-full';
    host.current!.prepend(c);
    return () => c.remove();
  }, []);
  useEffect(() => {
    const el = area.current!;
    const fit = () => { const r = el.getBoundingClientRect(), k = Math.min((r.width - 16) / width, (r.height - 12) / height); setBox({ w: Math.max(0, width * k), h: Math.max(0, height * k) }); };
    const o = new ResizeObserver(fit);
    o.observe(el);
    fit();
    return () => o.disconnect();
  }, [width, height]);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === room.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const step = (n: number) => session().seek(getEditor().playhead + n);
  return (
    <section ref={room} aria-label="Preview" className={`flex min-w-0 flex-1 flex-col ${full ? 'bg-black' : ''}`}>
      <div ref={area} className="grid min-h-0 flex-1 place-items-center overflow-hidden">
        <div ref={host} className="relative shadow-[0_0_0_1px_rgb(255_255_255_/_0.07),0_18px_50px_-12px_#000]" style={{ width: box.w, height: box.h }}><TransformOverlay scale={box.w / width} /></div>
      </div>
      <div className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 max-md:grid-cols-[1fr_auto] max-sm:gap-1 max-sm:px-2">
        <span className="truncate text-dim tabular-nums"><span data-testid="timecode" className="text-[17px] font-semibold text-text"><Clock /></span><span className="text-[13px] max-sm:hidden"> / {formatTimecode(total, fps)}</span></span>
        <div className="flex items-center gap-0.5 rounded-full bg-panel px-1 shadow-panel">
          <IconButton icon={ChevronFirst} label="Go to start (Home)" onClick={() => session().seek(0)} />
          <IconButton icon={StepBack} label="Previous frame (Left)" onClick={() => step(-1)} />
          <IconButton icon={playing ? Pause : Play} label={playing ? 'Pause (Space)' : 'Play (Space)'} className="mx-0.5 size-10! rounded-full! bg-linear-to-b from-white to-[#d6d7da] text-bg! shadow-[0_4px_14px_-2px_rgb(0_0_0_/_0.6)] transition-transform hover:scale-105 active:scale-95 [&>svg]:fill-current disabled:from-raised disabled:to-raised disabled:text-dim!" disabled={!total} onClick={() => session().toggle()} />
          <IconButton icon={StepForward} label="Next frame (Right)" onClick={() => step(1)} />
          <IconButton icon={ChevronLast} label="Go to end (End)" onClick={() => session().seek(lastFrame())} />
        </div>
        <div className="flex items-center justify-end gap-1 max-md:hidden">
          <IconButton icon={Gauge} label="Use proxies for smoother playback" active={useProxies} onClick={() => setEditor({ useProxies: !useProxies })} />
          <IconButton icon={volume ? Volume2 : VolumeX} label={volume ? 'Mute preview' : 'Unmute preview'} onClick={() => { const v = volume ? 0 : 1; setEditor({ volume: v }); session().player.setVolume(v); }} />
          <Select hideLabel label="Preview quality" value={String(previewScale)} options={[['1', 'Full'], ['0.5', 'Half'], ['0.25', 'Quarter']]} onChange={(v) => setEditor({ previewScale: +v })} />
          <IconButton icon={full ? Minimize : Maximize} label={full ? 'Leave full screen' : 'Full screen'} onClick={() => void (full ? document.exitFullscreen() : room.current!.requestFullscreen()).catch(() => {})} />
        </div>
      </div>
    </section>
  );
}
