export class TimerAsLimit {
  check(item) {
    if (item.limit) return 'pass';
  }
}
