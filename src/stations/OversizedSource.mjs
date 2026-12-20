import { config } from '../HookEvent.mjs';

// The guard reads at most config.maxSourceChars of a command or script. Past
// that it cannot tell whether the source waits, so it refuses the source. The
// reason holds only the length, never the text, so it is built in constant time.
export class OversizedSource {
  check(item) {
    if (!item.oversize) return;
    return 'the source has ' + item.oversize + ' characters and the guard reads at most ' +
      config.maxSourceChars + ', so it cannot check it for waiting. ' +
      'Shorten the command, or move the work into a file and run that file.';
  }
}
