import { useRef } from 'react';
import { ANIMATABLE, type AnimatableProperty } from '@ove/shared-types';
import { moveKeyframe, toggleKeyframe } from '@ove/timeline-engine';
import { session } from '../../state/session';
import { edit, finishGesture, project, useEditor, useProject } from '../../state/store';
import { openMenu } from '../../ui/Menu';
import { HEADER } from './Timeline';

/** One lane per animated property of the selected clip, aligned with the timeline above. */
export function KeyframeLanes({ scrollLeft }: { scrollLeft: number }) {
  const sel = useEditor((s) => s.selection), z = useEditor((s) => s.pxPerFrame), clip = useProject((p) => (sel.length === 1 ? p.tracks.flatMap((t) => t.clips).find((c) => c.id === sel[0]) : undefined));
  const drag = useRef<{ base: ReturnType<typeof project>; x: number; frame: number; prop: AnimatableProperty; key: string } | null>(null), props = clip ? ANIMATABLE.filter((k) => clip.keyframes[k]?.length) : [];
  if (!clip || !props.length) return null;
  return (
    <div aria-label="Keyframes" role="group" className="max-h-28 shrink-0 overflow-x-hidden overflow-y-auto border-t border-line bg-bg">
      {props.map((prop) => (
        <div key={prop} className="flex h-5 border-b border-panel">
          <span className="z-10 shrink-0 border-r border-line bg-panel px-3 text-[13px] leading-5 text-dim capitalize" style={{ width: HEADER }}>{prop}</span>
          <div className="relative flex-1 overflow-hidden">
            <div className="absolute inset-y-0 bg-raised/60" style={{ left: clip.start * z - scrollLeft, width: clip.duration * z }} />
            {clip.keyframes[prop]!.filter((k) => k.frame >= 0 && k.frame < clip.duration).map((k, i) => (
              <button key={i} type="button" aria-label={`${prop} keyframe at frame ${k.frame}`} className="absolute top-1/2 size-2.5 -translate-1/2 rotate-45 cursor-ew-resize touch-none bg-accent" style={{ left: (clip.start + k.frame) * z - scrollLeft }}
                onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { base: project(), x: e.clientX, frame: k.frame, prop, key: `kf:${crypto.randomUUID()}` }; }}
                onPointerMove={(e) => { const d = drag.current, by = d ? Math.round((e.clientX - d.x) / z) : 0; if (d) edit('Move keyframe', () => (by ? moveKeyframe(d.base, clip.id, prop, d.frame, d.frame + by) : d.base), d.key); }}
                onPointerUp={() => { drag.current = null; finishGesture(); }} onClick={() => session().seek(clip.start + k.frame)}
                onContextMenu={(e) => openMenu(e, [{ label: 'Delete keyframe', danger: true, onSelect: () => edit('Delete keyframe', (p) => toggleKeyframe(p, clip.id, prop, clip.start + k.frame)) }])} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
