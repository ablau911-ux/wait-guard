import { config } from '../HookEvent.mjs';

export class EndlessFollow {
  check(item) {
    const { name, args } = item;
    if (!name || item.capped) return;
    const shell = config.shell;
    const follow = args.some(arg => shell.followFlags.includes(arg) ||
      arg.startsWith('--follow=') || /^-[a-z]*f[a-z]*$/.test(arg));
    if (shell.forever.includes(name) ||
        (shell.followTools.includes(name) && follow) ||
        (shell.readContent.includes(name) && args.includes('-wait')) ||
        (shell.logTools.includes(name) && args.includes('logs') && follow) ||
        (name === 'kubectl' && args.includes('wait')) ||
        (name === 'gh' && ((args[0] === 'run' && args[1] === 'watch') ||
          (args[0] === 'pr' && args[1] === 'checks' && args.includes('--watch')))) ||
        (shell.probe.includes(name) && args.some(arg => shell.foreverFlags.includes(arg)))) {
      return name + ' waits in the foreground';
    }
  }
}
