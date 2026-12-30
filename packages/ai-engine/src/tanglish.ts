import loans from './loanwords.json' with { type: 'json' };

/*
 * Speech models write Tamil in Tamil letters, English words included ("ஆபீஸ்" for "office").
 * This turns that into Thanglish the way people type it: English words get their English spelling
 * back by comparing sounds, endings are set apart ("office ku"), and Tamil words are spelled as heard.
 */

/** One character per sound. Capital vowels are long; D is ட and t is த. */
const CONS: Record<string, string> = { க: 'k', ங: 'n', ச: 'c', ஞ: 'n', ட: 'D', ண: 'n', த: 't', ந: 'n', ன: 'n', ப: 'p', ம: 'm', ய: 'y', ர: 'r', ற: 'r', ல: 'l', ள: 'l', ழ: 'l', வ: 'v', ஜ: 'j', ஷ: 'S', ஸ: 's', ஹ: 'h' };
const VOWEL: Record<string, string> = { அ: 'a', ஆ: 'A', இ: 'i', ஈ: 'I', உ: 'u', ஊ: 'U', எ: 'e', ஏ: 'E', ஐ: 'Y', ஒ: 'o', ஓ: 'O', ஔ: 'W' };
const SIGN: Record<string, string> = { 'ா': 'A', 'ி': 'i', 'ீ': 'I', 'ு': 'u', 'ூ': 'U', 'ெ': 'e', 'ே': 'E', 'ை': 'Y', 'ொ': 'o', 'ோ': 'O', 'ௌ': 'W' };
const PULLI = '்';

function sounds(word: string): string {
  const s = word.replace(/ஸ்ரீ/g, 'ஸ்ரீ').replace(/க்ஷ/g, 'க்ஷ').replace(/ஃப/g, 'F').replace(/ஃ/g, 'k');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!, c = ch === 'F' ? 'f' : CONS[ch];
    if (!c) { out += VOWEL[ch] ?? ''; continue; }
    const next = s[i + 1] ?? '';
    out += c;
    if (next === PULLI) i++; else if (SIGN[next]) { out += SIGN[next]; i++; } else out += 'a';
  }
  return out;
}

const isVowel = (c: string) => 'aAiIuUeEoOYW'.includes(c);
const CLASS: Record<string, string> = { k: 'k', g: 'k', c: 's', j: 's', s: 's', z: 's', S: 's', C: 's', D: 't', T: 't', d: 't', t: 'q', p: 'p', b: 'p', f: 'p', m: 'm', n: 'n', N: 'n', r: 'r', l: 'l', v: 'v' };
interface Slot { c: string; twice: boolean; after: string }
/** Consonants with the vowels that follow each; h and y are too weakly written to rely on. */
function slots(p: string): Slot[] {
  const out: Slot[] = [{ c: '', twice: false, after: '' }];
  for (const ch of p) {
    const last = out.at(-1)!;
    if (isVowel(ch) || ch === 'h' || ch === 'y' || ch === '@') last.after += ch;
    else if (last.c && !last.after && CLASS[last.c] === CLASS[ch]) last.twice = true;
    else out.push({ c: ch, twice: false, after: '' });
  }
  return out;
}
const skeleton = (s: Slot[]) => s.map((x) => CLASS[x.c] ?? '').join('');

