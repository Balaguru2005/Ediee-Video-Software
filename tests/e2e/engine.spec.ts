import { expect, test } from '@playwright/test';

const at = (p: string) => `/@fs/${process.cwd().replace(/\\/g, '/')}/packages/${p}/src/index.ts`;

test('every effect and transition compiles and draws', async ({ page }) => {
  await page.goto('/');
  const r = await page.evaluate(async ([re, fx, tr, ty]) => {
    const [R, F, T, S] = await Promise.all([re, fx, tr, ty].map((u) => import(/* @vite-ignore */ u!)));
    const src = new OffscreenCanvas(256, 256), g = src.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 256, 256); grad.addColorStop(0, '#fff'); grad.addColorStop(0.5, '#a43'); grad.addColorStop(1, '#013'); g.fillStyle = grad; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 60, 16, 130);
    const provider = { frame: async () => ({ source: src, width: 256, height: 256, release() {} }), lut: async () => null };
    const canvas = new OffscreenCanvas(256, 256), rr = new R.ProjectRenderer(canvas, provider), p = S.createProject('x', { width: 256, height: 256, background: '#406080' }); // colored, so keyed-out areas show
    p.media.m = { ...S.createMedia({ kind: 'image', name: 'm', locator: 'm' }), id: 'm', width: 256, height: 256, hasVideo: true };
    const a = S.createClip({ kind: 'image', start: 0, duration: 30, mediaId: 'm' }), b = S.createClip({ kind: 'image', start: 30, duration: 30, mediaId: 'm' });
    p.tracks[0].clips.push(a, b);
    const shot = async (f: number) => { await rr.render(p, f, 256, 256); return rr.compositor.readPixels() as Uint8Array; };
    const diff = (x: Uint8Array, y: Uint8Array) => x.reduce((s, v, i) => s + Math.abs(v - y[i]!), 0) / x.length;
    const full = await shot(10), out: Record<string, number> = {}, errors: string[] = [];
    // Body effects draw around the picture, so they need space outside it.
    a.transform.scale = 0.5; const small = await shot(10); a.transform.scale = 1;
    for (const e of F.EFFECTS) {
      const plain = e.category === 'Body' ? small : full; a.transform.scale = e.category === 'Body' ? 0.5 : 1;
      // These are neutral until a control moves.
      const nudge = ({ adjust: { exposure: 1 }, 'color-wheels': { gainR: 0.5 }, 'tone-curve': { mids: 0.2 } } as Record<string, Record<string, number>>)[e.type];
      const over = nudge ? { params: { ...F.createEffect(e.type).params, ...nudge } } : {};
      a.effects = [F.createEffect(e.type, over)];
      a.keyframes = e.type === 'motion-blur' ? { x: [{ frame: 0, value: -30, easing: 'linear' }, { frame: 20, value: 30, easing: 'linear' }] } : {};
      try { out[e.type] = Math.max(diff(plain, await shot(10)), e.type === 'strobe-light' ? diff(plain, await shot(3)) : 0); /* the strobe is dark at frame 10 */ } catch (x) { errors.push(String(x)); }
      a.effects[0].intensity = 0;
      if (e.type !== 'motion-blur' && diff(plain, await shot(10)) > 0.01) errors.push(`${e.type} changes the picture at zero intensity`);
    }
    a.effects = []; a.keyframes = {}; a.transform.scale = 1;
    const ends: Record<string, number> = {};
    b.effects = [F.createEffect('black-white')];
    const first = await shot(0), last = await shot(59);
    for (const t of T.TRANSITIONS) {
      b.transitionIn = { ...S.defaultTransition(t.type, 30), easing: 'linear' };
      try { ends[t.type] = Math.max(diff(first, await shot(15)), diff(last, await shot(44))); await shot(30); } catch (x) { errors.push(String(x)); }
    }
    return { out, ends, errors, gl: rr.compositor.gl.getError() };
  }, ['render-engine', 'effects-engine', 'transition-engine', 'shared-types'].map(at));
  expect(r.errors).toEqual([]);
  expect(r.gl).toBe(0);
  for (const [k, v] of Object.entries(r.out)) if (k !== 'lut') expect(v, `${k} should change the picture`).toBeGreaterThan(0.05);
  // Transitions must start near the first clip and finish near the second.
  for (const [k, v] of Object.entries(r.ends)) expect(v, `${k} should begin and end cleanly`).toBeLessThan(22);
});

