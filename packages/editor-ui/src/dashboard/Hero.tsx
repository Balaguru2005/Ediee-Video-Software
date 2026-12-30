import { useState } from 'react';
import photo from '../assets/opening.webp';
import { SHAPES } from '../ui/Shapes';

/** Size on screen of each frame laid over the scene. */
const FRAME: Record<string, [number, number]> = { '1920x1080': [576, 324], '1080x1920': [191, 340], '1080x1080': [336, 336], '1080x1350': [272, 340], '2560x1080': [756, 324] };
/** The first thing on the page: choosing a shape moves a viewfinder over the photo, and pressing it starts. */
export function Hero({ onStart }: { onStart(size: string): void }) {
  const [size, setSize] = useState<string>('1920x1080'), [w, h] = FRAME[size]!;
  return (
    <section className="relative isolate h-[32rem] max-sm:h-[36rem] overflow-hidden rounded-2xl bg-[#1a1716] shadow-[0_30px_80px_-20px_#000]">
      <div className="absolute inset-y-0 left-[max(50%,calc(100%_-_25rem))] max-lg:left-[max(50%,calc(100%_-_14rem))] w-0">
        {/* The camera in the photo sits 60.7% across, so the page can crop from either side and keep it. */}
        <img src={photo} alt="" draggable={false} className="absolute top-0 h-[110%] w-auto max-w-none -translate-x-[60.7%] max-sm:h-[88%]" />
        <div aria-hidden className="absolute top-[63%] -translate-1/2 rounded-md shadow-[0_0_0_200vmax_rgb(10_8_8_/_0.2)] transition-[width,height] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] max-sm:top-[45%] max-sm:scale-[.58]" style={{ width: w, height: h }}>
          {['top-0 left-0 border-t-3 border-l-3 rounded-tl-md', 'top-0 right-0 border-t-3 border-r-3 rounded-tr-md', 'bottom-0 left-0 border-b-3 border-l-3 rounded-bl-md', 'right-0 bottom-0 border-r-3 border-b-3 rounded-br-md'].map((c) => <span key={c} className={`absolute size-7 border-white ${c}`} />)}
        </div>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-[#141211] from-55% to-transparent sm:hidden" />
      <div aria-hidden className="absolute inset-y-0 left-0 w-3/5 bg-linear-to-r from-[#141211]/85 to-transparent max-sm:hidden" />
      <div className="relative flex h-full max-w-[33rem] flex-col justify-end gap-6 p-8 max-sm:gap-3 max-sm:p-4">
        <h2 className="text-[2.9rem] leading-[1.02] font-bold tracking-[-0.02em] [font-stretch:108%] max-sm:text-3xl">Where will people watch it?</h2>
        <ul className="-mx-3 grid grid-cols-5 max-sm:-mx-1!">
          {SHAPES.map(([s, name, ratio, use]) => { const [a, b] = s.split('x').map(Number) as [number, number], k = Math.min(34 / b, 46 / a); return (
            <li key={s}><button type="button" title={use} aria-label={`Start ${name.toLowerCase()} ${ratio}`} onPointerEnter={() => setSize(s)} onFocus={() => setSize(s)} onClick={() => onStart(s)} className={`grid w-full justify-items-center gap-2 rounded-xl px-1 py-3 transition-colors max-sm:py-1.5 ${size === s ? 'bg-white/14' : 'hover:bg-white/10'}`}>
              <span aria-hidden className="grid h-9 place-items-center"><span className={`block rounded-[4px] border-2 transition-colors ${size === s ? 'border-accent bg-accent/25' : 'border-white/75'}`} style={{ width: a * k, height: b * k }} /></span>
              <span className="text-center leading-tight"><span className="block font-semibold max-sm:text-xs">{name}</span><span className="block text-white/75">{ratio}</span></span></button></li>); })}
        </ul>
      </div>
    </section>
  );
}
