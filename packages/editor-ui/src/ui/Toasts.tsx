import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { dismissToast, useEditor } from '../state/store';
import { IconButton } from './controls';
import { MenuHost } from './Menu';

export function Toasts() {
  const toasts = useEditor((s) => s.toasts);
  return (
    <>
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 grid w-80 max-w-[calc(100vw-2rem)] gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} role={t.kind === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-2 rounded-xl bg-raised/95 p-3 shadow-float backdrop-blur-xl ${t.kind === 'error' ? 'outline-2 outline-danger' : ''}`}>
              <p className="flex-1 break-words">{t.text}</p><IconButton icon={X} label="Dismiss" className="-m-1" onClick={() => dismissToast(t.id)} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <MenuHost />
    </>
  );
}
