import { createMedia, US, type ByteSource, type ImportedFile, type MediaAsset } from '@ove/shared-types';
import { openInput, readAll } from './input';

export class UnsupportedMediaError extends Error {
  override name = 'UnsupportedMediaError';
  /** True if the container was understood but this runtime cannot decode the codec. */
  constructor(message: string, readonly mayTranscode: boolean) { super(message); }
}

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|avif)$/i, FONT = /\.(ttf|otf|woff2?)$/i, LUT = /\.cube$/i;
export const ACCEPT = ['.mp4', '.m4v', '.mov', '.mkv', '.webm', '.avi', '.wav', '.mp3', '.aac', '.m4a', '.ogg', '.flac', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ttf', '.otf', '.woff', '.woff2', '.cube'];

/** Identifies a file from its contents. Untrusted input: every failure becomes UnsupportedMediaError. */
export async function probe(file: ImportedFile, src: ByteSource): Promise<MediaAsset> {
  const base = { name: file.name, locator: file.locator, size: src.size, mimeType: file.mimeType };
  if (src.size === 0) throw new UnsupportedMediaError(`"${file.name}" is empty.`, false);
  if (FONT.test(file.name)) return createMedia({ ...base, kind: 'font' });
  if (LUT.test(file.name)) return createMedia({ ...base, kind: 'lut' });
  if (IMAGE.test(file.name) || file.mimeType.startsWith('image/')) {
    try {
      const bmp = await createImageBitmap(new Blob([await readAll(src)]));
      const { width, height } = bmp;
      bmp.close();
      return createMedia({ ...base, kind: 'image', width, height, hasVideo: true });
    } catch {
      throw new UnsupportedMediaError(`"${file.name}" is not a readable image.`, false);
    }
  }
  const input = openInput(src);
  try {
    if (!(await input.canRead())) throw new UnsupportedMediaError(`"${file.name}" is not in a supported format.`, true);
    const v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
    if (!v && !a) throw new UnsupportedMediaError(`"${file.name}" has no video or audio.`, false);
    const vOk = !!v && (await v.canDecode()), aOk = !!a && (await a.canDecode());
    if (v ? !vOk : !aOk) throw new UnsupportedMediaError(`This device cannot decode the ${(v ?? a)!.codec ?? 'unknown'} codec in "${file.name}".`, true);
    const seconds = await input.computeDuration();
    if (!(seconds > 0) || !Number.isFinite(seconds)) throw new UnsupportedMediaError(`"${file.name}" has no valid duration.`, true);
    const rate = v ? (await v.computePacketStats(120)).averagePacketRate : 0;
    return createMedia({
      ...base, kind: v ? 'video' : 'audio', durationUs: Math.round(seconds * US), width: v ? await v.getDisplayWidth() : 0, height: v ? await v.getDisplayHeight() : 0,
      frameRate: Number.isFinite(rate) ? rate : 0, hasVideo: !!v, hasAudio: aOk, videoCodec: (await v?.getCodec()) ?? null, audioCodec: (await a?.getCodec()) ?? null,
    });
  } catch (e) {
    if (e instanceof UnsupportedMediaError) throw e;
    throw new UnsupportedMediaError(`"${file.name}" is damaged or unsupported.`, true);
  } finally {
    input.dispose();
  }
}