/** How far a written consonant is from an English sound of the same class. */
const CONS_COST: Record<string, Record<string, number>> = {
  s: { s: 0, c: 0.1, S: 0.5, j: 0.6 }, z: { s: 0.05, j: 0.15, c: 0.2, S: 0.6 }, S: { S: 0, c: 0.3, s: 0.35, j: 0.6 }, C: { c: 0, S: 0.5, s: 0.6, j: 0.5 }, j: { j: 0, c: 0.3, s: 0.6, S: 0.6 },
  f: { f: 0, p: 0.1 }, p: { p: 0, f: 0.7 }, b: { p: 0, f: 0.9 },
};
/** English vowels, and what each is usually written as in Tamil. */
const VOWEL_COST: Record<string, string[]> = { A: ['AaOo', 'We'], a: ['aAeoiu', 'EOUI'], '@': ['aeiouA', 'EOIU'], e: ['eE', 'aiYA'], i: ['i', 'eIa'], I: ['Ii', 'eEY'], o: ['Oo', 'AWau'], u: ['Uu', 'oO'], E: ['Ee', 'YaA'], Y: ['Y', 'aAei'], W: ['W', 'aAoO'], O: ['o', 'AOY'], x: ['aeEA', 'iY'] };
function vowelCost(eng: string, tam: string): number {
  const e = eng.replace(/[hy]/g, ''), t = tam.replace(/[hy]/g, '');
  let cost = eng.includes('h') === tam.includes('h') ? 0 : 0.45;
  if (!e && !t) return cost;
  if (!e) return cost + ([...t].every((x) => 'uia'.includes(x)) ? 0.3 : 0.9) * t.length;
  if (!t) return cost + ('a@'.includes(e) ? 0.2 : 0.8) * e.length;
  const n = Math.max(e.length, t.length);
  for (let i = 0; i < n; i++) {
    const a = e[Math.min(i, e.length - 1)]!, b = t[Math.min(i, t.length - 1)]!, [near, far] = VOWEL_COST[a]!;
    // The first letter listed is the usual one; the others are common variants.
    cost += (i >= e.length ? 0.1 : near!.includes(b) ? near!.indexOf(b) * 0.03 : far!.includes(b) ? 0.35 : 0.9) + (i >= t.length ? 0.25 : 0);
  }
  return cost;
}
function distance(eng: Slot[], tam: Slot[]): number {
  let sum = 0;
  for (let i = 0; i < tam.length; i++) {
    const e = eng[i]!, t = tam[i]!;
    sum += (CONS_COST[e.c]?.[t.c] ?? 0) + vowelCost(e.after, t.after);
    // Doubling a Tamil stop makes it hard, so it argues against b, d and g.
    if (i > 1 && t.twice && 'bdg'.includes(e.c)) sum += 0.2;
    if (i > 1 && !t.twice && t.after && 'pTk'.includes(e.c) && tam[i - 1]!.after) sum += 0.1;
  }
  return sum;
}

interface Loan { word: string; slots: Slot[]; bonus: number }
let index: Map<string, Loan[]> | null = null;
function english(): Map<string, Loan[]> {
  if (index) return index;
  index = new Map();
  for (const entry of loans.words.split(' ')) {
    const [word, phones, rank] = entry.split(':') as [string, string, string];
    for (const p of phones.includes('N') ? [phones, phones.replace(/N(?!k)/g, 'nk')] : [phones]) {
      const s = slots(p), k = skeleton(s), list = index.get(k);
      const loan = { word, slots: s, bonus: +rank * 0.04 };
      if (list) list.push(loan); else index.set(k, [loan]);
    }
  }
  return index;
}
function closest(p: string): { word: string; cost: number } | null {
  const t = slots(p);
  let best: { word: string; cost: number } | null = null, bestScore = Infinity;
  for (const l of english().get(skeleton(t)) ?? []) { const cost = distance(l.slots, t), score = cost - l.bonus; if (score < bestScore) { bestScore = score; best = { word: l.word, cost }; } }
  return best;
}

/** Tamil endings that people type apart from an English word. Longest first. */
const ENDINGS: readonly [RegExp, string][] = [
  [/(?:u?la|i?li)?[ -]?(?:irunthu|runthu|lEnthu|lErnthu|ErnTu)$/, 'la irundhu'], [/[vy]?ukkAka$/, 'kaga'], [/(?:[vy]?u)?kku(?=$)/, 'ku'], [/u?kiDDa$/, 'kitta'], [/u?kUDa$/, 'kooda'], [/(?:[vy]?[Ou])Da$/, 'oda'], [/u?tAnE?$/, 'dhaan'],
  [/u?nnu$/, 'nu'], [/(?<=[^aiueo])nu$/, 'nu'], [/[vy]?um$/, 'um'], [/ulla$|u?la$/, 'la'], [/[vy]?il$/, 'la'], [/[vy]?Ana$/, 'ana'], [/[vy]?Aka$/, 'aga'], [/u?nka$/, 'nga'], [/u?kal$/, 's'], [/[vy]?A$/, 'ah'], [/[vy]?(?:Y|a)$/, 'ah'], [/[vy]?E$/, 'eh'], [/u$/, ''],
];
/** English words whose Tamil spelling is too far from their sound, or too short, for the comparison to find. */
const ALIAS = new Map(Object.entries({
  சேனல்: 'channel', சானல்: 'channel', யூடியூப்: 'youtube', யூட்யூப்: 'youtube', லேப்டாப்: 'laptop', கேமரா: 'camera', கேமிரா: 'camera', இன்ஸ்டாகிராம்: 'instagram', ட்ரெயின்: 'train', டிரெயின்: 'train', ரயில்: 'rail', கிளாஸ்: 'class', எக்ஸாம்: 'exam', காபி: 'coffee', காஃபி: 'coffee',
  பிரண்ட்: 'friend', ஃப்ரெண்ட்: 'friend', பிரெண்ட்: 'friend', பிரண்ட்ஸ்: 'friends', பிளான்: 'plan', மேனேஜர்: 'manager', சாலரி: 'salary', பேங்க்: 'bank', பாங்க்: 'bank', அக்கவுண்ட்: 'account', தேங்க்ஸ்: 'thanks', ஹாய்: 'hi', ஆப்: 'app', டவுன்லோட்: 'download', பாஸ்வேர்ட்: 'password', பட்டன்: 'button', லாஸ்ட்: 'last',
  ரியலி: 'really', பேசிக்கலி: 'basically', ஆக்சுவலி: 'actually', பட்: 'but', ரெடி: 'ready', டெய்லி: 'daily', கரெக்ட்: 'correct', கரெக்டா: 'correct ah', டிரைவர்: 'driver', செட்டிங்ஸ்: 'settings', நோட்டிபிகேஷன்: 'notification', பார்ட்டி: 'party', பார்க்: 'park', மேட்டர்: 'matter', மாட்டர்: 'matter', தியேட்டர்: 'theatre', தேட்டர்: 'theatre', ஓட்டல்: 'hotel',
}).map(([t, e]) => [sounds(t), e]));

