import { shake256 } from '@noble/hashes/sha3.js'
import { BASE, HEADER, N, validate } from './format.ts'

/**
 * Eight balanced Feistel rounds. On every other round the halves trade
 * roles, so there is no need to move them or allocate the full mask.
 */
export function permute(digits: Uint8Array, inverse = false) {
  if (!digits.length || digits.length % 2) throw new RangeError('Expected two equal nonempty halves.')
  validate(digits, digits.length, 0, 'position')
  const output = new Uint8Array(digits)
  const half = output.length / 2
  const halves = [output.subarray(0, half), output.subarray(half)]
  const prefix = HEADER.slice()
  const buffer = new Uint8Array(Math.min(136 * 128, half * 2))
  for (let step = 0; step < 8; step++) {
    const round = inverse ? 7 - step : step
    const target = halves[round & 1]
    prefix[6] = round // A single round byte replaces the file header's NUL.
    const xof = shake256.create().update(prefix).update(halves[1 - (round & 1)])
    let j = 0
    while (j < half) {
      xof.xofInto(buffer)
      for (let i = 0; i < buffer.length && j < half; i++) {
        const sample = buffer[i]
        if (sample >= BASE * 2) continue
        const shift = sample >= BASE ? sample - BASE : sample
        const sum = target[j] + (inverse ? -shift : shift)
        target[j++] = sum < 0 ? sum + BASE : sum >= BASE ? sum - BASE : sum
      }
    }
    xof.destroy()
  }
  return output
}

export function generate(position: Uint8Array) {
  if (position.length !== N) throw new RangeError('Invalid position length.')
  const book = permute(position)
  for (let i = 0; i < N; i++) book[i] += 32
  return book
}

export function locate(book: Uint8Array) {
  validate(book, N, 32, 'book')
  const digits = new Uint8Array(N)
  for (let i = 0; i < N; i++) digits[i] = book[i] - 32
  return permute(digits, true)
}
