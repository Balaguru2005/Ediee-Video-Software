import { createClip, defaultText, newId, secondsToFrames, type Clip, type Motion, type ProjectSettings, type TextStyle } from '@ove/shared-types';

export interface TemplatePart { style: Partial<TextStyle>; /** Fractions of the canvas from its centre. */ x?: number; y: number; /** Place used on vertical canvases, where a row does not fit. */ tall?: { x: number; y: number }; /** Seconds. */ delay?: number; /** Seconds on screen; until the template ends if left out. */ seconds?: number; rotation?: number; motion?: Partial<Motion> }
export const TEMPLATE_GROUPS = ['Titles', 'Cinematic', 'Names and places', 'Social', 'Lists and quotes', 'Tamil and festive'] as const;
export interface TextTemplate { name: string; group: (typeof TEMPLATE_GROUPS)[number]; seconds: number; parts: TemplatePart[] }

const block = (color: string, radius = 6): Partial<TextStyle> => ({ backgroundColor: color, backgroundOpacity: 1, backgroundPadding: 30, backgroundRadius: radius });
/** Original animated titles. Each part becomes its own editable text clip. */
export const TEMPLATES: readonly TextTemplate[] = [
  { name: 'Big opening', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'YOUR STORY', fontFamily: 'Arial Black', fontSize: 170, animationIn: 'pop', animationOut: 'fade' }, y: -0.05 },
    { style: { content: 'starts right here', fontFamily: 'Georgia', italic: true, bold: false, fontSize: 64, color: '#ffd166', animationIn: 'slide-up', animationOut: 'fade' }, y: 0.12, delay: 0.4 }] },
  { name: 'Name card', group: 'Names and places', seconds: 5, parts: [
    { style: { content: 'Your Name', fontSize: 66, color: '#111111', ...block('#ffd166'), animationIn: 'slide-up', animationOut: 'slide-down' }, x: -0.22, y: 0.28 },
    { style: { content: 'What you do', fontSize: 40, bold: false, ...block('#16202e'), animationIn: 'slide-up', animationOut: 'slide-down' }, x: -0.22, y: 0.39, delay: 0.25 }] },
  { name: 'Chapter', group: 'Cinematic', seconds: 4, parts: [
    { style: { content: '01', fontFamily: 'Georgia', fontSize: 240, color: '#ef6351', animationIn: 'fade', animationOut: 'fade', animationFrames: 24 }, y: -0.12 },
    { style: { content: 'The beginning', fontFamily: 'Georgia', bold: false, fontSize: 80, animationIn: 'word-reveal', animationOut: 'fade', animationFrames: 24 }, y: 0.12, delay: 0.5 }] },
  { name: 'Neon sign', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'open late', fontFamily: 'Segoe Script', fontSize: 170, color: '#fff0fb', shadowColor: '#ff2fb3', shadowBlur: 60, outlineColor: '#ff2fb3', outlineWidth: 4, animationIn: 'fade' }, y: 0, motion: { type: 'blink', speed: 1.5, amount: 0.25 } }] },
  { name: 'Subscribe nudge', group: 'Social', seconds: 4, parts: [
    { style: { content: 'SUBSCRIBE', fontSize: 72, ...block('#e5383b', 40), animationIn: 'pop', animationOut: 'shrink' }, y: 0.32, motion: { type: 'heartbeat', speed: 0.9, amount: 0.3 } },
    { style: { content: 'new video every week', fontSize: 38, bold: false, shadowBlur: 12, animationIn: 'fade', animationOut: 'fade' }, y: 0.43, delay: 0.4 }] },
  { name: 'Quote', group: 'Lists and quotes', seconds: 6, parts: [
    { style: { content: '“', fontFamily: 'Georgia', fontSize: 300, color: '#5bc0be', animationIn: 'fade', animationOut: 'fade' }, y: -0.22 },
    { style: { content: 'Write the line you want people to remember.', fontFamily: 'Georgia', bold: false, fontSize: 76, maxWidth: 0.7, animationIn: 'word-reveal', animationOut: 'fade', animationFrames: 60 }, y: 0.04, delay: 0.3 },
    { style: { content: '— who said it', fontSize: 40, bold: false, color: '#b8c4ce', animationIn: 'fade', animationOut: 'fade' }, y: 0.27, delay: 2 }] },
  { name: 'Three steps', group: 'Lists and quotes', seconds: 6, parts: ['1  Plan it', '2  Shoot it', '3  Share it'].map((content, i) => ({ style: { content, fontSize: 78, ...block(['#3a86ff', '#8338ec', '#fb5607'][i]!, 14), animationIn: 'slide-up' as const, animationOut: 'fade' as const }, y: -0.2 + i * 0.2, delay: i * 0.9 })) },
  { name: 'Comic shout', group: 'Titles', seconds: 3, parts: [
    { style: { content: 'WAIT, WHAT?!', fontFamily: 'Impact', bold: false, fontSize: 190, color: '#ffe14d', outlineColor: '#1b1b1b', outlineWidth: 18, animationIn: 'pop', animationOut: 'shrink' }, y: 0, rotation: -6, motion: { type: 'wiggle', speed: 1.2, amount: 0.3 } }] },
  { name: 'Tamil greeting', group: 'Tamil and festive', seconds: 4, parts: [
    { style: { content: 'வணக்கம்', fontFamily: 'Nirmala UI', fontSize: 170, color: '#ffd166', shadowBlur: 24, shadowY: 8, animationIn: 'pop', animationOut: 'fade' }, y: -0.05 },
    { style: { content: 'இன்றைய வீடியோவிற்கு வரவேற்கிறோம்', fontFamily: 'Nirmala UI', bold: false, fontSize: 54, animationIn: 'fade', animationOut: 'fade' }, y: 0.14, delay: 0.5 }] },
  { name: 'Closing', group: 'Cinematic', seconds: 5, parts: [
    { style: { content: 'Thanks for watching', fontSize: 110, animationIn: 'fade', animationOut: 'fade', animationFrames: 24 }, y: -0.05, motion: { type: 'float', speed: 0.6, amount: 0.2 } },
    { style: { content: 'See you in the next one', fontSize: 46, bold: false, color: '#b8c4ce', animationIn: 'fade', animationOut: 'fade', animationFrames: 24 }, y: 0.1, delay: 0.6 }] },
  { name: 'Festival wish', group: 'Tamil and festive', seconds: 5, parts: [
    { style: { content: 'இனிய நல்வாழ்த்துக்கள்', fontFamily: 'Nirmala UI', fontSize: 110, color: '#ffcf56', outlineColor: '#7a1f1f', outlineWidth: 8, animationIn: 'pop', animationOut: 'fade' }, y: -0.05, motion: { type: 'pulse', speed: 0.5, amount: 0.12 } },
    { style: { content: 'from our family to yours', fontFamily: 'Georgia', italic: true, bold: false, fontSize: 50, animationIn: 'fade', animationOut: 'fade' }, y: 0.12, delay: 0.6 }] },
  { name: 'Day counter', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'DAY 1', fontFamily: 'Impact', bold: false, fontSize: 210, animationIn: 'pop', animationOut: 'shrink' }, y: -0.04, rotation: -3 },
    { style: { content: 'where we went today', fontSize: 44, color: '#1b1b1b', ...block('#7ae582', 4), animationIn: 'slide-up', animationOut: 'fade' }, y: 0.15, delay: 0.35, rotation: -3 }] },
  { name: 'Place label', group: 'Names and places', seconds: 4, parts: [
    { style: { content: 'City name', fontSize: 84, shadowBlur: 20, animationIn: 'slide-up', animationOut: 'fade' }, x: -0.24, y: -0.36 },
    { style: { content: 'the exact spot', fontSize: 40, bold: false, ...block('#e63946', 4), animationIn: 'fade', animationOut: 'fade' }, x: -0.24, y: -0.26, delay: 0.3 }] },
  { name: 'Game intro', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'ROUND ONE', fontFamily: 'Consolas', fontSize: 150, color: '#7af7ff', shadowColor: '#5a4fcf', shadowX: 10, shadowY: 10, animationIn: 'typewriter', animationOut: 'fade', animationFrames: 20 }, y: -0.04 },
    { style: { content: 'press start', fontFamily: 'Consolas', bold: false, fontSize: 52, animationIn: 'fade', animationOut: 'fade' }, y: 0.12, delay: 0.8, motion: { type: 'blink', speed: 1.5, amount: 1 } }] },
  { name: 'Spoken line', group: 'Lists and quotes', seconds: 4, parts: [
    { style: { content: 'every word lights up as you speak', fontSize: 84, outlineWidth: 8, maxWidth: 0.7, highlight: 'box', highlightColor: '#5a4fcf' }, y: 0.25 }] },
  { name: 'Golden title', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'GOLDEN HOUR', fontFamily: 'Georgia', fontSize: 180, color: '#fff3c4', gradientColor: '#c8871e', shadowBlur: 30, shadowY: 8, animationIn: 'letters-rise', animationOut: 'letters-fall', animationFrames: 30 }, y: -0.04 },
    { style: { content: 'A FILM BY YOU', fontSize: 40, bold: false, letterSpacing: 16, color: '#f0dcae', animationIn: 'spread', animationOut: 'fade', animationFrames: 30 }, y: 0.12, delay: 0.7 }] },
  { name: 'Slam title', group: 'Titles', seconds: 3, parts: [
    { style: { content: 'NO', fontFamily: 'Impact', bold: false, fontSize: 200, animationIn: 'slam', animationOut: 'zoom', animationFrames: 10 }, y: -0.23 },
    { style: { content: 'MORE', fontFamily: 'Impact', bold: false, fontSize: 200, color: '#ffe14d', animationIn: 'slam', animationOut: 'zoom', animationFrames: 10 }, y: -0.02, delay: 0.3 },
    { style: { content: 'EXCUSES', fontFamily: 'Impact', bold: false, fontSize: 200, animationIn: 'slam', animationOut: 'zoom', animationFrames: 10 }, y: 0.19, delay: 0.6 }] },
  { name: 'Bouncing letters', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'HELLO!', fontFamily: 'Arial Black', fontSize: 210, color: '#ff8fab', gradientColor: '#ff4d6d', outlineColor: '#ffffff', outlineWidth: 10, animationIn: 'letters-drop', animationOut: 'letters-fall', animationFrames: 36 }, y: 0 }] },
  { name: 'Secret code', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'ACCESS GRANTED', fontFamily: 'Consolas', fontSize: 130, color: '#5effa1', shadowColor: '#16c46a', shadowBlur: 40, animationIn: 'decode', animationOut: 'decode', animationFrames: 36 }, y: -0.03 },
    { style: { content: '> welcome back', fontFamily: 'Consolas', bold: false, fontSize: 48, color: '#a8ffcf', animationIn: 'typewriter', animationOut: 'fade', animationFrames: 24 }, y: 0.11, delay: 1.2 }] },
  { name: 'Curtain title', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'MAKE IT', fontFamily: 'Arial Black', fontSize: 170, animationIn: 'curtain', animationOut: 'curtain', animationFrames: 24 }, y: -0.1 },
    { style: { content: 'HAPPEN', fontFamily: 'Arial Black', fontSize: 170, color: '#4cc9f0', gradientColor: '#4361ee', animationIn: 'curtain', animationOut: 'curtain', animationFrames: 24 }, y: 0.09, delay: 0.25 }] },
  { name: 'Whirl', group: 'Titles', seconds: 4, parts: [
    { style: { content: 'PLAY TIME', fontFamily: 'Trebuchet MS', fontSize: 180, color: '#ffd60a', gradientColor: '#ff7b00', shadowColor: '#7a2e00', shadowY: 10, animationIn: 'letters-spin', animationOut: 'shrink', animationFrames: 30 }, y: 0 }] },
  { name: 'Epic trailer', group: 'Cinematic', seconds: 5, parts: [
    { style: { content: 'THE LAST LIGHT', fontFamily: 'Times New Roman', fontSize: 170, letterSpacing: 18, color: '#ffffff', gradientColor: '#7d8797', shadowBlur: 40, animationIn: 'letters-focus', animationOut: 'letters-focus', animationFrames: 45 }, y: -0.03 },
    { style: { content: 'COMING SOON', fontFamily: 'Times New Roman', bold: false, fontSize: 44, letterSpacing: 22, color: '#d9b36c', animationIn: 'spread', animationOut: 'fade', animationFrames: 36 }, y: 0.13, delay: 1.3 }] },
  { name: 'Quiet credit', group: 'Cinematic', seconds: 5, parts: [
    { style: { content: 'DIRECTED BY', bold: false, fontSize: 34, letterSpacing: 14, color: '#b9bec7', animationIn: 'fade', animationOut: 'fade', animationFrames: 24 }, y: -0.07 },
    { style: { content: 'Your Name', fontFamily: 'Georgia', bold: false, fontSize: 100, animationIn: 'letters-focus', animationOut: 'letters-focus', animationFrames: 36 }, y: 0.03, delay: 0.4 }] },
  { name: 'Time and place', group: 'Cinematic', seconds: 5, parts: [
    { style: { content: 'CHENNAI, 6:40 PM', fontFamily: 'Courier New', fontSize: 62, animationIn: 'typewriter', animationOut: 'fade', animationFrames: 36 }, x: -0.2, y: 0.3 },
    { style: { content: 'three days earlier', fontFamily: 'Courier New', bold: false, fontSize: 42, color: '#c9ced6', animationIn: 'typewriter', animationOut: 'fade', animationFrames: 36 }, x: -0.2, y: 0.38, delay: 1.3 }] },
  { name: 'Slow drift', group: 'Cinematic', seconds: 6, parts: [
    { style: { content: 'somewhere far away', fontFamily: 'Georgia', italic: true, bold: false, fontSize: 110, color: '#fdf6e3', shadowBlur: 30, animationIn: 'letters-focus', animationOut: 'spread', animationFrames: 50 }, y: 0, motion: { type: 'float', speed: 0.35, amount: 0.15 } }] },
  { name: 'Clean lower third', group: 'Names and places', seconds: 5, parts: [
    { style: { content: 'Your Name', fontFamily: 'Segoe UI', fontSize: 70, ...block('#111318', 4), animationIn: 'curtain', animationOut: 'curtain', animationFrames: 22 }, x: -0.24, y: 0.27 },
    { style: { content: 'Creator and editor', fontFamily: 'Segoe UI', fontSize: 38, color: '#111318', ...block('#4cc9f0', 4), animationIn: 'curtain', animationOut: 'curtain', animationFrames: 22 }, x: -0.24, y: 0.375, delay: 0.3 }] },
  { name: 'Side by side', group: 'Names and places', seconds: 5, parts: [
    { style: { content: 'GUEST', fontSize: 58, ...block('#ff4d6d', 0), animationIn: 'slide-right', animationOut: 'slide-left' }, x: -0.31, y: 0.34, tall: { x: 0, y: 0.27 } },
    { style: { content: 'Full Name Here', fontSize: 58, color: '#16181d', ...block('#ffffff', 0), animationIn: 'slide-left', animationOut: 'slide-right' }, x: -0.08, y: 0.34, tall: { x: 0, y: 0.32 }, delay: 0.2 }] },
  { name: 'Map pin', group: 'Names and places', seconds: 4, parts: [
    { style: { content: '📍', fontSize: 110, animationIn: 'letters-drop', animationOut: 'shrink', animationFrames: 24 }, y: -0.13 },
    { style: { content: 'Marina Beach', fontSize: 96, shadowBlur: 24, animationIn: 'letters-rise', animationOut: 'fade', animationFrames: 24 }, y: 0.02, delay: 0.4 },
    { style: { content: 'CHENNAI', bold: false, fontSize: 42, letterSpacing: 18, animationIn: 'spread', animationOut: 'fade', animationFrames: 24 }, y: 0.12, delay: 0.8 }] },
  { name: 'Follow me', group: 'Social', seconds: 4, parts: [
    { style: { content: '@yourname', fontFamily: 'Segoe UI', fontSize: 92, ...block('#c13584', 60), animationIn: 'letters-pop', animationOut: 'shrink', animationFrames: 24 }, y: 0.26 },
    { style: { content: 'follow for more', fontFamily: 'Segoe UI', bold: false, fontSize: 44, shadowBlur: 14, animationIn: 'letters-rise', animationOut: 'fade', animationFrames: 20 }, y: 0.38, delay: 0.7 }] },
  { name: 'Like and share', group: 'Social', seconds: 4, parts: [['👍', 'LIKE', '#3a86ff'], ['💬', 'COMMENT', '#8338ec'], ['🔔', 'SUBSCRIBE', '#e5383b']].map(([icon, word, color], i) => ({
    style: { content: `${icon} ${word}`, fontSize: 52, ...block(color!, 40), animationIn: 'pop' as const, animationOut: 'shrink' as const }, x: -0.29 + i * 0.29, y: 0.36, tall: { x: 0, y: 0.2 + i * 0.06 }, delay: i * 0.35, motion: { type: 'pulse' as const, speed: 0.8, amount: 0.12 } })) },
  { name: 'Big sale', group: 'Social', seconds: 4, parts: [
    { style: { content: '50% OFF', fontFamily: 'Arial Black', fontSize: 220, color: '#fff275', gradientColor: '#ff9f1c', outlineColor: '#7a0c0c', outlineWidth: 14, animationIn: 'slam', animationOut: 'zoom', animationFrames: 12 }, y: -0.05, rotation: -4, motion: { type: 'heartbeat', speed: 0.8, amount: 0.25 } },
    { style: { content: 'THIS WEEK ONLY', fontSize: 58, ...block('#d00000', 6), animationIn: 'curtain', animationOut: 'fade', animationFrames: 20 }, y: 0.17, delay: 0.5, rotation: -4 }] },
  { name: 'Wait for it', group: 'Social', seconds: 3, parts: [
    { style: { content: 'wait for it...', fontFamily: 'Segoe UI', fontSize: 100, outlineWidth: 9, animationIn: 'letters-pop', animationOut: 'letters-fall', animationFrames: 36 }, y: -0.3, motion: { type: 'wiggle', speed: 0.6, amount: 0.12 } }] },
  { name: 'Countdown', group: 'Social', seconds: 3, parts: ['3', '2', '1'].map((content, i) => ({ style: { content, fontFamily: 'Impact', bold: false, fontSize: 420, color: ['#ffffff', '#ffe14d', '#ff4d4d'][i]!, shadowBlur: 40, animationIn: 'slam' as const, animationOut: 'zoom' as const, animationFrames: 9 }, y: 0, delay: i, seconds: 1 })) },
  { name: 'Checklist', group: 'Lists and quotes', seconds: 6, parts: [
    { style: { content: '✓ First thing\n✓ Second thing\n✓ Third thing', fontFamily: 'Segoe UI', fontSize: 84, align: 'left', lineHeight: 1.6, gradientColor: '#9be7c4', shadowBlur: 16, animationIn: 'letters-rise', animationOut: 'fade', animationFrames: 70 }, y: 0 }] },
  { name: 'Did you know', group: 'Lists and quotes', seconds: 6, parts: [
    { style: { content: 'DID YOU KNOW?', fontSize: 60, color: '#16181d', ...block('#ffd60a', 8), animationIn: 'swing', animationOut: 'fade', animationFrames: 28 }, y: -0.2, rotation: -2 },
    { style: { content: 'Write one surprising fact here.', fontSize: 86, maxWidth: 0.7, shadowBlur: 20, animationIn: 'letters-rise', animationOut: 'letters-fall', animationFrames: 45 }, y: 0.03, delay: 0.6 }] },
  { name: 'Big number', group: 'Lists and quotes', seconds: 4, parts: [
    { style: { content: '10,000+', fontFamily: 'Arial Black', fontSize: 230, color: '#b8f2e6', gradientColor: '#2ec4b6', animationIn: 'decode', animationOut: 'fade', animationFrames: 36 }, y: -0.06 },
    { style: { content: 'happy viewers', fontSize: 60, bold: false, animationIn: 'letters-rise', animationOut: 'fade', animationFrames: 20 }, y: 0.13, delay: 0.9 }] },
  { name: 'This or that', group: 'Lists and quotes', seconds: 5, parts: [
    { style: { content: 'THIS', fontFamily: 'Arial Black', fontSize: 130, ...block('#3a86ff', 16), animationIn: 'slide-right', animationOut: 'slide-left' }, x: -0.25, y: 0, tall: { x: 0, y: -0.09 } },
    { style: { content: 'or', fontFamily: 'Georgia', italic: true, fontSize: 80, animationIn: 'pop', animationOut: 'shrink' }, y: 0, delay: 0.5 },
    { style: { content: 'THAT', fontFamily: 'Arial Black', fontSize: 130, ...block('#ff006e', 16), animationIn: 'slide-left', animationOut: 'slide-right' }, x: 0.25, y: 0, tall: { x: 0, y: 0.09 }, delay: 0.25 }] },
  { name: 'Tamil cinema title', group: 'Tamil and festive', seconds: 5, parts: [
    { style: { content: 'ஒரு புதிய கதை', fontFamily: 'Nirmala UI', fontSize: 170, color: '#fff1b8', gradientColor: '#d98e04', shadowBlur: 36, shadowY: 8, animationIn: 'letters-focus', animationOut: 'letters-focus', animationFrames: 40 }, y: -0.04 },
    { style: { content: 'விரைவில்', fontFamily: 'Nirmala UI', bold: false, fontSize: 56, animationIn: 'letters-rise', animationOut: 'fade', animationFrames: 24 }, y: 0.14, delay: 1.1 }] },
  { name: 'Pongal wish', group: 'Tamil and festive', seconds: 5, parts: [
    { style: { content: 'இனிய பொங்கல்', fontFamily: 'Nirmala UI', fontSize: 170, color: '#ffe66d', gradientColor: '#ff8c1a', outlineColor: '#5c1a00', outlineWidth: 10, animationIn: 'letters-drop', animationOut: 'letters-fall', animationFrames: 40 }, y: -0.07 },
    { style: { content: 'நல்வாழ்த்துக்கள்', fontFamily: 'Nirmala UI', fontSize: 90, ...block('#2d6a4f', 14), animationIn: 'curtain', animationOut: 'fade', animationFrames: 28 }, y: 0.13, delay: 0.9 }] },
  { name: 'Diwali wish', group: 'Tamil and festive', seconds: 5, parts: [
    { style: { content: '🪔', fontSize: 150, animationIn: 'pop', animationOut: 'fade' }, y: -0.23, motion: { type: 'float', speed: 0.6, amount: 0.3 } },
    { style: { content: 'தீபாவளி வாழ்த்துக்கள்', fontFamily: 'Nirmala UI', fontSize: 130, color: '#fff3b0', gradientColor: '#ff9500', shadowColor: '#ff6a00', shadowBlur: 50, animationIn: 'letters-rise', animationOut: 'letters-focus', animationFrames: 40 }, y: 0.02, delay: 0.4 }] },
  { name: 'Happy birthday', group: 'Tamil and festive', seconds: 5, parts: [
    { style: { content: 'HAPPY BIRTHDAY', fontFamily: 'Trebuchet MS', fontSize: 160, color: '#ffafcc', gradientColor: '#a06cd5', outlineColor: '#ffffff', outlineWidth: 8, animationIn: 'letters-pop', animationOut: 'letters-fall', animationFrames: 40 }, y: -0.05 },
    { style: { content: 'to someone special 🎂', fontFamily: 'Georgia', italic: true, bold: false, fontSize: 62, animationIn: 'letters-rise', animationOut: 'fade', animationFrames: 26 }, y: 0.12, delay: 1.1 }] },
];

/** The clips a template turns into, for these settings and starting at this frame. */
export function templateClips(t: TextTemplate, { width, height, fps }: ProjectSettings, at: number): Clip[] {
  const k = Math.min(width, height) / 1080, end = at + secondsToFrames(t.seconds, fps), groupId = t.parts.length > 1 ? newId() : null;
  return t.parts.map((x) => {
    const start = at + secondsToFrames(x.delay ?? 0, fps), length = x.seconds ? secondsToFrames(x.seconds, fps) : end - start;
    const clip = createClip({ kind: 'text', name: t.name, start, duration: Math.max(1, length), groupId }), text = { ...defaultText(), ...x.style }, place = (width < height && x.tall) || x;
    // Narrow canvases get smaller letters so long lines do not break apart.
    clip.text = { ...text, fontSize: Math.round(text.fontSize * k * (width < height ? 0.8 : 1)) };
    Object.assign(clip.transform, { x: Math.round((place.x ?? 0) * width), y: Math.round(place.y * height), rotation: x.rotation ?? 0 });
    Object.assign(clip.motion, x.motion);
    return clip;
  });
}