/** Everyday Tamil words that happen to sound like an English one. Those ending in a hyphen match any continuation. */
const NATIVE = (() => {
  const all = 'இரு- பல் மாநில- ஆங்கில- மக்க- இரவ- மேல் போல் போல- பெண்- பேர்- எனக் கொள்- கையை- மிக- மிகச் மிகப் இணைய- இணக்க- எங்கள்- எங்கள- ஆண்- அன்னா தென்- முன் நிலக் அடை- குளிர- சக கோரு- உங்கள்- உங்கள- போன போனா போனான்- போனாங்க- போனேன்- போனோம்- போனது- போனதும்- சொன்ன- கேக்க- கேக்கு- குடு- பால் பாலு பால கால் காலு காலை- கால- பழைய- பல பல்லு பல்ல பலரும் ரெண்டு- மணி- பொண்ணு- கூட- சரி- செய்யு- செய்யுங்க- பள்ளி- பையன்- பையனு- கார கறி மாமி சாமி வாய் வாய- போடு- போட்ட- போட- கொடு- விடு- விட்டு- நீ நான் தான் பாரு- கட- கடை- கதை- மனசு- இனி- இன்னு- ஒன்னு- எல்லா- அல்ல- ஆனா- ஆன ஆனது தேவை- வேற- வேறு- மேல- கீழ- மாறு- மாற- தலை- நிலை- சிலை- விலை- மலை- மழை- இலை- வலை- வழி- வலி- புலி- புளி- கிளி- நாடு- காடு- வீடு- கண்டு- சண்டை- தொட- படி- படு- பாடு- பாட- ஆடு- ஆட- ஓடு- ஓட- தேடு- தேட- மூடு- மூட- கட்டு- கட்ட- வெட்டு- கொட்டு- திட்டு- மாட்டு- மாட்ட- காட்டு- காட்ட- பாட்டு- கேட்டு- கேட்ட- கேளு-'.split(' ');
  return { whole: new Set(all.filter((w) => !w.endsWith('-'))), starts: all.filter((w) => w.endsWith('-')).map((w) => w.slice(0, -1)) };
})();
/** Letters that spellings of English words do not use: ழ, ஞ, ற before a vowel or doubled, and ந inside a word. */
const PURE = /[ழஞ]|ற(?!்(?!ற))|.ந/;
const isNative = (w: string) => !ALIAS.has(sounds(w)) && (PURE.test(w) && !/[ஃஜஷஸஹ]/.test(w) || NATIVE.whole.has(w) || NATIVE.starts.some((k) => w.startsWith(k) && !/[ோ்]/.test(w[k.length] ?? '')) && !FOREIGN.test(w));

/** Letters and shapes that Tamil words of its own do not have. */
const FOREIGN = /[ஃஜஷஸஹ]|^ட|^[க-ஹ]்|[கசடதபற]்$/;

