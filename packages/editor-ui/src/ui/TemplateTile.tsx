import { useEffect, useRef, useState } from 'react';
import { buildFrameGraph, drawText } from '@ove/render-engine';
import { createProject, createTrack, fpsValue, type Project } from '@ove/shared-types';
import { templateClips, type TextTemplate } from '../templates';

const W = 288, H = 162;
let scratch: OffscreenCanvas | null = null;

const projectOf = (t: TextTemplate): Project => {
  const p = createProject(t.name);
  p.tracks = templateClips(t, p.settings, 0).map((c) => ({ ...createTrack('text', t.name), clips: [c] }));
  return p;
};
/** Draws a frame with the editor's own text engine, so the tile moves exactly like the finished video. */
function paint(g: CanvasRenderingContext2D, p: Project, frame: number) {
  const { width, height } = p.settings, k = W / width, sheet = (scratch ??= new OffscreenCanvas(W, H)), pen = sheet.getContext('2d')!;
  const back = g.createLinearGradient(0, 0, W, H);
  back.addColorStop(0, '#2b3040');
  back.addColorStop(1, '#12141a');
  g.fillStyle = back;
  g.fillRect(0, 0, W, H);
  for (const n of buildFrameGraph(p, frame)) {
    if (n.kind !== 'clip') continue;
    const l = n.layer;
    drawText(pen, l.clip.text!, W, H, k, l.visibleChars, l.activeWord, l.letters);
    g.save();
    g.globalAlpha = Math.min(1, Math.max(0, l.opacity));
    g.translate(W / 2 + l.x * k, H / 2 + l.y * k);
    g.rotate((l.rotation * Math.PI) / 180);
    g.scale(l.width / width, l.height / height);
    g.drawImage(sheet, -W / 2, -H / 2);
    g.restore();
  }
}

/** A text template shown finished, and played while pointed at or focused. */
export function TemplateTile({ template: t, onClick }: { template: TextTemplate; onClick(): void }) {
  const ref = useRef<HTMLCanvasElement>(null), [on, setOn] = useState(false), [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver((e) => { if (e.at(-1)!.isIntersecting) { setSeen(true); o.disconnect(); } }, { rootMargin: '80px' });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    const g = ref.current!.getContext('2d')!, p = projectOf(t), fps = fpsValue(p.settings.fps), total = Math.round(t.seconds * fps);
    if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) { paint(g, p, Math.round(total * 0.6)); return; }
    const t0 = performance.now();
    let last = -1, id = requestAnimationFrame(function step(now) {
      const f = Math.floor((Math.max(0, now - t0) / 1000) * fps) % total;
      if (f !== last) paint(g, p, (last = f));
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [on, seen, t]);
  return (
    <button type="button" aria-label={`${t.name} template`} onClick={onClick} onPointerEnter={() => setOn(true)} onPointerLeave={() => setOn(false)} onFocus={() => setOn(true)} onBlur={() => setOn(false)} className="group min-w-0 text-left">
      {/* The picture is skipped while out of sight; its box keeps the same size, so nothing jumps. */}
      <span className="block aspect-video w-full overflow-hidden rounded-lg shadow-raised outline-2 -outline-offset-2 outline-transparent [content-visibility:auto] group-hover:outline-text/70"><canvas ref={ref} width={W} height={H} aria-hidden className="block size-full" /></span>
      <span className="block truncate pt-1 pb-0.5">{t.name}</span>
    </button>
  );
}
