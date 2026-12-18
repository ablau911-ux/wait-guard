import { config } from './HookEvent.mjs';

const signs = config.signs.map(name => {
  const literal = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [name, new RegExp('(?<!\\w)' + literal + '(?!\\w)')];
});
const busyBody = new RegExp(config.busyBody, 'i');
const shapes = Object.entries(config.shapes).map(([name, pattern]) => [name, new RegExp(pattern, 'i')]);

export class Net {
  catch(text, shell = false) {
    const lower = text.toLowerCase().replace(/\\\r?\n/g, '');
    const joined = shell && /['"\\]/.test(lower) ? lower.replace(/['"\\]/g, '') : lower;
    const found = [];
    for (const [name, pattern] of signs) {
      if (pattern.test(lower) || joined !== lower && pattern.test(joined)) found.push(name);
    }
    for (const [name, pattern] of shapes) {
      const matches = value => pattern.test(value) && (name !== 'busy-loop' || busyBody.test(value));
      if (matches(lower) || joined !== lower && matches(joined)) found.push(name);
    }
    return found;
  }
}
