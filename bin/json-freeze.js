#!/usr/bin/env node
/**
 * Tiny CLI for json-freeze.
 *
 * Reads a JSON document from a file argument or from standard input, writes
 * the RFC 8785 canonical form to standard output, and exits.
 *
 * Exit codes:
 *   0  success
 *   1  input, file, or JSON parse error
 *   2  canonicalization error such as an unsupported type, non finite number,
 *      or circular reference
 */
import { readFileSync } from 'node:fs'

import { canonicalize, CanonicalizeError } from 'json-freeze'

const USAGE_MESSAGE = `Usage: json-freeze [file]

Reads JSON from stdin or the given file, writes the RFC 8785 canonical form
to stdout, and exits. A trailing newline is appended to the output for shell
friendliness.

Exit codes:
  0  success
  1  input, file, or JSON parse error
  2  canonicalization error (unsupported type, non finite number, cycle)

Options:
  -h, --help    show this help text
`

async function main() {
  const firstArgument = process.argv[2]

  if (firstArgument === '-h' || firstArgument === '--help') {
    process.stdout.write(USAGE_MESSAGE)
    process.exit(0)
  }

  let rawInput
  try {
    if (firstArgument !== undefined) {
      rawInput = readFileSync(firstArgument, 'utf8')
    } else {
      rawInput = await readStdin()
    }
  } catch (ioError) {
    process.stderr.write(`read error: ${ioError.message}\n`)
    process.exit(1)
  }

  let parsedValue
  try {
    parsedValue = JSON.parse(rawInput)
  } catch (parseError) {
    process.stderr.write(`JSON parse error: ${parseError.message}\n`)
    process.exit(1)
  }

  try {
    process.stdout.write(canonicalize(parsedValue) + '\n')
  } catch (canonicalizeError) {
    if (canonicalizeError instanceof CanonicalizeError) {
      const pathSuffix = canonicalizeError.path.length > 0 ? ` at path [${canonicalizeError.path.join(', ')}]` : ''
      process.stderr.write(
        `canonicalize error (${canonicalizeError.code})${pathSuffix}: ${canonicalizeError.message}\n`
      )
    } else {
      process.stderr.write(`unexpected error: ${String(canonicalizeError)}\n`)
    }
    process.exit(2)
  }
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let buffer = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => {
      buffer += chunk
    })
    process.stdin.on('end', () => {
      resolve(buffer)
    })
    process.stdin.on('error', (streamError) => {
      reject(streamError)
    })
  })
}

main().catch((unexpectedError) => {
  process.stderr.write(`fatal error: ${String(unexpectedError)}\n`)
  process.exit(1)
})
