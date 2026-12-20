import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { config } from '../HookEvent.mjs';

const rules = config.shell.scriptFiles;
const plain = name => !name.startsWith('.') && !name.includes('%');

// The small local file that a command line runs. The hook only reads it; it
// never runs or writes it. Depth is one: while the text of one file is being
// judged, no other file is opened.
export class ScriptFile {
  static #judging = false;

  // Calls judge(text) with the text to judge and returns true. Returns false,
  // without a call, when there is nothing to judge: no known file kind, no file
  // named, a dry-run flag, a file that is missing, unreadable, binary or larger
  // than scriptFileMaxBytes, or another file being judged already.
  static judge(kind, args, cwd, judge) {
    if (!Object.hasOwn(rules, kind) || ScriptFile.#judging) return false;
    const rule = rules[kind];
    const { path, flags, targets } = rule.flags ? ScriptFile.#makefile(rule, args) : ScriptFile.#script(rule, args);
    if (!path || flags.some(flag => rule.skip?.includes(flag))) return false;
    let text = ScriptFile.#read(resolve(cwd, path));
    if (text === undefined) return false;
    if (rule.flags) text = ScriptFile.#recipe(text, targets);
    ScriptFile.#judging = true;
    try {
      judge(text);
    } finally {
      ScriptFile.#judging = false;
    }
    return true;
  }

  // The first argument that is no flag, and the flags before it.
  static #script(rule, args) {
    let i = 0;
    while (args[i]?.startsWith('-')) if (args[i++] === '--') break;
    const path = args[i];
    const known = !rule.extensions || (path && rule.extensions.includes(extname(path).toLowerCase()));
    return { path: known ? path : undefined, flags: args.slice(0, i) };
  }

  // The makefile named by a file flag and the targets to build. Make accepts
  // flags between the targets as well.
  static #makefile(rule, args) {
    const targets = [];
    let path;
    for (let i = 0; i < args.length; i++) {
      if (rule.flags.includes(args[i])) path = args[++i];
      else if (!args[i].startsWith('-') && !args[i].includes('=')) targets.push(args[i]);
    }
    return { path, flags: args, targets };
  }

  // Everything is checked on the open descriptor, so a path swapped for a FIFO
  // cannot hang the hook (open without blocking, then require a regular file) and
  // a file that grows is never read past the cap (one byte more means too large).
  static #read(file) {
    let fd;
    try {
      const max = config.scriptFileMaxBytes;
      fd = openSync(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.size > max) return;
      const bytes = Buffer.alloc(max + 1);
      let length = 0;
      for (let count = 1; count > 0 && length <= max; length += count) {
        count = readSync(fd, bytes, length, max + 1 - length, null);
      }
      if (length > max || bytes.subarray(0, length).includes(0)) return;
      return bytes.toString('utf8', 0, length).replace(/^\uFEFF/, '');
    } catch {
      // A missing or unreadable file gives no content, so the command is read as before.
    } finally {
      try {
        if (fd !== undefined) closeSync(fd);
      } catch {
        // A failed close changes nothing about the answer.
      }
    }
  }

  // The recipe lines of the named targets, or of the first target when none is
  // named. Prerequisites are not followed. Each line loses its recipe prefix
  // and its make modifiers (@ - +), and $$ is the shell's own dollar sign.
  static #recipe(text, targets) {
    const lines = [];
    let taking = false, goal = false, continued = false;
    for (const line of text.split(/\r?\n/)) {
      if (continued || line.startsWith('\t')) {
        if (taking) lines.push(line.replace(continued ? /^\t/ : /^\t[@+\-\s]*/, ''));
        continued = line.endsWith('\\');
        continue;
      }
      if (!line.trim() || line.trimStart().startsWith('#')) continue;
      const names = /^([^\s#:=][^#:=]*?)\s*:(?!=|:=)/.exec(line)?.[1].trim().split(/\s+/);
      taking = Boolean(names) && (targets.length ? names.some(name => targets.includes(name)) : !goal && names.some(plain));
      goal ||= Boolean(names?.some(plain));
    }
    return lines.join('\n').replaceAll('$$', () => '$');
  }
}
