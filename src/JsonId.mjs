// Keep the log's string column and the spelling of ordinary text ids.
// A tagged JSON value cannot collide with text, even text containing the tag.
export class JsonId {
  static encode(value) {
    if (value == null) return '';
    if (typeof value === 'string' && !value.startsWith('\0')) return value;
    return '\0' + JSON.stringify(value, JsonId.sorted);
  }

  // Object member order has no meaning in JSON. Keep array order intact.
  static sorted(key, value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(name => [name, value[name]]));
  }
}
