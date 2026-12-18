export class BusyLoop {
  check(item) {
    if (item.type === 'busy') return 'loop with no work or pause';
  }
}