function asEnglish(word: string): string | null {
  const p = sounds(word), foreign = FOREIGN.test(word);
  let best: string | null = null, bestCost = Infinity;
  const consider = (stem: string, tail: string, depth: number) => {
    if (stem.length < 2) return;
    const known = ALIAS.get(stem);
    if (known) { if (depth * 0.01 < bestCost) { bestCost = depth * 0.01; best = known + tail; } return; }
    const m = closest(stem), clear = foreign || /[^aiueoAIUEOYWnmylrv]$/.test(stem) && !/(DD|kk|cc|tt|pp)$/.test(stem) && depth > 0 && FOREIGN.test(word);
    if (m) {
      const n = [...stem].length, sure = common.has(m.word), limit = sure ? 0.1 + n * 0.055 : clear ? 0.12 + n * 0.09 : n >= 7 ? n * 0.045 : -1;
      const cost = m.cost + depth * 0.12;
      if (m.cost <= limit && cost < bestCost) { bestCost = cost; best = m.word + tail; }
    }
    if (depth < 2) for (const [re, text] of ENDINGS) { const cut = stem.replace(re, ''); if (cut !== stem && cut.length > 1) consider(cut, (text === 's' ? (/[sS]$/.test(cut) ? 'es' : 's') : text ? ` ${text}` : '') + tail, depth + 1); }
  };
  consider(p, '', 0);
  return best;
}
/** English words so usual in Tamil speech that they are recognized even when spelled with ordinary Tamil letters. */
const common = new Set(loans.common.split(' '));

/** Words whose usual spelling does not follow from their letters. Keys match the start of a word; the rest is spelled by rule. */
const USUAL = new Map(Object.entries({
  இல்லை: 'illa', வேலை: 'vela', சின்ன: 'chinna', சென்னை: 'chennai', தமிழ்: 'tamil', தமிழ: 'tamizha', டா: 'da', டி: 'di', டேய்: 'dei', டே: 'dei', ஏய்: 'ey', ஐயோ: 'aiyo', அய்யோ: 'aiyo', ப்ரோ: 'bro', புரோ: 'bro', ஓகே: 'ok', ஓ: 'oh', ஆ: 'aah',
  கஷ்ட: 'kashta', இஷ்ட: 'ishta', விஷய: 'vishaya', வருஷ: 'varusha', நிமிஷ: 'nimisha', சந்தோஷ: 'sandhosha', ஜாஸ்தி: 'jaasthi', ராஜா: 'raja', ஜனங்க: 'jananga', நஷ்ட: 'nashta', புருஷ: 'purusha', மனுஷ: 'manusha', பாஷை: 'baashai', பாஷ: 'baasha', அவஸ்த: 'avastha', பஜ்ஜி: 'bajji', சட்னி: 'chutney', ஜெயி: 'jeyi', ஜெய்: 'jei', பூஜை: 'poojai', பூஜ: 'pooja', ரசிக: 'rasiga', சிவாஜி: 'sivaji', ரஜினி: 'rajini', விஜய்: 'vijay', அஜித்: 'ajith',
  பயங்கர: 'bayangara', பயம்: 'bayam', பயந்து: 'bayandhu', பதில்: 'badhil', புத்தி: 'budhi', பாவம்: 'paavam', பிரச்சன: 'prachana', பிரச்சனை: 'prachanai', பிரச்சினை: 'prachanai', காந்தி: 'gandhi', கவனம்: 'gavanam', ஞாயிற்று: 'nyayitru', இந்தியா: 'india', பஞ்சாய: 'panchaya', கம்மி: 'kammi', சாப்பாடு: 'saapadu', சாப்பி: 'saapi', ரொம்ப: 'romba', ரூபாய்: 'rooba', உட்கா: 'ukka', இப்ப: 'ippo', அப்ப: 'appo', எப்ப: 'eppo', ஏன்: 'yen',
}).sort((a, b) => b[0].length - a[0].length));

