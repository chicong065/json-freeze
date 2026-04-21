export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

export type Options = {
  /**
   * Called after the optional toJSON hook and before the type dispatch step.
   * The signature matches the replacer that JSON.stringify accepts.
   */
  replacer?: (this: unknown, key: string, value: unknown) => unknown
}
