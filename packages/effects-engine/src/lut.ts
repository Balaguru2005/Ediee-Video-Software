export interface Lut3D { size: number; /** RGB float triples, red fastest. */ data: Float32Array }

/** Parses an Adobe/Resolve .cube 3D LUT. */
export function parseCube(text: string): Lut3D {
  let size = 0;
  let min = [0, 0, 0], max = [1, 1, 1];
  const out: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('TITLE')) continue;
    const [head, ...rest] = line.split(/\s+/);
    if (head === 'LUT_1D_SIZE') throw new Error('1D LUTs are not supported; use a 3D .cube file.');
    if (head === 'LUT_3D_SIZE') {
      size = Number(rest[0]);
      if (!Number.isInteger(size) || size < 2 || size > 129) throw new Error('Unsupported LUT size.');
    } else if (head === 'DOMAIN_MIN') min = rest.map(Number);
    else if (head === 'DOMAIN_MAX') max = rest.map(Number);
    else if (/^[-+.\d]/.test(head!)) {
      const v = [head, ...rest].map(Number);
      if (v.length !== 3 || v.some((x) => !Number.isFinite(x))) throw new Error('This LUT file contains invalid values.');
      out.push(...v);
      if (out.length > 129 ** 3 * 3) throw new Error('This LUT file is too large.');
    }
  }
  if (!size || out.length !== size ** 3 * 3) throw new Error('This LUT file is incomplete.');
  if (min.some((v) => v !== 0) || max.some((v) => v !== 1)) throw new Error('LUTs with a custom input domain are not supported.');
  return { size, data: Float32Array.from(out) };
}
