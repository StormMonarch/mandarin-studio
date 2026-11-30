const vowelMarks = ['','\u0304','\u0301','\u030c','\u0300'];
export function tones(pinyin) {
  return pinyin.replaceAll('u:', 'ü').replaceAll('v', 'ü').replace(/([a-zü]+)([1-5])/gi, (_, syllable, tone) => {
    const lower = syllable.toLowerCase();
    const position = lower.includes('a') ? lower.indexOf('a') : lower.includes('e') ? lower.indexOf('e')
      : lower.includes('ou') ? lower.indexOf('o') : Math.max(...[...lower].map((char, index) =>
        'aeiouü'.includes(char) ? index : -1));
    const at = position < 0 ? 0 : position;
    return (syllable.slice(0, at + 1) + (vowelMarks[tone] ?? '') + syllable.slice(at + 1)).normalize('NFC');
  });
}

export const normalize = input => input.toLowerCase().replaceAll('u:', 'u').replaceAll('v', 'u').normalize('NFD').replace(/\p{M}|[\s'’1-5]/gu, '');
export const han = /\p{Script=Han}/u;

export class Lexicon {
  constructor(entries = []) {
    this.entries = entries;
    this.index = new Map();
    this.longest = 1;
    for (const row of entries) for (const word of new Set(row.slice(0, 2))) {
      const bucket = this.index.get(word);
      if (bucket) bucket.push(row);
      else this.index.set(word, [row]);
      this.longest = Math.max(this.longest, [...word].length);
    }
  }
  get(key) { return this.index.get(key) ?? []; }
  search(query, limit = 45, entries = this.entries) {
    const raw = query.trim();
    if (!raw) return [];
    const q = normalize(raw);
    if (entries === this.entries && han.test(raw) && this.index.has(raw)) return this.get(raw).slice(0, limit);
    if (!q) return [];
    const lower = raw.toLowerCase();
    const results = [];
    for (const row of entries) {
      if ([row[0], row[1]].some(word => word.includes(raw)) || (!han.test(raw) &&
        (normalize(row[2]).includes(q) || row[3].some(def => def.toLowerCase().includes(lower))))) {
        results.push(row);
        if (results.length >= limit) break;
      }
    }
    return results;
  }
  split(text) {
    const chars = [...text];
    const result = [];
    for (let index = 0; index < chars.length;) {
      const choices = [];
      if (han.test(chars[index])) {
        for (let n = Math.min(this.longest, chars.length - index); n >= 1; n--) {
          const value = chars.slice(index, index + n).join('');
          if (this.index.has(value)) choices.push(value);
        }
      }
      const word = choices.shift() ?? chars[index];
      result.push({ word, choices, offset: index, entries: this.get(word) });
      index += [...word].length;
    }
    return result;
  }
}
