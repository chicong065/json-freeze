import { describe, test, expect } from 'vitest'

import { CanonicalizeError } from '@/errors'

describe('CanonicalizeError stores a typed error code, a message, and a path pointing at the failing value', () => {
  test('instances are detectable as both Error and CanonicalizeError via instanceof', () => {
    const error = new CanonicalizeError('UNSUPPORTED_TYPE', 'bigint not allowed', ['a', 'b'])
    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(CanonicalizeError)
  })

  test('the constructor copies code, message, and path onto the instance fields', () => {
    const error = new CanonicalizeError('NON_FINITE_NUMBER', 'NaN not representable', ['x', '0'])
    expect(error.code).toBe('NON_FINITE_NUMBER')
    expect(error.message).toBe('NaN not representable')
    expect(error.path).toEqual(['x', '0'])
  })

  test('the instance name is the literal string "CanonicalizeError" so log output is unambiguous', () => {
    const error = new CanonicalizeError('CIRCULAR_REFERENCE', 'cycle', [])
    expect(error.name).toBe('CanonicalizeError')
  })

  test('every declared CanonicalizeErrorCode value is accepted by the constructor', () => {
    const codes = ['UNSUPPORTED_TYPE', 'NON_FINITE_NUMBER', 'CIRCULAR_REFERENCE', 'DUPLICATE_KEY'] as const
    for (const code of codes) {
      const error = new CanonicalizeError(code, 'x', [])
      expect(error.code).toBe(code)
    }
  })
})
