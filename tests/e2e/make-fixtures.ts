import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

export const DIR = 'test-results-fixtures';
/** 4 s, 640x360: red for 2 s then blue, with a moving white box and a 440 Hz tone. */
export default async function setup() {
  mkdirSync(DIR, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome' }), page = await b.newPage();
  await page.goto('http://localhost:5173/icon.svg');
  const make = (container: 'mp4' | 'webm') => page.evaluate(async (container) => {
    const m = await import(/* @vite-ignore */ '/@id/' + 'mediabunny') as typeof import('mediabunny');
    const c = new OffscreenCanvas(640, 360), g = c.getContext('2d')!, target = new m.BufferTarget(), mp4 = container === 'mp4';
    const out = new m.Output({ format: mp4 ? new m.Mp4OutputFormat() : new m.WebMOutputFormat(), target }), v = new m.CanvasSource(c, { codec: mp4 ? 'avc' : 'vp9', bitrate: 2e6 }), a = new m.AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: 128000 });
    out.addVideoTrack(v, { frameRate: 30 }); out.addAudioTrack(a); await out.start();
    const buf = new AudioBuffer({ length: 48000 * 4, sampleRate: 48000, numberOfChannels: 2 });
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / 48000); }
    await a.add(buf);
    for (let i = 0; i < 120; i++) { g.fillStyle = i < 60 ? '#c81e1e' : '#1e3cc8'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.fillRect(20 + i * 4, 300, 40, 40); await v.add(i / 30, 1 / 30); }
    await out.finalize();
    return btoa(Array.from(new Uint8Array(target.buffer!), (x) => String.fromCharCode(x)).join(''));
  }, container);
  writeFileSync(`${DIR}/clip.mp4`, Buffer.from(await make('mp4'), 'base64'));
  writeFileSync(`${DIR}/clip.webm`, Buffer.from(await make('webm'), 'base64'));
  writeFileSync(`${DIR}/green.png`, Buffer.from(await page.evaluate(async () => { const c = new OffscreenCanvas(320, 180), g = c.getContext('2d')!; g.fillStyle = '#00ff00'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#ffcc00'; g.fillRect(110, 40, 100, 100); return btoa(Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()), (x) => String.fromCharCode(x)).join('')); }), 'base64'));
  writeFileSync(`${DIR}/broken.mp4`, Buffer.from('this is not a video'));
  writeFileSync(`${DIR}/subs.srt`, '1\n00:00:00,500 --> 00:00:01,500\nHello there\n\n2\n00:00:02,000 --> 00:00:03,000\nSecond line\n');
  await b.close();
}
