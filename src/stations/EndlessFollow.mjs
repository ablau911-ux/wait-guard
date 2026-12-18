import { config } from '../HookEvent.mjs';

const shell = config.shell;
const commands = shell.followCommands.map(rule => ({
  ...rule,
  pattern: rule.pattern ? new RegExp(rule.pattern) :
    rule.flagPattern ? new RegExp(rule.flagPattern, 'i') : undefined,
}));

export class EndlessFollow {
  static matches(name, args, lower, powershell) {
    if (shell.probe.includes(name)) {
      return !lower.some(arg => shell.countFlags.includes(arg)) &&
        lower.some(arg => shell.foreverFlags.includes(arg));
    }
    return shell.forever.includes(name) || commands.some(rule =>
      rule.tools.includes(name) && (!rule.powershell || powershell) &&
      (!rule.prefix || rule.prefix.every((word, i) => lower[i] === word)) &&
      (!rule.word || lower.includes(rule.word)) &&
      (!rule.flag || lower.includes(rule.flag)) &&
      (!rule.pattern || args.some(arg => rule.pattern.test(arg))));
  }

  check(item) {
    if (item.type === 'follow') return item.name + ' waits in the foreground';
  }
}
