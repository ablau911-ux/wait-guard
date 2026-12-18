export class BackgroundJob {
  check(item) {
    if (item.background) return 'pass';
  }
}
