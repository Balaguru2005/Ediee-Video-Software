/** Frame shapes, named by where people use them. Sizes match the choices in the new project form. */
export const SHAPES = [['1920x1080', 'Landscape', '16:9', 'YouTube, TV'], ['1080x1920', 'Vertical', '9:16', 'Reels, Shorts, Status'], ['1080x1080', 'Square', '1:1', 'Feed posts'], ['1080x1350', 'Portrait', '4:5', 'Tall feed posts'], ['2560x1080', 'Wide', '21:9', 'Cinema look']] as const;

/** An empty frame in its true proportions. */
export function Shape({ size, height, className }: { size: string; height: number; className?: string }) {
  const [w, h] = size.split('x').map(Number) as [number, number], k = Math.min(height / h, (height * 1.7) / w);
  return <span aria-hidden className={`block rounded-[3px] border-2 ${className}`} style={{ width: w * k, height: h * k }} />;
}
