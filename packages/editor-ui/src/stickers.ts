/** Original sticker artwork, drawn as SVG on a 200 x 200 canvas. */
export interface StickerDef { id: string; name: string; group: string; svg: string }

const S = (group: string, name: string, body: string): StickerDef => ({
  id: name.toLowerCase().replace(/\W+/g, '-'), name, group,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="800" height="800" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
});
const pts = (n: number, fn: (i: number) => [number, number]) => Array.from({ length: n }, (_, i) => fn(i).map((v) => v.toFixed(1)).join(',')).join(' ');
const star = (n: number, outer: number, inner: number, cx = 100, cy = 100) => pts(n * 2, (i) => { const a = (i * Math.PI) / n - Math.PI / 2, r = i % 2 ? inner : outer; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
/** Die-cut look: a thick white border behind the colored shape. */
const cut = (tag: string, fill: string) => `<${tag} fill="#fff" stroke="#fff" stroke-width="18"/><${tag} fill="${fill}"/>`;
const HEART = 'M100 168C40 126 24 96 30 68C37 36 78 32 100 64C122 32 163 36 170 68C176 96 160 126 100 168Z';
const label = (text: string, fill: string, ink: string, size: number, tilt = -6) =>
  `<g transform="rotate(${tilt} 100 100)">${cut('rect x="16" y="66" width="168" height="68" rx="20"', fill)}<text x="100" y="101" fill="${ink}" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="${size}" text-anchor="middle" dominant-baseline="central">${text}</text></g>`;
const face = (extra: string, fill = '#ffc93c') => `${cut('circle cx="100" cy="100" r="78"', fill)}${extra}`;
const eyes = '<circle cx="72" cy="84" r="9" fill="#3b2a1a"/><circle cx="128" cy="84" r="9" fill="#3b2a1a"/>';
const line = (d: string, color: string, w = 10) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const arrow = (d: string, head: string, color: string) => line(d, '#fff', 30) + line(head, '#fff', 30) + line(d, color, 15) + line(head, color, 15);

export const STICKERS: readonly StickerDef[] = [
  S('Faces', 'Happy', face(eyes + line('M64 116Q100 156 136 116', '#3b2a1a'))),
  S('Faces', 'Laughing', face(line('M58 88Q70 70 82 88', '#3b2a1a') + line('M118 88Q130 70 142 88', '#3b2a1a') + '<path d="M60 108H140Q134 154 100 154Q66 154 60 108Z" fill="#7a2230"/><path d="M78 144Q100 128 122 144Q112 154 100 154Q88 154 78 144Z" fill="#ff7b88"/>')),
  S('Faces', 'Winking', face('<circle cx="72" cy="84" r="9" fill="#3b2a1a"/>' + line('M116 86H142', '#3b2a1a') + line('M70 120Q104 146 134 114', '#3b2a1a'))),
  S('Faces', 'Surprised', face(eyes + '<ellipse cx="100" cy="130" rx="16" ry="21" fill="#7a2230"/>' + line('M58 62Q70 52 82 60', '#3b2a1a', 7) + line('M118 60Q130 52 142 62', '#3b2a1a', 7))),
  S('Faces', 'Sad', face(eyes + line('M70 136Q100 108 130 136', '#3b2a1a') + '<path d="M132 98Q146 118 132 124Q118 118 132 98Z" fill="#4aa8ff"/>', '#8fc4f5')),
  S('Faces', 'Angry', face(eyes + line('M54 62L84 74', '#3b2a1a') + line('M146 62L116 74', '#3b2a1a') + line('M74 134Q100 116 126 134', '#3b2a1a'), '#ff6b57')),
  S('Love', 'Heart', cut(`path d="${HEART}"`, '#f0365a') + line('M54 74Q56 58 72 58', '#ff9db0', 9)),
  S('Love', 'Broken heart', cut(`path d="${HEART}"`, '#c22548') + '<path d="M100 62L84 92L112 108L94 136L100 170" fill="none" stroke="#fff" stroke-width="9"/>'),
  S('Love', 'Two hearts', `<g transform="translate(-6 -8) scale(.72)">${cut(`path d="${HEART}"`, '#ff5d8f')}</g><g transform="translate(76 76) scale(.6)">${cut(`path d="${HEART}"`, '#ff9ebb')}</g>`),
  S('Love', 'Love note', `${cut('rect x="28" y="52" width="144" height="100" rx="12"', '#ffd9e2')}${line('M32 58L100 112L168 58', '#e88aa3', 7)}<g transform="translate(65 76) scale(.35)"><path d="${HEART}" fill="#f0365a"/></g>`),
  S('Shapes', 'Star', cut(`polygon points="${star(5, 84, 38, 100, 106)}"`, '#ffc21f')),
  S('Shapes', 'Sparkle', cut(`polygon points="${star(4, 70, 18, 84, 108)}"`, '#7c5cff') + cut(`polygon points="${star(4, 32, 9, 154, 48)}"`, '#b9a6ff')),
  S('Shapes', 'Burst', cut(`polygon points="${star(14, 86, 62)}"`, '#ff4f3a') + `<polygon points="${star(14, 62, 45)}" fill="#ffd23f"/>`),
  S('Shapes', 'Lightning', cut('path d="M114 16L44 112H92L78 184L156 80H106Z"', '#ffd21f')),
  S('Shapes', 'Flame', cut('path d="M104 18C112 56 158 78 156 126C154 162 128 182 100 182C70 182 44 160 44 126C44 100 62 88 68 64C82 74 86 84 86 96C104 78 110 50 104 18Z"', '#ff6a2b') + '<path d="M102 106C108 124 128 130 126 152C125 168 114 176 100 176C86 176 75 167 75 152C75 134 96 128 102 106Z" fill="#ffd34d"/>'),
  S('Shapes', 'Rainbow', '<g transform="translate(14 16) scale(.86)"><path d="M34 142A66 66 0 0 1 166 142" fill="none" stroke="#fff" stroke-width="68" stroke-linecap="butt"/><path d="M0 142H68M132 142H200" stroke="#fff" stroke-width="16" stroke-linecap="butt"/>' + ['#f4505e', '#ffa23a', '#ffdc4a', '#4cc87a', '#4a9cf5'].map((c, i) => `<path d="M${14 + i * 10} 142A${86 - i * 10} ${86 - i * 10} 0 0 1 ${186 - i * 10} 142" fill="none" stroke="${c}" stroke-width="10.5" stroke-linecap="butt"/>`).join('') + '</g>'),
  S('Arrows', 'Arrow right', arrow('M26 100H164', 'M118 54L168 100L118 146', '#ff3b5c')),
  S('Arrows', 'Arrow down', arrow('M100 26V164', 'M54 118L100 168L146 118', '#2f7bff')),
  S('Arrows', 'Curved arrow', arrow('M30 52Q136 34 146 150', 'M106 122L148 158L176 112', '#12b886')),
  S('Arrows', 'Circle mark', '<ellipse cx="100" cy="100" rx="82" ry="58" fill="none" stroke="#fff" stroke-width="20" transform="rotate(-6 100 100)"/><path d="M36 62C80 24 178 46 182 98C184 148 74 178 30 136C2 104 32 58 104 48" fill="none" stroke="#ff3b3b" stroke-width="9"/>'),
  S('Arrows', 'Underline', line('M20 92Q100 72 180 88', '#fff', 26) + line('M44 122Q104 104 160 116', '#fff', 26) + line('M20 92Q100 72 180 88', '#ffb300', 12) + line('M44 122Q104 104 160 116', '#ffb300', 12)),
  S('Arrows', 'Check', cut('circle cx="100" cy="100" r="78"', '#22b573') + line('M62 102L90 130L140 74', '#fff', 17)),
  S('Arrows', 'Cross', cut('circle cx="100" cy="100" r="78"', '#ef3e4a') + line('M70 70L130 130M130 70L70 130', '#fff', 17)),
  S('Words', 'Wow', label('WOW!', '#ff4f9a', '#fff', 48)),
  S('Words', 'New', label('NEW', '#2f7bff', '#fff', 50, 5)),
  S('Words', 'Sale', label('SALE', '#ef3e4a', '#fff176', 50)),
  S('Words', 'Thanks', label('THANKS', '#12b886', '#fff', 31, 4)),
  S('Words', 'Super', label('சூப்பர்', '#ffc21f', '#7a1f4b', 38)),
  S('Words', 'Vanakkam', label('வணக்கம்', '#d9480f', '#fff', 26, 4)),
  S('Words', 'Speech bubble', cut('path d="M40 36H160Q180 36 180 56V112Q180 132 160 132H98L58 172L64 132H40Q20 132 20 112V56Q20 36 40 36Z"', '#eaf2ff') + '<circle cx="66" cy="84" r="9" fill="#2f7bff"/><circle cx="100" cy="84" r="9" fill="#2f7bff"/><circle cx="134" cy="84" r="9" fill="#2f7bff"/>'),
  S('Party', 'Balloon', line('M100 142Q84 160 100 188', '#fff', 14) + line('M100 142Q84 160 100 188', '#888', 5) + cut('path d="M100 142C66 126 46 98 46 70C46 38 70 18 100 18C130 18 154 38 154 70C154 98 134 126 100 142Z"', '#ff5470') + line('M66 70Q66 44 88 38', '#ffb3c0', 9)),
  S('Party', 'Gift', cut('path d="M30 72H170V104H160V172H40V104H30Z"', '#8c5cff') + '<path d="M88 72H112V172H88Z" fill="#ffd23f"/><path d="M30 104H170" stroke="#6a3fe0" stroke-width="5"/>' + line('M100 70C60 70 58 28 80 34C94 38 100 70 100 70C100 70 106 38 120 34C142 28 140 70 100 70', '#ffd23f', 11)),
  S('Party', 'Cake', cut('path d="M36 104Q36 90 50 90H150Q164 90 164 104V170H36Z"', '#ff9ebb') + '<path d="M36 104Q36 90 50 90H150Q164 90 164 104V118Q148 136 132 118Q116 136 100 118Q84 136 68 118Q52 136 36 118Z" fill="#fff6e5"/><path d="M94 52H106V90H94Z" fill="#4a9cf5"/><path d="M100 20Q114 38 100 48Q86 38 100 20Z" fill="#ffae2b"/>'),
  S('Party', 'Confetti', [['#ff5470', 40, 50, 20], ['#ffc21f', 92, 30, -30], ['#4a9cf5', 150, 52, 45], ['#22b573', 62, 104, -50], ['#8c5cff', 122, 98, 15], ['#ff8a3a', 170, 112, -15], ['#4a9cf5', 34, 156, 60], ['#ff5470', 100, 160, -20], ['#ffc21f', 156, 166, 35]].map(([c, x, y, r]) => `<rect x="-6" y="-12" width="12" height="24" rx="3" fill="${c}" transform="translate(${x} ${y}) rotate(${r})"/>`).join('')),
  S('Party', 'Music notes', cut('path d="M66 40L156 22V130A22 18 0 1 1 138 113V66L84 77V152A22 18 0 1 1 66 135Z"', '#8c5cff')),
  S('Party', 'Trophy', cut('path d="M56 28H144V44H170C170 82 152 98 134 100C128 114 118 121 110 124V148H134V172H66V148H90V124C82 121 72 114 66 100C48 98 30 82 30 44H56Z"', '#ffc21f') + line('M46 58Q48 78 60 84M154 58Q152 78 140 84', '#fff', 8) + `<polygon points="${star(5, 24, 11, 100, 74)}" fill="#fff3c4"/>`),
  S('Festival', 'Clay lamp', cut('path d="M100 34Q126 70 100 98Q74 70 100 34Z"', '#ffb020') + '<path d="M100 60Q112 78 100 92Q88 78 100 60Z" fill="#fff3b0"/>' + cut('path d="M24 104H176Q166 164 100 168Q34 164 24 104Z"', '#b5532a') + line('M48 126Q100 146 152 126', '#ffd166', 7)),
  S('Festival', 'Floor pattern', '<circle cx="100" cy="100" r="90" fill="#fff"/>' + Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 100 100)"><path d="M100 94Q74 56 100 22Q126 56 100 94Z" fill="${['#ef476f', '#ffb703', '#06a77d', '#7b2cbf'][i % 4]}"/><circle cx="100" cy="50" r="7" fill="#fff"/></g>`).join('') + '<circle cx="100" cy="100" r="13" fill="#ffb703"/>'),
  S('Festival', 'Harvest pot', cut('path d="M56 66H144V84Q176 100 166 138Q154 172 100 172Q46 172 34 138Q24 100 56 84Z"', '#c8553d') + '<path d="M50 66Q58 36 78 50Q88 24 106 46Q128 26 134 50Q152 44 150 66Z" fill="#fffaf0"/>' + line('M42 116H158', '#ffd166', 8) + line('M52 140H148', '#fff', 6)),
  S('Festival', 'Paper lantern', line('M100 14V40M100 160V186', '#ffb703', 8) + cut('ellipse cx="100" cy="100" rx="70" ry="60"', '#e63946') + '<path d="M100 40V160M72 45Q48 100 72 155M128 45Q152 100 128 155" fill="none" stroke="#ffb703" stroke-width="5"/>'),
  S('Festival', 'Sky burst', Array.from({ length: 12 }, (_, i) => `<g transform="rotate(${i * 30} 100 100)"><path d="M100 74V${i % 2 ? 44 : 26}" stroke="${['#ffd166', '#ff5d8f', '#4cc9f0'][i % 3]}" stroke-width="9"/><circle cx="100" cy="${i % 2 ? 32 : 13}" r="6" fill="#fff"/></g>`).join('')),
  S('Vlog', 'Camera', cut('path d="M34 62H66L78 42H122L134 62H166Q178 62 178 74V146Q178 158 166 158H34Q22 158 22 146V74Q22 62 34 62Z"', '#3d405b') + '<circle cx="100" cy="108" r="36" fill="#f4f1de"/><circle cx="100" cy="108" r="25" fill="#4a9cf5"/><circle cx="91" cy="98" r="7" fill="#fff"/><circle cx="156" cy="80" r="6" fill="#ffd166"/>'),
  S('Vlog', 'Place pin', cut('path d="M100 182Q40 118 40 78A60 60 0 0 1 160 78Q160 118 100 182Z"', '#ef3e4a') + '<circle cx="100" cy="78" r="24" fill="#fff"/>'),
  S('Vlog', 'Hot drink', line('M76 52Q66 38 76 24M102 52Q92 38 102 24', '#d8dee4', 8) + line('M146 86Q180 86 172 112Q166 130 138 130', '#fff', 26) + line('M146 86Q180 86 172 112Q166 130 138 130', '#8d5a3b', 11) + cut('path d="M34 66H148V126Q148 164 112 164H70Q34 164 34 126Z"', '#8d5a3b') + '<path d="M34 90H148V104H34Z" fill="#f2cc8f"/>'),
  S('Vlog', 'Recording', cut('rect x="18" y="64" width="164" height="72" rx="36"', '#1d1f24') + '<circle cx="56" cy="100" r="15" fill="#ff3b3b"/><text x="122" y="102" fill="#fff" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="42" text-anchor="middle" dominant-baseline="central">REC</text>'),
  S('Vlog', 'Suitcase', line('M76 62V40H124V62', '#fff', 24) + line('M76 62V40H124V62', '#264653', 9) + cut('rect x="28" y="62" width="144" height="104" rx="14"', '#2a9d8f') + '<path d="M58 62V166M142 62V166" stroke="#e9c46a" stroke-width="10"/>'),
  S('Gaming', 'Game pad', cut('path d="M58 62H142Q174 62 184 124Q190 158 164 158Q148 158 134 132H66Q52 158 36 158Q10 158 16 124Q26 62 58 62Z"', '#5a4fcf') + line('M62 84V112M48 98H76', '#fff', 10) + '<circle cx="128" cy="98" r="9" fill="#ffd23f"/><circle cx="150" cy="98" r="9" fill="#ff5d8f"/>'),
  S('Gaming', 'Pixel heart', ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'].flatMap((r, y) => [...r].map((v, x) => (v === '1' ? `<rect x="${30 + x * 20}" y="${40 + y * 20}" width="20.5" height="20.5" fill="${x === 1 && y === 1 ? '#ffc2d1' : '#f0365a'}"/>` : ''))).join('')),
  S('Gaming', 'Level up', label('LEVEL UP', '#5a4fcf', '#ffe14d', 30)),
  S('Gaming', 'Winner', label('WINNER', '#06a77d', '#fff', 34, 4)),
  S('Gaming', 'Energy bar', cut('rect x="16" y="76" width="160" height="50" rx="10"', '#22252b') + ['#ff4d4d', '#ff9f1c', '#ffe14d', '#7ae582'].map((c, i) => `<rect x="${26 + i * 36}" y="86" width="30" height="30" rx="4" fill="${c}"/>`).join('') + '<rect x="180" y="90" width="9" height="22" rx="3" fill="#fff"/>'),
  S('Tamil', 'Nandri', label('நன்றி', '#7b2cbf', '#fff', 44)),
  S('Tamil', 'Arumai', label('அருமை', '#0a9396', '#fff', 30, 4)),
  S('Tamil', 'Semma', label('செம்ம!', '#e63946', '#ffe66d', 38)),
  S('Tamil', 'Vaanga', label('வாங்க', '#2f7bff', '#fff', 40, 5)),
  S('Tamil', 'Polama', label('போலாமா?', '#ffb703', '#432818', 23)),
];
export const stickerUrl = (s: StickerDef) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.svg)}`;
