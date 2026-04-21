import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, test, expect } from 'vitest'

import { canonicalize } from '@/index'

const THIS_DIRECTORY = dirname(fileURLToPath(import.meta.url))
const INPUT_DIRECTORY = join(THIS_DIRECTORY, 'fixtures/rfc8785/input')
const OUTPUT_DIRECTORY = join(THIS_DIRECTORY, 'fixtures/rfc8785/output')

describe('every official RFC 8785 test vector from cyberphone/json-canonicalization produces the expected canonical form byte for byte', () => {
  if (!existsSync(INPUT_DIRECTORY)) {
    test.skip('test vectors directory is missing, run Slice 9 Step 1 to vendor the fixtures', () => {})
    return
  }

  const vectorFiles = readdirSync(INPUT_DIRECTORY).filter((fileName) => {
    return fileName.endsWith('.json')
  })

  for (const fileName of vectorFiles) {
    test(`vector file ${fileName} canonicalizes to the expected bytes`, () => {
      const inputContent = readFileSync(join(INPUT_DIRECTORY, fileName), 'utf8')
      const expectedContent = readFileSync(join(OUTPUT_DIRECTORY, fileName), 'utf8')
      const parsedInput = JSON.parse(inputContent)
      // The upstream output files may end with a trailing newline from the
      // editor. The canonical form itself never ends with a newline, so we
      // strip a single trailing newline before comparing.
      const expectedCanonical = expectedContent.replace(/\n$/, '')
      expect(canonicalize(parsedInput)).toBe(expectedCanonical)
    })
  }
})