test('audio mix is seamless between chunks and honours gain', async ({ page }) => {
  await page.goto('/');
  const r = await page.evaluate(async ([au, me, ty]) => {
    const [A, M, S] = await Promise.all([au, me, ty].map((u) => import(/* @vite-ignore */ u!)));
    const tone = Float32Array.from({ length: 48000 * 6 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 440 * i) / 48000)), wav = A.encodeWav([tone, tone], 48000);
    const mixer = new A.AudioMixer(async () => M.blobSource(new Blob([wav])));
    const p = S.createProject('x');
    p.media.m = { ...S.createMedia({ kind: 'audio', name: 'm', locator: 'm' }), id: 'm', durationUs: 6e6, hasAudio: true };
    const c = S.createClip({ kind: 'audio', start: 0, duration: 150, mediaId: 'm' });
    p.tracks[2].clips.push(c);
    const run = async (len: number) => { const o: number[] = []; for (let t = 0; t < 4; t += len) o.push(...(await mixer.render(p, t, len)).getChannelData(0)); return o; };
    const jump = (x: number[]) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i]! - x[i - 1]!)); return m; };
    const rms = (x: number[]) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length), res: Record<string, number> = {};
    res.plain = jump(await run(0.5)); res.level = rms(await run(1));
    c.audio.volume = 0.5; res.half = rms(await run(1)); c.audio.volume = 1;
    c.audio.eqLow = 6; res.eq = jump(await run(0.5)); c.audio.eqLow = 0;
    c.audio.reverb = 0.5; res.reverb = rms(await run(1)); c.audio.reverb = 0;
    for (const voice of ['robot', 'whisper']) { c.audio.voice = voice; res[voice] = rms(await run(1)); } c.audio.voice = 'none'; c.audio.vinyl = 1; res.vinylJoin = Math.abs((await run(0.5))[72000]! - (await run(2))[72000]!); c.audio.vinyl = 0;
    c.speed = 0.8; const slow = await run(0.5); let z = 0; for (let i = 48001; i < 144000; i++) if (slow[i - 1]! < 0 && slow[i]! >= 0) z++; res.slowHz = z / 2; res.slow = jump(slow);
    return res;
  }, ['audio-engine', 'media-engine', 'shared-types'].map(at));
  const slope = 0.4 * 2 * Math.PI * 440 / 48000;
  expect(r.plain).toBeLessThan(slope * 1.15);
  expect(r.eq).toBeLessThan(slope * 1.6);
  expect(r.slow).toBeLessThan(slope * 1.6);
  expect(r.level).toBeCloseTo(0.283, 2);
  expect(r.half).toBeCloseTo(0.1414, 2);
  for (const v of ['robot', 'whisper']) expect(Math.abs(r[v]! - 0.283), v).toBeLessThan(0.08);
  expect(r.vinylJoin).toBeLessThan(0.001);
  expect(r.reverb).toBeGreaterThan(r.level!);
  expect(Math.abs(r.slowHz! - 440)).toBeLessThan(5);
});

test('key refinements trim the edge, clear haze and fill the subject', async ({ page }) => {
  await page.goto('/');
  const r = await page.evaluate(async ([re, ty]) => {
    const [R, S] = await Promise.all([re, ty].map((u) => import(/* @vite-ignore */ u!)));
    const src = new OffscreenCanvas(540, 540), g = src.getContext('2d')!; g.fillStyle = '#0f0'; g.fillRect(0, 0, 540, 540); g.fillStyle = '#fff'; g.fillRect(170, 170, 200, 200);
    g.fillStyle = '#5f5'; g.fillRect(0, 0, 60, 60); // uneven backdrop
    const rr = new R.ProjectRenderer(new OffscreenCanvas(540, 540), { frame: async () => ({ source: src, width: 540, height: 540, release() {} }), lut: async () => null }), p = S.createProject('x', { width: 540, height: 540 });
    p.media.m = { ...S.createMedia({ kind: 'image', name: 'm', locator: 'm' }), id: 'm', width: 540, height: 540, hasVideo: true };
    const c = S.createClip({ kind: 'image', start: 0, duration: 30, mediaId: 'm' }); p.tracks[0].clips.push(c);
    const base = { ...c.chroma, enabled: true, spill: 0, similarity: 0.1, smoothness: 1 };
    const at = async (o: object, x: number, y: number) => { c.chroma = { ...base, ...o }; await rr.render(p, 0, 540, 540); return (rr.compositor.readPixels() as Uint8Array)[(y * 540 + x) * 4 + 1]!; };
    return { bg: await at({}, 100, 300), edge: await at({}, 172, 270), shrunk: await at({ shrink: 1 }, 172, 270), middle: await at({ shrink: 1 }, 270, 270), haze: await at({}, 30, 30), cleaned: await at({ clipLow: 0.6 }, 30, 30), body: await at({}, 270, 270), filled: await at({ clipHigh: 0.5 }, 270, 270) };
  }, ['render-engine', 'shared-types'].map(at));
  expect(r.bg).toBeLessThan(3);
  expect(r.shrunk).toBeLessThan(r.edge - 100);
  expect(r.middle).toBe(r.body);
  expect(r.haze).toBeGreaterThan(20);
  expect(r.cleaned).toBeLessThan(r.haze / 2);
  expect(r.filled).toBeGreaterThanOrEqual(r.body);
});
