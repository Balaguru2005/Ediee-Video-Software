export function Resizer({ axis, label, onMove }: { axis: 'x' | 'y'; label: string; onMove(delta: number): void }) {
  return (
    <div role="separator" aria-label={label} aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'} tabIndex={0}
      className={`shrink-0 rounded-full transition-colors hover:bg-line focus-visible:bg-accent ${axis === 'x' ? 'w-2 cursor-col-resize max-lg:hidden' : 'h-2 cursor-row-resize'}`}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onMove(axis === 'x' ? e.movementX : e.movementY); }}
      onKeyDown={(e) => { const k = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']; if (k.includes(e.key)) { e.preventDefault(); e.stopPropagation(); onMove(e.key === k[1] ? 16 : -16); } }} />
  );
}
