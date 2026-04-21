import { describe, test, expect } from 'vitest'

import { CanonicalizeError } from '@/errors'
import { canonicalize, canonicalizeBytes } from '@/index'

describe('canonicalize converts JSON primitives to their literal keyword or numeric form', () => {
  test('null serializes to the literal string "null"', () => {
    expect(canonicalize(null)).toBe('null')
  })

  test('true and false serialize to their lowercase keyword form', () => {
    expect(canonicalize(true)).toBe('true')
    expect(canonicalize(false)).toBe('false')
  })

  test('numbers dispatch to canonicalizeNumber which implements RFC 8785 section 3.2.2.3', () => {
    expect(canonicalize(0)).toBe('0')
    expect(canonicalize(42)).toBe('42')
    expect(canonicalize(-1.5)).toBe('-1.5')
  })

  test('strings dispatch to canonicalizeString which implements RFC 8785 section 3.2.2.2', () => {
    expect(canonicalize('hello')).toBe('"hello"')
    expect(canonicalize('')).toBe('""')
  })
})

describe('canonicalize serializes arrays while preserving element order and recursing into each element', () => {
  test('an empty array becomes the literal string "[]"', () => {
    expect(canonicalize([])).toBe('[]')
  })

  test('a flat array of primitives keeps its original element order in the output', () => {
    expect(canonicalize([3, 1, 2])).toBe('[3,1,2]')
  })

  test('nested arrays are serialized recursively and retain their structure at every depth', () => {
    expect(canonicalize([[1, 2], [3]])).toBe('[[1,2],[3]]')
  })

  test('an array of mixed types serializes each element using its own dispatch path', () => {
    expect(canonicalize([1, 'two', true, null])).toBe('[1,"two",true,null]')
  })
})

describe('canonicalize serializes objects with keys sorted by UTF-16 code unit order and no whitespace anywhere in the output', () => {
  test('an empty object becomes the literal string "{}"', () => {
    expect(canonicalize({})).toBe('{}')
  })

  test('object keys are emitted in ascending lexicographic order regardless of insertion order', () => {
    expect(canonicalize({ b: 2, a: 1 })).toBe('{"a":1,"b":2}')
    expect(canonicalize({ z: 1, a: 2, m: 3 })).toBe('{"a":2,"m":3,"z":1}')
  })

  test('uppercase letters sort before lowercase letters because UTF-16 code unit 0x41 (A) precedes 0x61 (a)', () => {
    expect(canonicalize({ a: 1, A: 2 })).toBe('{"A":2,"a":1}')
  })

  test('objects nested inside other objects have their own keys sorted independently at every level', () => {
    const input = { b: { y: 1, x: 2 }, a: 3 }
    expect(canonicalize(input)).toBe('{"a":3,"b":{"x":2,"y":1}}')
  })

  test('the output never contains a space, tab, or newline between tokens', () => {
    expect(canonicalize({ a: [1, 2], b: { c: 3 } })).toBe('{"a":[1,2],"b":{"c":3}}')
  })
})

describe('canonicalize invokes the toJSON method on objects that define one, matching JSON.stringify semantics', () => {
  test('an object with a toJSON method has its return value serialized instead of its own enumerable keys', () => {
    const valueWithToJSON = {
      toJSON() {
        return { a: 1 }
      },
    }
    expect(canonicalize(valueWithToJSON)).toBe('{"a":1}')
  })

  test('Date instances use the built in toJSON which returns an ISO 8601 string', () => {
    const fixedDate = new Date('2024-01-01T00:00:00.000Z')
    expect(canonicalize(fixedDate)).toBe('"2024-01-01T00:00:00.000Z"')
  })

  test('toJSON is applied to values nested inside objects, not only at the root', () => {
    const inner = {
      toJSON() {
        return 'inner'
      },
    }
    expect(canonicalize({ x: inner })).toBe('{"x":"inner"}')
  })
})

describe('canonicalize threads the optional replacer through every key so callers can transform values before serialization', () => {
  test('the replacer can transform primitive numeric values and the transformed value is what gets serialized', () => {
    const result = canonicalize(
      { a: 1, b: 2 },
      {
        replacer(_key, value) {
          return typeof value === 'number' ? value * 10 : value
        },
      }
    )
    expect(result).toBe('{"a":10,"b":20}')
  })

  test('the replacer lets callers convert BigInt values to strings so non spec types can be represented', () => {
    const data = { big: 9007199254740993n }
    const result = canonicalize(data, {
      replacer(_key, value) {
        return typeof value === 'bigint' ? value.toString() : value
      },
    })
    expect(result).toBe('{"big":"9007199254740993"}')
  })

  test('the first call to the replacer passes the empty string as the key to identify the root value', () => {
    const seenKeys: string[] = []
    canonicalize(
      { a: 1 },
      {
        replacer(key, value) {
          seenKeys.push(key)
          return value
        },
      }
    )
    expect(seenKeys[0]).toBe('')
  })

  test('a replacer that returns undefined for an object key causes that key to be omitted from the output', () => {
    const result = canonicalize(
      { a: 1, b: 2 },
      {
        replacer(key, value) {
          return key === 'b' ? undefined : value
        },
      }
    )
    expect(result).toBe('{"a":1}')
  })

  test('a replacer that returns undefined for an array element causes that position to emit as null', () => {
    const result = canonicalize([1, 2, 3], {
      replacer(key, value) {
        return key === '1' ? undefined : value
      },
    })
    expect(result).toBe('[1,null,3]')
  })
})

