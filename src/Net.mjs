import { config } from './HookEvent.mjs';

const signs = config.signs.map(word => [word, word.toLowerCase()]);
const busyBody = new RegExp(config.busyBody, 'i');
const shapes = Object.entries(config.shapes).map(([name, pattern]) => [name, new RegExp(pattern, 'i')]);

export class Net {
  catch(text) {
    const lower = text.toLowerCase().replace(/\\\r?\n/g, '');
    const found = [];
    for (const [name, word] of signs) {
      if (word === 'wait' ? /\bwait/i.test(lower) : lower.includes(word)) found.push(name);
    }
    for (const [name, pattern] of shapes) {
      if (pattern.test(lower) && (name !== 'busy-loop' || busyBody.test(lower))) found.push(name);
    }
    return found;
  }
}
