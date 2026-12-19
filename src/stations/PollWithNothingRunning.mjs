export class PollWithNothingRunning {
  check() {
    return 'no tracked call of this caller is running and no recent result is available';
  }
}