/** These are spelled specially only as whole words: "அப்ப" is "then", but "அப்பா" is "father". */
const EXACT = new Set(['இப்ப', 'அப்ப', 'எப்ப', 'ஏன்']);
const HARD = 'கசடதபற';
/** Spells a Tamil word by the usual habits: soft stops between vowels, long vowels doubled only where they are stressed. */
function spell(word: string, inside = false): string {
  const s = [...word];
  let out = '', syllable = inside ? 1 : 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    let v = VOWEL[ch];
    if (!v) {
      if (!CONS[ch] && ch !== 'ஃ') continue;
      if (ch === 'ஃ') { if (s[i + 1] === 'ப') { out += 'f'; i++; } else continue; }
      else {
        const prev = s[i - 1] === PULLI ? s[i - 2]! : '', start = i === 0 && !inside, next = s[i + 1] === PULLI ? s[i + 2] ?? '' : '';
        const soft = !start && !prev;
        if (next && HARD.includes(ch) && next === ch) { out += { க: 'k', ச: '', ட: 't', த: '', ப: 'p', ற: 't' }[ch]!; i++; continue; }
        out += ch === 'க' ? (prev === 'ங' ? '' : prev === 'க' ? 'k' : soft || prev === 'ர' || prev === 'ல' || prev === 'ய' || prev === 'ழ' || prev === 'ள' ? (next ? 'k' : 'g') : 'k')
          : ch === 'ங' ? 'ng'
          : ch === 'ச' ? (prev === 'ச' ? 'ch' : prev === 'ஞ' ? 'j' : prev === 'ட' || prev === 'ற' ? 'ch' : 's')
          : ch === 'ஞ' ? (next ? 'n' : 'ny')
          : ch === 'ட' ? (prev === 'ட' ? 't' : soft || prev === 'ண' ? (next ? 't' : 'd') : 't')
          : ch === 'த' ? (prev === 'ந' || soft ? (next ? 'th' : 'dh') : 'th')
          : ch === 'ப' ? (prev === 'ப' ? 'p' : prev === 'ம' || prev === 'ன' || prev === 'ண' || soft ? (next ? 'p' : 'b') : 'p')
          : ch === 'ற' ? (prev === 'ற' ? 'r' : prev === 'ன' ? 'dr' : next === 'ப' || next === 'க' ? 'r' : 'r')
          : ch === 'ழ' ? 'zh' : ch === 'ஷ' ? 'sh' : ch === 'ள' ? 'l' : CONS[ch]!;
      }
      const sign = s[i + 1] ?? '';
      // A closing ய் is typed as a vowel: "poi", "naai".
      // A closing stop is hard, as in "eduthuk kondu".
      if (sign === PULLI && i === s.length - 2 && HARD.includes(ch)) { out = out.replace(/g$/, 'k').replace(/dh$/, 'th').replace(/b$/, 'p').replace(/s$/, 'ch'); break; }
      if (sign === PULLI) { if (ch === 'ய' && i === s.length - 2) out = out.replace(/y$/, 'i'); i++; continue; }
      if (SIGN[sign]) { v = SIGN[sign]; i++; } else v = 'a';
    }
    const last = i === s.length - 1, first = syllable++ === 0;
    out += v === 'A' ? (first && !last ? 'aa' : first && s.length <= 2 ? 'aa' : 'a') : v === 'I' ? (first ? 'ee' : 'i') : v === 'U' ? (first ? 'oo' : 'u') : v === 'Y' ? 'ai' : v === 'W' ? 'au' : v!.toLowerCase();
  }
  return out;
}
function tamilWord(w: string): string {
  const whole = USUAL.get(w);
  if (whole) return whole;
  for (const [k, v] of USUAL) if (k.length > 2 && !EXACT.has(k) && w.startsWith(k)) {
    const rest = w.slice(k.length);
    // A vowel sign replaces the "a" that the stem ends in.
    if (/^[\u0bbe-\u0bcd]/.test(rest)) return /a$/.test(v) && !PULLI.includes(k.at(-1)!) ? v.slice(0, -1) + (rest[0] === PULLI ? '' : spell(`அ${rest}`, true).slice(1)) + (rest[0] === PULLI ? spell(rest.slice(1), true) : '') : spell(w);
    return v + spell(rest, true);
  }
  return spell(w);
}

const cache = new Map<string, string>();
/** Rewrites every Tamil-letter word in a text as Thanglish; everything else is left alone. */
export function toThanglish(text: string): string {
  // "கால்" is a leg or a call; what follows tells which.
  return text.normalize('NFC').replace(/[\u200b-\u200d]/g, '').replace(/(?<![\u0b80-\u0be5])(கால்|போன்)(?=\s+(?:பண்|வந்து|வரு|வர))/g, (w) => (w === 'கால்' ? 'call' : 'phone')).replace(/[\u0b80-\u0be5]+/g, (w) => {
    let r = cache.get(w);
    if (r === undefined) { r = USUAL.get(w) ?? (startsUsual(w) ? tamilWord(w) : (isNative(w) ? null : asEnglish(w)) ?? tamilWord(w)); if (cache.size > 5000) cache.clear(); cache.set(w, r); }
    return r;
  });
}
const startsUsual = (w: string) => { for (const k of USUAL.keys()) if (k.length > 3 && !EXACT.has(k) && w.startsWith(k)) return true; return false; };