describe('canonicalize mirrors the JSON.stringify handling of undefined values depending on where they appear', () => {
  test('an object value of undefined causes the key to be omitted from the output entirely', () => {
    const objectWithUndefined: Record<string, unknown> = { a: 1, b: undefined }
    expect(canonicalize(objectWithUndefined)).toBe('{"a":1}')
  })

  test('an array element of undefined emits the literal null keyword in its position', () => {
    expect(canonicalize([1, undefined, 3])).toBe('[1,null,3]')
  })

  test('a root value of undefined throws UNSUPPORTED_TYPE because canonical output must be a string', () => {
    expect(() => canonicalize(undefined)).toThrow(CanonicalizeError)
    try {
      canonicalize(undefined)
    } catch (error) {
      expect((error as CanonicalizeError).code).toBe('UNSUPPORTED_TYPE')
      expect((error as CanonicalizeError).path).toEqual([])
    }
  })
})

describe('canonicalize throws UNSUPPORTED_TYPE for JavaScript values that have no representation in canonical JSON', () => {
  test('a BigInt value throws UNSUPPORTED_TYPE and the error records the path to the failing value', () => {
    expect(() => canonicalize(1n)).toThrow(CanonicalizeError)
    try {
      canonicalize({ x: 1n })
    } catch (error) {
      expect((error as CanonicalizeError).code).toBe('UNSUPPORTED_TYPE')
      expect((error as CanonicalizeError).path).toEqual(['x'])
    }
  })

  test('a Symbol value throws UNSUPPORTED_TYPE regardless of its position in the structure', () => {
    expect(() => canonicalize(Symbol('x'))).toThrow(CanonicalizeError)
  })

  test('a Function value throws UNSUPPORTED_TYPE regardless of its position in the structure', () => {
    expect(() => canonicalize(() => {})).toThrow(CanonicalizeError)
  })
})

describe('canonicalize detects circular references and throws CIRCULAR_REFERENCE without recursing forever', () => {
  test('an object that references itself directly throws CIRCULAR_REFERENCE', () => {
    const selfReferencing: Record<string, unknown> = { a: 1 }
    selfReferencing.self = selfReferencing
    expect(() => canonicalize(selfReferencing)).toThrow(CanonicalizeError)
    try {
      canonicalize(selfReferencing)
    } catch (error) {
      expect((error as CanonicalizeError).code).toBe('CIRCULAR_REFERENCE')
    }
  })

  test('an array that eventually references itself through nested positions throws CIRCULAR_REFERENCE', () => {
    const selfReferencingArray: unknown[] = [1, 2]
    selfReferencingArray.push(selfReferencingArray)
    expect(() => canonicalize(selfReferencingArray)).toThrow(CanonicalizeError)
  })

  test('a shared child object reached from two sibling keys is not a cycle and must serialize twice without error', () => {
    const sharedChild = { x: 1 }
    expect(() => canonicalize({ a: sharedChild, b: sharedChild })).not.toThrow()
    expect(canonicalize({ a: sharedChild, b: sharedChild })).toBe('{"a":{"x":1},"b":{"x":1}}')
  })
})

describe('canonicalizeBytes returns the canonical string encoded as UTF-8 bytes, ready to hand to a hasher or signer', () => {
  test('the return value is always a Uint8Array regardless of input shape', () => {
    const result = canonicalizeBytes({ a: 1 })
    expect(result).toBeInstanceOf(Uint8Array)
  })

  test('the bytes exactly match TextEncoder UTF-8 encoding of the canonicalize string output', () => {
    const value = { name: 'café', n: 42 }
    const expected = new TextEncoder().encode(canonicalize(value))
    expect(canonicalizeBytes(value)).toEqual(expected)
  })

  test('non ASCII code points appear in the output as their multibyte UTF-8 sequences rather than as \\uXXXX escapes', () => {
    const bytes = canonicalizeBytes('é')
    // UTF-8 encoding of the string "é" between double quotes is:
    // 0x22 (opening quote), 0xC3 0xA9 (the two byte UTF-8 for é), 0x22 (closing quote).
    expect(Array.from(bytes)).toEqual([0x22, 0xc3, 0xa9, 0x22])
  })

  test('options such as replacer pass through to the underlying canonicalize call', () => {
    const bytes = canonicalizeBytes(
      { big: 1n },
      {
        replacer(_key, value) {
          return typeof value === 'bigint' ? value.toString() : value
        },
      }
    )
    const decoded = new TextDecoder().decode(bytes)
    expect(decoded).toBe('{"big":"1"}')
  })
})
