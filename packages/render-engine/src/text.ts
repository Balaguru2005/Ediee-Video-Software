import type { TextStyle } from '@ove/shared-types';
import { easeOut, letterState, letterUnits, type LetterAnimation } from './letters';

export const fontFamilyFor = (s: TextStyle) => (s.fontMediaId ? `ove-${s.fontMediaId}` : s.fontFamily);

type Ctx = OffscreenCanvasRenderingContext2D;

/** Greedy wrap that keeps explicit newlines and breaks words wider than the line. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const token of para.match(/\s+|\S+/g) ?? []) {
      if (measure(line + token) <= maxWidth || !token.trim()) { line += token; continue; }
      if (line.trim()) lines.push(line.trimEnd());
      let rest = token;
      while (measure(rest) > maxWidth && [...rest].length > 1) {
        const chars = [...rest];
        let n = chars.length;
        while (n > 1 && measure(chars.slice(0, n).join('')) > maxWidth) n--;
        lines.push(chars.slice(0, n).join(''));
        rest = chars.slice(n).join('');
      }
      line = rest;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

const fontOf = (s: TextStyle, size: number) => `${s.italic ? 'italic ' : ''}${s.bold ? 700 : 400} ${size}px "${fontFamilyFor(s).replace(/["\\\\]/g, '')}", sans-serif`;
let ruler: Ctx | null = null;

/** Size of the visible text block in project pixels, including its background and outline. */
export function textBounds(s: TextStyle, canvasWidth: number): { width: number; height: number } {
  const ctx = (ruler ??= new OffscreenCanvas(1, 1).getContext('2d')!), pad = s.backgroundOpacity > 0 ? s.backgroundPadding : s.outlineWidth;
  ctx.font = fontOf(s, s.fontSize);
  ctx.letterSpacing = `${s.letterSpacing}px`;
  const lines = wrapText(s.content, canvasWidth * s.maxWidth, (t) => ctx.measureText(t).width);
  return { width: Math.max(s.fontSize / 2, ...lines.map((l) => ctx.measureText(l).width)) + pad * 2, height: lines.length * s.fontSize * s.lineHeight + pad };
}

