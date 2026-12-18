import { config } from './HookEvent.mjs';

const signs = config.signs.map(word => [word, word.toLowerCase()]);
const wordSigns = new Map(Object.entries(config.wordSigns).map(([name, pattern]) => [name, new RegExp(pattern, 'i')]));
const busyBody = new RegExp(config.busyBody, 'i');
const shapes = Object.entries(config.shapes).map(([name, pattern]) => [name, new RegExp(pattern, 'i')]);

export class Net {
  catch(text, shell = false) {
    const lower = text.toLowerCase().replace(/\\\r?\n/g, '');
    const joined = shell && /['"\\]/.test(lower) ? lower.replace(/['"\\]/g, '') : lower;
    const found = [];
    for (const [name, word] of signs) {
      const pattern = wordSigns.get(word);
      const rawHit = pattern ? pattern.test(lower) : lower.includes(word);
      const joinedHit = !rawHit && joined !== lower && (pattern ? pattern.test(joined) : joined.includes(word));
      if (rawHit || joinedHit) found.push(name);
    }
    for (const [name, pattern] of shapes) {
      const matches = value => pattern.test(value) && (name !== 'busy-loop' || busyBody.test(value));
      if (matches(lower) || joined !== lower && matches(joined)) found.push(name);
    }
    return found;
  }
}
