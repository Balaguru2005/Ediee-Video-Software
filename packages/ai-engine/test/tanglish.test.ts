import { expect, it } from 'vitest';
import { toThanglish as t } from '../src';

const pairs = (s: string) => s.trim().split('\n').map((l) => l.trim().split(/\s*=\s*/) as [string, string]);

it.each(pairs(`
  நான் இன்னைக்கு ஆபீஸ்க்கு போகல = naan innaikku office ku pogala
  இந்த வீடியோவ லைக் பண்ணுங்க ஷேர் பண்ணுங்க = indha video ah like pannunga share pannunga
  நாளைக்கு காலையில பஸ்ல வருவேன் = naalaikku kaalaiyila bus la varuven
  தமிழ் சினிமா ரொம்ப பிடிக்கும் = tamil cinema romba pidikkum
  அவன் ஸ்கூலுக்கு போயிட்டான் = avan school ku poyittan
  மொபைல் போன் சார்ஜ் போடணும் = mobile phone charge podanum
  யூடியூப் சேனல்ல சப்ஸ்கிரைப் பண்ணுங்க = youtube channel la subscribe pannunga
`))('writes %s the way people type it', (tamil, typed) => expect(t(tamil)).toBe(typed));

it.each(pairs(`
  இருக்கு = irukku
  இருங்க = irunga
  சரி = sari
  மணி = mani
  பால் = paal
  காலை = kaalai
  கூட = kooda
  பள்ளி = palli
  பழைய = pazhaiya
  ரெண்டு = rendu
  பொண்ணு = ponnu
  பையன் = paiyan
  குடு = kudu
  சொன்னா = sonna
  கேக்க = kekka
  உங்களுக்கு = ungalukku
  போய் = poi
  மாநில = maanila
  எங்கள் = engal
  காற்று = kaatru
  முந்தைய = mundhaiya
  எடுத்துக் = eduthuk
`))('does not mistake the Tamil word %s for an English one', (tamil, typed) => expect(t(tamil)).toBe(typed));

it.each(pairs(`
  போட்டோ = photo
  ஆட்டோ = auto
  பார்ட்டிக்கு = party ku
  காபி = coffee
  சாஃப்ட்வேர் = software
  கேமரா = camera
  கார்களை = cars ah
  பஸ்கள் = buses
`))('gives the English word %s its English spelling', (tamil, typed) => expect(t(tamil)).toBe(typed));

it('tells a leg from a call by the next word', () => {
  expect(t('கால் வலிக்குது')).toMatch(/^kaal /);
  expect(t('கால் பண்ணு')).toBe('call pannu');
});
it('leaves everything that is not Tamil alone and never leaves Tamil letters behind', () => {
  expect(t('Hello, 100% OK!\nline 2 हिन्दी')).toBe('Hello, 100% OK!\nline 2 हिन्दी');
  expect(t('ஸ்ரீ க்ஷ ஃ ௐ க்‌ஷ ஔவை ஞாயிறு, "வா"!')).not.toMatch(/[\u0b80-\u0be5]/);
  expect(t('')).toBe('');
});
it('is quick enough for a long video', () => {
  const words = Array.from({ length: 3000 }, (_, i) => `ஆபீஸ்${'கசடதப'[i % 6]}${'ாிீுூ'[i % 5]}${'லரனம'[i % 4]}${'கசடதப'[(i / 7 | 0) % 6]}ு`), t0 = performance.now();
  t(words.join(' '));
  expect(performance.now() - t0).toBeLessThan(3000);
});
