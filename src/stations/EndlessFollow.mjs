import { config } from '../HookEvent.mjs';

const shell = config.shell;
const followPattern = new RegExp(shell.followPattern);

export class EndlessFollow {
  static matches(name, args) {
    const follow = args.some(arg => shell.followFlags.includes(arg) || followPattern.test(arg));
    const watch = shell.followCommands.some(rule => rule.tool === name &&
      (!rule.prefix || rule.prefix.every((word, i) => args[i] === word)) &&
      (!rule.flag || args.includes(rule.flag)));
    return watch || shell.forever.includes(name) ||
      (shell.followTools.includes(name) && follow) ||
      (shell.readContent.includes(name) && args.includes(shell.contentWait)) ||
      (shell.logTools.includes(name) && args.includes(shell.logs) && follow) ||
      (shell.probe.includes(name) && args.some(arg => shell.foreverFlags.includes(arg)));
  }

  check(item) {
    if (item.type === 'follow') return item.name + ' waits in the foreground';
  }
}
