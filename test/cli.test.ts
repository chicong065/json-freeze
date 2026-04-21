import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, test, expect, beforeAll } from 'vitest'

const CLI_PATH = 'bin/json-freeze.js'
const BUILT_LIBRARY_PATH = 'dist/index.js'

function runCli(args: string[], stdinInput?: string) {
  return spawnSync('node', [CLI_PATH, ...args], {
    input: stdinInput ?? '',
    encoding: 'utf8',
  })
}

describe('the json-freeze CLI reads JSON from stdin or a file and writes the RFC 8785 canonical form to stdout', () => {
  beforeAll(() => {
    if (!existsSync(BUILT_LIBRARY_PATH)) {
      throw new Error('Build output is missing. Run `pnpm build` before `pnpm test` so the CLI can import from dist.')
    }
  })

  test('piping JSON through stdin yields the canonical form on stdout followed by a trailing newline', () => {
    const result = runCli([], '{"b":2,"a":1}')
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('{"a":1,"b":2}\n')
    expect(result.stderr).toBe('')
  })

  test('reading from a named file argument canonicalizes the file contents regardless of key order', () => {
    const tempFile = join(tmpdir(), `json-freeze-cli-${Date.now()}.json`)
    writeFileSync(tempFile, '{"z":1,"a":2}')
    try {
      const result = runCli([tempFile])
      expect(result.status).toBe(0)
      expect(result.stdout).toBe('{"a":2,"z":1}\n')
    } finally {
      unlinkSync(tempFile)
    }
  })

  test('malformed JSON input exits with status 1 and writes an explanatory message to stderr', () => {
    const result = runCli([], 'not json')
    expect(result.status).toBe(1)
    expect(result.stderr.toLowerCase()).toMatch(/parse|unexpected|json/)
    expect(result.stdout).toBe('')
  })

  test('an empty stdin stream exits with status 1 because an empty buffer is not valid JSON', () => {
    const result = runCli([], '')
    expect(result.status).toBe(1)
  })

  test('the --help flag prints usage information to stdout and exits with status 0', () => {
    const result = runCli(['--help'])
    expect(result.status).toBe(0)
    expect(result.stdout.toLowerCase()).toContain('usage')
  })

  test('a missing file argument exits with status 1 and the stderr message mentions the read failure', () => {
    const result = runCli(['/tmp/this-file-should-not-exist-json-freeze-test'])
    expect(result.status).toBe(1)
    expect(result.stderr.toLowerCase()).toMatch(/read|enoent|no such/)
  })
})
