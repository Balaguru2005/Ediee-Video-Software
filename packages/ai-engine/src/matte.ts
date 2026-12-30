import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, MkvOutputFormat, Output } from 'mediabunny';

/** Encodes per-frame alpha masks as a small grayscale video that keeps the source's timestamps. */
export class MatteWriter {
  private readonly target = new BufferTarget();
  private readonly out = new Output({ format: new MkvOutputFormat(), target: this.target });
  private readonly canvas: OffscreenCanvas;
  private source!: CanvasSource;
  constructor(width: number, height: number) { this.canvas = new OffscreenCanvas(Math.round(width / 2) * 2, Math.round(height / 2) * 2); }
  async start() {
    const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], { width: this.canvas.width, height: this.canvas.height });
    if (!codec) throw new Error('This device cannot store background mattes.');
    this.source = new CanvasSource(this.canvas, { codec, bitrate: 3e6, keyFrameInterval: 0.5 });
    this.canvas.getContext('2d');
    this.out.addVideoTrack(this.source);
    await this.out.start();
  }
  async add(alpha: Uint8Array, width: number, height: number, t: number, d: number) {
    const img = new ImageData(width, height);
    for (let i = 0; i < alpha.length; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = alpha[i]!; img.data[i * 4 + 3] = 255; }
    const bmp = await createImageBitmap(img);
    this.canvas.getContext('2d')!.drawImage(bmp, 0, 0, this.canvas.width, this.canvas.height);
    bmp.close();
    await this.source.add(t, d);
  }
  async finish(): Promise<Blob> { await this.out.finalize(); return new Blob([this.target.buffer!], { type: 'video/x-matroska' }); }
  cancel() { return this.out.cancel(); }
}
