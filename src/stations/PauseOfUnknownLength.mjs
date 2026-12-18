export class PauseOfUnknownLength {
  check(item) {
    if (item.type === 'pause' && !Number.isFinite(item.ms)) return 'pause length is unknown';
  }
}
