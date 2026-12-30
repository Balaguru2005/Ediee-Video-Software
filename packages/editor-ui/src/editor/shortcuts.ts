import * as C from '../state/commands';
import { session } from '../state/session';
import { getEditor, redoEdit, select, setEditor, undoEdit } from '../state/store';

const step = (n: number) => session().seek(getEditor().playhead + n);
export const SHORTCUTS: [string, string, () => void][] = [
  ['Space', 'Play or pause', () => session().toggle()],
  ['ArrowLeft', 'Previous frame', () => step(-1)], ['ArrowRight', 'Next frame', () => step(1)],
  ['Shift+ArrowLeft', 'Back 10 frames', () => step(-10)], ['Shift+ArrowRight', 'Forward 10 frames', () => step(10)],
  ['ArrowUp', 'Previous edit point', () => C.jump(-1)], ['ArrowDown', 'Next edit point', () => C.jump(1)],
  ['Home', 'Go to start', () => session().seek(0)], ['End', 'Go to end', () => session().seek(C.lastFrame())],
  ['S', 'Split at playhead', C.split], ['Q', 'Trim start to playhead', () => C.trimToPlayhead('start')], ['W', 'Trim end to playhead', () => C.trimToPlayhead('end')],
  ['Delete', 'Delete', () => C.remove()], ['Backspace', 'Delete', () => C.remove()], ['Shift+Delete', 'Ripple delete', () => C.remove(true)],
  ['M', 'Add marker', C.addMarker], ['N', 'Toggle snapping', () => setEditor({ snapping: !getEditor().snapping })],
  ['Ctrl+Z', 'Undo', undoEdit], ['Ctrl+Shift+Z', 'Redo', redoEdit], ['Ctrl+Y', 'Redo', redoEdit],
  ['Ctrl+C', 'Copy', C.copy], ['Ctrl+X', 'Cut', C.cut], ['Ctrl+V', 'Paste', C.paste], ['Ctrl+D', 'Duplicate', C.duplicate], ['Ctrl+A', 'Select all', C.selectAll],
  ['Ctrl+G', 'Group', C.group], ['Ctrl+Shift+G', 'Ungroup', C.ungroup], ['Ctrl+J', 'Join', C.join], ['Ctrl+E', 'Export', () => setEditor({ exportOpen: true })],
  ['Escape', 'Clear selection', () => select([])],
];

export function installShortcuts() {
  const on = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable], dialog')) return;
    if (t.matches('input[type=range]') && e.key.startsWith('Arrow')) return;
    if (e.key === ' ' && t.closest('button, [role=tab]') && t.matches(':focus-visible')) return;
    const k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const name = `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.shiftKey ? 'Shift+' : ''}${k}`, hit = SHORTCUTS.find(([s]) => s === name);
    if (hit) { e.preventDefault(); hit[2](); }
  };
  addEventListener('keydown', on);
  return () => removeEventListener('keydown', on);
}
