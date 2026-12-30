import { AudioLines, Blend, Clapperboard, Palette, Sparkles, Sticker, Type, WandSparkles } from 'lucide-react';
import { useEffect } from 'react';
import { setEditor, useEditor, type LeftTab } from '../../state/store';
import { PHONE, SHORT, useMedia } from '../../ui/device';
import { AiPanel } from './AiPanel';
import { AudioPanel } from './AudioPanel';
import { EffectsPanel, TransitionsPanel } from './EffectsPanel';
import { FiltersPanel } from './FiltersPanel';
import { MediaPanel } from './MediaPanel';
import { StickersPanel } from './StickersPanel';
import { TextPanel } from './TextPanel';

const TABS = [['media', 'Media', Clapperboard, MediaPanel], ['effects', 'Effects', WandSparkles, EffectsPanel], ['filters', 'Filters', Palette, FiltersPanel], ['stickers', 'Stickers', Sticker, StickersPanel], ['transitions', 'Transitions', Blend, TransitionsPanel], ['text', 'Text', Type, TextPanel], ['audio', 'Audio', AudioLines, AudioPanel], ['ai', 'AI tools', Sparkles, AiPanel]] as const;

export function LeftPanel() {
  const tab = useEditor((s) => s.leftTab), Panel = TABS.find((t) => t[0] === tab)![3];
  const go = (t: LeftTab) => setEditor({ leftTab: t });
  // On small screens the tabs lie in a row that scrolls sideways, so each keeps its name.
  const small = useMedia(PHONE), low = useMedia(SHORT), row = small || low;
  useEffect(() => { if (row) document.getElementById(`tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [row, tab]);
  return (
    <div className={`flex h-full ${row ? 'flex-col' : ''}`}>
      <div role="tablist" aria-label="Library" aria-orientation={row ? 'horizontal' : 'vertical'} className={`flex shrink-0 gap-0.5 border-black/50 bg-[#141518] ${row ? 'h-13 overflow-x-auto border-b p-1 [scrollbar-width:none]' : 'rail w-[5.25rem] flex-col overflow-hidden border-r p-1.5'}`}
        onKeyDown={(e) => { const i = TABS.findIndex((t) => t[0] === tab), d = e.key === (row ? 'ArrowRight' : 'ArrowDown') ? 1 : e.key === (row ? 'ArrowLeft' : 'ArrowUp') ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); const n = TABS[(i + d + TABS.length) % TABS.length]!; go(n[0]); document.getElementById(`tab-${n[0]}`)?.focus(); } }}>
        {TABS.map(([id, label, Icon]) => (
          <button key={id} id={`tab-${id}`} type="button" role="tab" aria-label={label} aria-selected={tab === id} aria-controls="library-panel" tabIndex={tab === id ? 0 : -1} onClick={() => go(id)}
            className={`${row ? 'h-full min-w-16 shrink-0 gap-1 text-xs' : 'rail-tab'} relative flex flex-col items-center justify-center rounded-lg leading-none font-[450] [font-stretch:88%] -outline-offset-2 transition-colors ${tab === id ? 'bg-linear-to-b from-[#303237] to-[#25272b] text-text shadow-raised [&>svg]:text-accent' : 'text-dim hover:bg-white/5 hover:text-text'}`}><Icon size={20} strokeWidth={1.8} aria-hidden /><span>{label}</span></button>
        ))}
      </div>
      <div id="library-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]"><div key={tab} className="arrive"><Panel /></div></div>
    </div>
  );
}
