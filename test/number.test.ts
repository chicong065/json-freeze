import { describe, test, expect } from 'vitest'

import { CanonicalizeError } from '@/errors'
import { canonicalizeNumber } from '@/number'

describe('canonicalizeNumber implements RFC 8785 section 3.2.2.3 number serialization via ECMAScript Number.prototype.toString', () => {
  test('both positive zero and negative zero serialize to the literal string "0"', () => {
    expect(canonicalizeNumber(0, [])).toBe('0')
    expect(canonicalizeNumber(-0, [])).toBe('0')
  })

  test('positive and negative integers serialize using the standard JS number toString form', () => {
    expect(canonicalizeNumber(1, [])).toBe('1')
    expect(canonicalizeNumber(-1, [])).toBe('-1')
    expect(canonicalizeNumber(42, [])).toBe('42')
    expect(canonicalizeNumber(-42, [])).toBe('-42')
  })

  test('positive and negative decimal values emit the shortest fractional representation', () => {
    expect(canonicalizeNumber(0.1, [])).toBe('0.1')
    expect(canonicalizeNumber(1.5, [])).toBe('1.5')
    expect(canonicalizeNumber(-1.5, [])).toBe('-1.5')
  })

  test('very large or very small magnitudes switch to scientific notation at the JS engine thresholds', () => {
    expect(canonicalizeNumber(1e21, [])).toBe('1e+21')
    expect(canonicalizeNumber(1e-7, [])).toBe('1e-7')
  })

  test('a NaN input throws NON_FINITE_NUMBER and preserves the path parameter on the error', () => {
    expect(() => canonicalizeNumber(NaN, ['x'])).toThrow(CanonicalizeError)
    try {
      canonicalizeNumber(NaN, ['x'])
    } catch (error) {
      expect((error as CanonicalizeError).code).toBe('NON_FINITE_NUMBER')
      expect((error as CanonicalizeError).path).toEqual(['x'])
    }
  })

  test('both positive and negative Infinity throw NON_FINITE_NUMBER because RFC 8785 forbids them', () => {
    expect(() => canonicalizeNumber(Infinity, [])).toThrow(CanonicalizeError)
    expect(() => canonicalizeNumber(-Infinity, [])).toThrow(CanonicalizeError)
  })
})
