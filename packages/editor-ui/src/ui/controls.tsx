import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';

/** Shared look of every place to type. */
export const FIELD = 'h-8 w-full min-w-0 rounded-lg bg-bg px-2.5 shadow-sunk';
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Button({ variant = 'plain', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'plain' | 'primary' | 'danger' | 'ghost' }) {
  const v = { plain: 'bg-raised shadow-raised hover:bg-line active:shadow-sunk', primary: 'bg-linear-to-b from-[#ffd666] to-[#ffb81c] text-ink font-semibold shadow-[inset_0_1px_0_rgb(255_255_255_/_0.55),0_6px_20px_-6px_rgb(255_184_28_/_0.55)] hover:from-[#ffe08a] hover:to-[#ffc53d] active:from-[#ffb81c]', danger: 'bg-danger/15 text-danger hover:bg-danger/25', ghost: 'hover:bg-raised' }[variant];
  return <button type="button" {...p} className={cx('inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 transition-colors disabled:pointer-events-none disabled:opacity-40', v, className)} />;
}
export function IconButton({ icon: Icon, label, active, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; active?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={active} {...p}
      className={cx('grid size-8 shrink-0 place-items-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-40', active ? 'bg-accent/15 text-accent' : 'text-dim hover:bg-raised hover:text-text', className)}>
      <Icon size={17} aria-hidden />
    </button>
  );
}

export function NumberInput({ value, onChange, onEnd, min = -Infinity, max = Infinity, step = 1, label, className }: { value: number; onChange(v: number): void; onEnd?(): void; min?: number; max?: number; step?: number; label: string; className?: string }) {
  const digits = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)), text = String(+value.toFixed(digits));
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => { const n = Number(draft); if (draft !== null && draft.trim() && Number.isFinite(n) && draft !== text) onChange(Math.min(max, Math.max(min, n))); setDraft(null); onEnd?.(); };
  return (
    <input aria-label={label} inputMode="decimal" value={draft ?? text} onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value)} onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setDraft(null); onChange(Math.min(max, Math.max(min, +(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)).toFixed(6)))); }
      }}
      className={cx('h-7 w-14 rounded-md bg-bg px-1.5 shadow-sunk text-right tabular-nums outline-line focus:outline focus:outline-1 focus:outline-accent', className)} />
  );
}

/** Slider with an exact number beside it. Double-click the label to reset. */
export function Slider({ label, value, min, max, step = 0.01, onChange, onEnd, reset, after }: { label: string; value: number; min: number; max: number; step?: number; onChange(v: number): void; onEnd(): void; reset?: number; after?: ReactNode }) {
  const id = useId(), at = (v: number) => (Math.min(1, Math.max(0, (v - min) / (max - min))) * 100), zero = at(min < 0 ? 0 : reset ?? min), now = at(value);
  return (
    <div className="grid grid-cols-[6rem_1fr_auto] items-center gap-2 py-0.5">
      <label htmlFor={id} title={reset === undefined ? undefined : 'Double-click to reset'} onDoubleClick={() => { if (reset !== undefined) { onChange(reset); onEnd(); } }} className="truncate text-dim">{label}</label>
      <input id={id} type="range" className="min-w-0" style={{ '--from': `${Math.min(zero, now)}%`, '--to': `${Math.max(zero, now)}%` } as CSSProperties} value={Math.min(max, Math.max(min, value))} min={min} max={max} step={step} onChange={(e) => onChange(+e.target.value)} onPointerUp={onEnd} onKeyUp={onEnd} />
      <span className="flex items-center gap-0.5"><NumberInput label={`${label} value`} value={value} min={min} max={max} step={step} onChange={onChange} onEnd={onEnd} />{after}</span>
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange(v: T): void; hideLabel?: boolean }) {
  const id = useId();
  return (
    <div className={cx('grid items-center gap-2', !hideLabel && 'py-0.5 grid-cols-[6rem_1fr]')}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'truncate text-dim'}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-8 min-w-0 rounded-lg bg-raised px-2.5 shadow-raised hover:bg-line">{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </div>
  );
}
export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean }) {
  return <label className={cx('flex items-center gap-2 py-1', disabled && 'opacity-40')}><input type="checkbox" disabled={disabled} checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}
export function Color({ label, value, onChange, onEnd }: { label: string; value: string; onChange(v: string): void; onEnd(): void }) {
  const id = useId();
  return <div className="grid grid-cols-[6rem_1fr] items-center gap-2 py-0.5"><label htmlFor={id} className="text-dim">{label}</label><input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)} onBlur={onEnd} className="h-8 w-14 rounded-md bg-raised p-1" /></div>;
}
export function Section({ title, children, actions, open: initial = true }: { title: string; children: ReactNode; actions?: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <section className="border-b border-line">
      <div className="flex h-10 items-center gap-0.5 pr-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-full flex-1 items-center gap-1.5 pl-2 text-left font-semibold"><ChevronRight size={14} className={cx('text-dim transition-transform', open && 'rotate-90')} aria-hidden />{title}</button>
        {actions}
      </div>
      {open && <div className="px-3 pb-4">{children}</div>}
    </section>
  );
}
export function Dialog({ title, onClose, children, wide }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className={cx('m-auto w-[calc(100%-2rem)] rounded-2xl bg-panel text-text shadow-float backdrop:bg-black/50 backdrop:backdrop-blur-sm', wide ? 'max-w-2xl' : 'max-w-md')}>
      <div className="p-6"><h2 id={id} className="mb-4 text-xl font-semibold">{title}</h2>{children}</div>
    </dialog>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="px-5 py-8 text-dim"><p className="mb-1 text-base font-semibold text-text">{title}</p>{children}</div>;
}
export { cx };
