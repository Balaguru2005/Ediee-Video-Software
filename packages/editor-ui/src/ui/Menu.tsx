import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';

export type MenuItem = { label: string; onSelect(): void; shortcut?: string; disabled?: boolean; danger?: boolean } | '-';
const useMenu = create<{ at: { x: number; y: number; items: MenuItem[]; back: Element | null } | null }>(() => ({ at: null }));

/** Opens a menu at the pointer, or below the element for keyboard and button use. */
export function openMenu(e: { clientX: number; clientY: number; currentTarget: Element; preventDefault(): void; stopPropagation(): void; type: string }, items: MenuItem[]) {
  e.preventDefault();
  e.stopPropagation();
  const r = e.currentTarget.getBoundingClientRect(), pointer = e.type === 'contextmenu' && (e.clientX || e.clientY);
  useMenu.setState({ at: { x: pointer ? e.clientX : r.left, y: pointer ? e.clientY : r.bottom + 2, items, back: document.activeElement } });
}

export function MenuHost(): ReactNode {
  const at = useMenu((s) => s.at), ref = useRef<HTMLDivElement>(null);
  const close = () => { (at?.back as HTMLElement | null)?.focus?.(); useMenu.setState({ at: null }); };
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !at) return;
    const r = el.getBoundingClientRect();
    el.style.left = `${Math.max(4, Math.min(at.x, innerWidth - r.width - 4))}px`;
    el.style.top = `${Math.max(4, Math.min(at.y, innerHeight - r.height - 4))}px`;
    el.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [at]);
  useEffect(() => {
    if (!at) return;
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) useMenu.setState({ at: null }); };
    addEventListener('pointerdown', down, true);
    return () => removeEventListener('pointerdown', down, true);
  }, [at]);
  if (!at) return null;
  return (
    <div ref={ref} role="menu" className="fixed z-50 max-h-[90vh] min-w-48 overflow-auto rounded-xl bg-raised/95 p-1.5 shadow-float backdrop-blur-xl"
      onKeyDown={(e) => {
        e.stopPropagation();
        const all = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLElement);
        if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); }
      }}>
      {at.items.map((m, i) => m === '-' ? <div key={i} role="separator" className="my-1 border-t border-line" /> : (
        <button key={i} type="button" role="menuitem" disabled={m.disabled} onClick={() => { close(); m.onSelect(); }}
          className={`flex h-8 w-full items-center justify-between gap-8 rounded-md px-2.5 text-left hover:bg-line focus-visible:bg-line disabled:opacity-40 ${m.danger ? 'text-danger' : ''}`}>
          {m.label}{m.shortcut && <kbd className="font-sans text-xs text-dim">{m.shortcut}</kbd>}
        </button>
      ))}
    </div>
  );
}
