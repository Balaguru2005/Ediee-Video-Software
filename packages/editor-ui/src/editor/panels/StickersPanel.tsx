import { useState } from 'react';
import { addSticker, placeSticker } from '../../state/commands';
import { importPack, PACK } from '../../state/media';
import { useProject } from '../../state/store';
import { Button, FIELD } from '../../ui/controls';
import { useThumbs } from './MediaPanel';
import type { MediaAsset } from '@ove/shared-types';
import { STICKERS, stickerUrl } from '../../stickers';

function PackSticker({ m }: { m: MediaAsset }) {
  const [thumb] = useThumbs(m), name = m.name.replace(/\.\w+$/, '');
  return <button type="button" aria-label={name} title={name} onClick={() => placeSticker(m)} className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-raised p-2 shadow-raised hover:bg-line">{thumb ? <img src={thumb} alt="" draggable={false} className="size-full object-contain" /> : <span className="max-w-full truncate text-xs">{name}</span>}</button>;
}

export function StickersPanel() {
  const media = useProject((p) => p.media);
  const [q, setQ] = useState(''), list = STICKERS.filter((s) => `${s.name} ${s.group}`.toLowerCase().includes(q.trim().toLowerCase()));
  const packs = Object.values(media).filter((m) => m.kind === 'image' && m.folder.startsWith(PACK) && m.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="p-3">
      <input aria-label="Search stickers" placeholder="Search stickers" value={q} onChange={(e) => setQ(e.target.value)} className={`mb-3 ${FIELD}`} />
      <p className="mb-3 text-dim">Choose one to place it at the playhead. To make it move, open Animate and pick a loop motion.</p>
      {[...new Set(packs.map((m) => m.folder))].map((f) => <section key={f} className="mb-4"><h3 className="mb-1.5 font-semibold">{f.slice(PACK.length)}</h3><div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2">{packs.filter((m) => m.folder === f).map((m) => <PackSticker key={m.id} m={m} />)}</div></section>)}
      {[...new Set(list.map((s) => s.group))].map((g) => (
        <section key={g} className="mb-4"><h3 className="mb-1.5 font-semibold">{g}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2">{list.filter((s) => s.group === g).map((s) => (
            <button key={s.id} type="button" aria-label={s.name} title={s.name} onClick={() => void addSticker(s)} className="grid aspect-square place-items-center rounded-lg bg-raised p-2 shadow-raised transition-colors hover:bg-line"><img src={stickerUrl(s)} alt="" draggable={false} className="size-full" /></button>
          ))}</div>
        </section>
      ))}
      {!list.length && <p className="text-dim">No stickers match.</p>}
      <Button className="mb-1 w-full" onClick={() => void importPack()}>Import asset pack folder</Button>
      <p className="mb-3 text-xs text-dim">Loads images, .cube filters and fonts you have the right to use into this project.</p>
    </div>
  );
}