/** Draws centred text onto a canvas the size of the output. */
export function drawText(ctx: Ctx, s: TextStyle, width: number, height: number, k: number, visibleChars: number, activeWord = -1, letters: LetterAnimation | null = null) {
  const all = s.content.match(/\S+/g) ?? [], live = Number.isFinite(visibleChars) ? undefined : all[activeWord];
  if (live !== undefined && s.highlight === 'only') return drawText(ctx, { ...s, content: live, highlight: 'none' }, width, height, k, visibleChars, -1, letters);
  ctx.clearRect(0, 0, width, height);
  const size = s.fontSize * k;
  ctx.font = fontOf(s, size);
  ctx.letterSpacing = `${s.letterSpacing * k}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  const lines = wrapText(s.content, width * s.maxWidth, (t) => ctx.measureText(t).width);
  const widths = lines.map((l) => ctx.measureText(l).width);
  const block = Math.max(1, ...widths), lh = size * s.lineHeight, total = lh * lines.length;
  const left = (width - block) / 2, top = (height - total) / 2;
  if (s.backgroundOpacity > 0) {
    const pad = s.backgroundPadding * k;
    // Behind moving letters the panel draws itself open from the left.
    const open = letters ? easeOut(Math.min(1, letters.p * 2)) : 1;
    ctx.globalAlpha = s.backgroundOpacity * Math.min(1, open * 2);
    ctx.fillStyle = s.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(left - pad, top - pad / 2, (block + pad * 2) * open, total + pad, s.backgroundRadius * k);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const lineX = (i: number) => left + (s.align === 'center' ? (block - widths[i]!) / 2 : s.align === 'right' ? block - widths[i]! : 0);
  // The live word, found by counting letters so wrapping cannot shift it. A broken word has several spots.
  const spots: { line: number; at: number; text: string; x: number; y: number; w: number }[] = [];
  if (live !== undefined && !letters && s.highlight !== 'none') {
    const from = all.slice(0, activeWord).join('').length, to = from + live.length;
    let seen = 0;
    lines.forEach((l, i) => { for (const m of l.matchAll(/\S+/g)) { if (seen >= from && seen < to) spots.push({ line: i, at: m.index, text: m[0], x: lineX(i) + ctx.measureText(l.slice(0, m.index)).width, y: top + lh * (i + 0.5), w: ctx.measureText(m[0]).width }); seen += m[0].length; } });
  }
  if (s.highlight === 'box') {
    ctx.fillStyle = s.highlightColor;
    for (const q of spots) { ctx.beginPath(); ctx.roundRect(q.x - size * 0.14, q.y - size * 0.58, q.w + size * 0.28, size * 1.12, size * 0.18); ctx.fill(); }
  }
  const fillAt = (y: number) => {
    if (!s.gradientColor) return s.color;
    const g = ctx.createLinearGradient(0, y - size * 0.42, 0, y + size * 0.42);
    g.addColorStop(0, s.color);
    g.addColorStop(1, s.gradientColor);
    return g;
  };
  const moving = letters && lines.flatMap((l, i) => letterUnits(l).map((u) => ({ text: u.text, line: i, x: lineX(i) + ctx.measureText(l.slice(0, u.at)).width, w: ctx.measureText(u.text).width })));
  let budget = visibleChars;
  const each = (draw: (t: string, x: number, y: number) => void) => {
    if (letters && moving) {
      moving.forEach((m, i) => {
        const a = letterState(letters, moving.length > 1 ? i / (moving.length - 1) : 0), y = top + lh * (m.line + 0.5), cx = m.x + m.w / 2;
        if (a.opacity <= 0 || a.scale <= 0) return;
        ctx.save();
        if (letters.type === 'curtain') { ctx.beginPath(); ctx.rect(0, y - Math.max(lh, size * 1.2) / 2, width, Math.max(lh, size * 1.2)); ctx.clip(); }
        ctx.globalAlpha = a.opacity;
        if (a.blur > 0) ctx.filter = `blur(${(a.blur * size).toFixed(2)}px)`;
        ctx.translate(cx + (cx - lineX(m.line) - widths[m.line]! / 2) * a.spread, y + a.dy * size);
        ctx.rotate(a.rotation);
        ctx.scale(a.scale, a.scale);
        // Borrowing the text's own letters keeps every script and font looking right.
        const shown = a.scrambled ? moving[(i * 7 + Math.floor(letters.p * 24) * 5 + 3) % moving.length]! : m;
        if (shown.w > m.w && m.w > 0) ctx.scale(m.w / shown.w, 1);
        draw(shown.text, -shown.w / 2, 0);
        ctx.restore();
      });
      return;
    }
    budget = visibleChars;
    lines.forEach((l, i) => {
      const x = lineX(i), pop = s.highlight === 'pop' ? spots.find((q) => q.line === i) : undefined;
      if (pop) { const end = pop.at + pop.text.length; draw(l.slice(0, pop.at), x, pop.y); draw(l.slice(end), x + ctx.measureText(l.slice(0, end)).width, pop.y); return; }
      const chars = [...l];
      if (budget > 0) draw(budget >= chars.length ? l : chars.slice(0, budget).join(''), x, top + lh * (i + 0.5));
      budget -= chars.length + 1;
    });
  };
  const hasShadow = s.shadowBlur > 0 || s.shadowX !== 0 || s.shadowY !== 0;
  if (hasShadow) {
    ctx.shadowColor = s.shadowColor;
    ctx.shadowBlur = s.shadowBlur * k;
    ctx.shadowOffsetX = s.shadowX * k;
    ctx.shadowOffsetY = s.shadowY * k;
  }
  if (s.outlineWidth > 0) {
    ctx.strokeStyle = s.outlineColor;
    ctx.lineWidth = s.outlineWidth * 2 * k;
    each((t, x, y) => ctx.strokeText(t, x, y));
    ctx.shadowColor = 'transparent';
  }
  const fill = (t: string, x: number, y: number) => { ctx.fillStyle = fillAt(y); ctx.fillText(t, x, y); };
  each(fill);
  // One letter's shadow must not darken the letter before it.
  if (letters && hasShadow && s.outlineWidth <= 0) { ctx.shadowColor = 'transparent'; each(fill); }
  ctx.shadowColor = 'transparent';
  if (s.highlight === 'color' || s.highlight === 'pop') for (const q of spots) {
    ctx.save();
    if (s.highlight === 'pop') { ctx.translate(q.x + q.w / 2, q.y); ctx.scale(1.18, 1.18); ctx.translate(-q.x - q.w / 2, -q.y); if (s.outlineWidth > 0) ctx.strokeText(q.text, q.x, q.y); }
    ctx.fillStyle = s.highlightColor;
    ctx.fillText(q.text, q.x, q.y);
    ctx.restore();
  }
}
