export class MentionOnly {
  check(item) {
    if (item.type === 'mention') return 'pass';
  }
}
