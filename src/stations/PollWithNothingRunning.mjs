export class PollWithNothingRunning {
  check(item) {
    if (item.job) return 'this caller already received the end of that job';
    return 'no tracked call of this caller is running and no recent result is available';
  }
}
