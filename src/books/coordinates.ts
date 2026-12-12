import { BASE, N } from './format.ts'

// A physical address has two immense axes, plus one shelf and one slot.
// A shared HELL/1 digit is 19 choices along the stacks × 5 vertically.
// Each extra split moves a factor between the axes without losing any books.
// The chosen split accounts for 64 m per aisle and 1.92 m per gallery.
export const SHARED = 3006
export const VERTICAL = { low: 654937, high: 5 }
export const HORIZONTAL = { low: N - 2 - SHARED - VERTICAL.low, high: 19 }
export const AISLES_PER_STATION = 5
const OUTER_OFFSET = (AISLES_PER_STATION - 1) / 2
type Axis = typeof VERTICAL
export const MID = (BASE - 1) / 2
const SHORT = 8 // 95^8 still fits in a safe JS integer.
const SHORT_LIMIT = BASE ** SHORT
const PRIME_LIMIT = (SHORT_LIMIT - 1) / 2
const RADIX = BigInt(BASE)
const CODE_BASE = 36
export const CODE_TAIL = 6
const TAIL_RANGE = CODE_BASE ** CODE_TAIL

export function logSize(axis: Axis) {
  return axis.low * Math.log10(BASE) + SHARED * Math.log10(axis.high)
}

export const locationCode = (n: number | bigint, width = 2) =>
  n.toString(CODE_BASE).toUpperCase().padStart(width, '0')

export function parseIndex(value: string) {
  const s = value.trim()
  const n = /^[0-9a-z]{1,2}$/i.test(s) ? parseInt(s, CODE_BASE) : NaN
  if (Number.isNaN(n) || n >= BASE) throw new RangeError('Use base-36 codes from 00 to ' + locationCode(BASE - 1) + ' for shelf and slot.')
  return n
}

function signedCode(n: number) {
  return (n < 0 ? '-' : '') + locationCode(Math.abs(n))
}

function padded(axis: Axis, length: number, value: number) {
  const data = new Uint8Array(length)
  if (value) {
    data.fill(value)
    if (length > axis.low) data.fill(value === MID ? (axis.high - 1) / 2 : axis.high - 1, 0, length - axis.low)
  }
  return data
}

/** Omit runs of leading zeroes or midpoint digits. An ordinary walk,
 * climb or fall only needs a few bytes per coordinate, even at PRIME. */
export abstract class Coordinate {
  readonly axis: Axis
  readonly padding: number
  readonly digits: Uint8Array
  readonly size: number

  protected constructor(axis: Axis, bytes: Uint8Array, padding: number) {
    this.axis = axis
    this.size = axis.low + SHARED
    if (bytes.length > this.size) throw new RangeError('Coordinate too long.')
    const high = bytes.length - axis.low
    const middle = (axis.high - 1) / 2
    if (bytes.length === this.size) padding = bytes[0] === middle ? MID : 0
    this.padding = padding
    let start = 0
    while (start < bytes.length && bytes[start] === (start < high && padding ? middle : padding)) start++
    this.digits = bytes.slice(start)
  }

  digit(place: number) {
    const i = this.digits.length - 1 - place
    return i >= 0 ? this.digits[i] :
      place >= this.axis.low && this.padding ? (this.axis.high - 1) / 2 : this.padding
  }

  raw() {
    const bytes = padded(this.axis, this.size, this.padding)
    bytes.set(this.digits, this.size - this.digits.length)
    return bytes
  }

  widthWith(other: Coordinate) {
    if (other.axis !== this.axis) throw new Error('The coordinates belong to different axes.')
    return this.padding === other.padding ? Math.max(this.digits.length, other.digits.length) : this.size
  }

  compare(other: Coordinate) {
    if (this === other) return 0
    for (let i = this.widthWith(other) - 1; i >= 0; i--) {
      const diff = this.digit(i) - other.digit(i)
      if (diff) return Math.sign(diff)
    }
    return 0
  }

  equals(other: Coordinate) { return this.compare(other) === 0 }

  protected small() {
    if (this.digits.length > SHORT + 1) return null
    return this.digits.reduce((n, d) => n * RADIX + BigInt(d - this.padding), 0n)
  }

  /** Add in mixed radix. The carry out of the most significant place
   * signals a real end of the library, never a wrap to the other end. */
  protected add(delta: number) {
    if (!Number.isSafeInteger(delta)) throw new RangeError('Invalid coordinate distance.')
    const length = Math.min(this.size, Math.max(SHORT + 1, this.digits.length + 1))
    const d = padded(this.axis, length, this.padding)
    d.set(this.digits, length - this.digits.length)
    for (let i = length - 1; delta && i >= 0; i--) {
      const base = i < length - this.axis.low ? this.axis.high : BASE
      const sum = d[i] + delta % base
      delta = Math.trunc(delta / base) + Math.floor(sum / base)
      d[i] = (sum + base) % base
    }
    return delta ? null : d
  }

  /** Exact low base-36 digits. Pairing two base-95 digits per iteration
   * bounds all intermediate values below 2^47, including station labels. */
  protected remainder(modulus: number, relative: boolean) {
    const d = this.digits.length === this.size ? this.digits : this.raw()
    let r = 0, i = 0
    for (; i < SHARED; i++) {
      r = (r * this.axis.high + d[i] - (relative ? (this.axis.high - 1) / 2 : 0)) % modulus
    }
    const pair = BASE * BASE
    const bias = relative ? (pair - 1) / 2 : 0
    for (; i + 1 < d.length; i += 2) {
      const v = r * pair + d[i] * BASE + d[i+1] - bias
      r = v - Math.floor(v / modulus) * modulus
    }
    if (i < d.length) r = (r * BASE + d[i] - (relative ? MID : 0)) % modulus
    return (r + modulus) % modulus
  }
}

export type Side = 'A' | 'B'

export class Floor extends Coordinate {
  readonly label: string
  readonly top: boolean
  readonly side: Side

  private constructor(bytes: Uint8Array, padding = 0) {
    super(VERTICAL, bytes, padding)
    this.top = this.digits.length === this.size && this.digit(0) >= BASE - 2 &&
      this.digits.subarray(0,-1).every((v,i) => v === (i < SHARED ? VERTICAL.high : BASE) - 1)
    // Two raw gallery ordinals per height. The midpoint ordinal is odd,
    // so the original PRIME volumes still sit on side A.
    const offset = this.small()
    if (offset !== null) {
      const ordinal = this.padding ? offset + 1n : offset
      const n = ordinal >> 1n
      if (this.padding ? n >= -PRIME_LIMIT && n <= PRIME_LIMIT : n < SHORT_LIMIT) {
        this.side = ordinal & 1n ? 'A' : 'B'
        if (this.padding) {
          this.label = n === 0n ? 'PRIME' : 'PRIME' + (n > 0n ? '+' : '') + locationCode(n, 1)
        } else {
          const code = locationCode(n)
          this.label = code.startsWith('PRIME') ? '0' + code : code
        }
        return
      }
    }
    const tail = this.remainder(2 * TAIL_RANGE, false)
    this.side = tail % 2 ? 'A' : 'B'
    this.label = '…' + locationCode(Math.floor(tail / 2), CODE_TAIL)
  }

  static fromDigits(bytes: Uint8Array) { return new Floor(bytes) }

  static prime(offset = 0, side: Side = 'A') {
    if (!Number.isSafeInteger(offset) || Math.abs(offset) > PRIME_LIMIT) throw new RangeError('Invalid PRIME offset.')
    return new Floor(new Uint8Array(), MID).shift(2 * offset - Number(side === 'B'))
  }

  static parse(value: string, side: Side = 'A') {
    const s = value.trim().replace('−', '-')
    const match = /^PRIME([+-][0-9a-z]{1,11})?$/i.exec(s)
    if (match) return Floor.prime(parseInt(match[1] ?? '0', CODE_BASE), side)
    if (/^PRIME/i.test(s) || !/^[0-9a-z]{1,11}$/i.test(s)) {
      throw new RangeError('Enter PRIME, an offset such as PRIME-1A, or a base-36 floor code. Load a .hell file for longer addresses.')
    }
    return Floor.decimal(parseInt(s, CODE_BASE), side)
  }

  static decimal(s: string | number, side: Side = 'A') {
    if (!/^\d{1,16}$/.test(String(s)) || Number(s) >= SHORT_LIMIT) {
      throw new RangeError('Enter PRIME, a floor such as PRIME-1, or a floor number. For longer addresses, load a .hell file.')
    }
    const d = []
    let n = BigInt(s) * 2n + BigInt(side === 'A')
    while (n > 0) {
      d.push(Number(n % RADIX))
      n /= RADIX
    }
    return new Floor(new Uint8Array(d.reverse()))
  }

  get bottom() { return !this.padding && this.digits.length <= 1 && this.digit(0) <= 1 }
  get long() { return this.label.startsWith('…') }

  opposite() {
    if (this.top && this.side === 'B') return null
    return this.shift(this.side === 'A' ? -1 : 1)
  }

  step(delta: number) {
    if (!Number.isSafeInteger(2 * delta)) throw new RangeError('Invalid floor distance.')
    if (!delta || (delta < 0 ? this.bottom : this.top)) return this
    return this.shift(delta * 2)
  }

  private shift(delta: number): Floor {
    if (!delta) return this
    const d = this.add(delta)
    if (d) return new Floor(d, this.padding)
    if (delta < 0) return Floor.decimal(0, this.side)
    const end = padded(VERTICAL, this.size, BASE - 1)
    if (this.side === 'A') end[end.length-1]--
    return new Floor(end)
  }

  compareLevel(other: Floor) {
    return this.side === other.side ? this.compare(other) :
      this.side === 'A' ? this.opposite()!.compare(other) : this.compare(other.opposite()!)
  }
}

/** A signed aisle address, measured from the middle of the long wall.
 * Positive codes increase in the same physical direction on A and B. */
export class Aisle extends Coordinate {
  readonly offset: number | null
  readonly label: string
  readonly stationLabel: string
  // Only the anchors of the first and last stations have an end wall.
  readonly endStation: -1 | 0 | 1 = 0

  private constructor(bytes: Uint8Array, padding = 0) {
    super(HORIZONTAL, bytes, padding)
    const n = this.padding ? this.small() : null
    if (n !== null && n >= Number.MIN_SAFE_INTEGER && n <= Number.MAX_SAFE_INTEGER) {
      this.offset = Number(n)
      this.label = signedCode(this.offset)
      this.stationLabel = signedCode(Math.floor(this.offset / AISLES_PER_STATION))
    } else {
      this.offset = null
      if (!this.padding && this.digits.length === 1 && this.digit(0) === OUTER_OFFSET) this.endStation = -1
      if (this.digits.length === this.size && this.digit(0) === BASE - 1 - OUTER_OFFSET &&
          this.digits.subarray(0,-1).every((v,i) => v === (i < SHARED ? HORIZONTAL.high : BASE) - 1)) this.endStation = 1
      const negative = this.compare(CENTRE) < 0
      const modulus = TAIL_RANGE * AISLES_PER_STATION
      const tail = this.remainder(modulus, true)
      const magnitude = negative ? (modulus - tail) % modulus : tail
      const prefix = negative ? '-…' : '…'
      this.label = prefix + locationCode(magnitude % TAIL_RANGE, CODE_TAIL)
      const count = magnitude / AISLES_PER_STATION
      const station = negative ? Math.ceil(count) : Math.floor(count)
      this.stationLabel = prefix + locationCode(station % TAIL_RANGE, CODE_TAIL)
    }
  }

  static fromDigits(bytes: Uint8Array) { return new Aisle(bytes) }
  static outerStation(direction: number) {
    if (direction < 0) return new Aisle(Uint8Array.of(OUTER_OFFSET))
    const end = padded(HORIZONTAL, SHARED + HORIZONTAL.low, BASE - 1)
    end[end.length - 1] -= OUTER_OFFSET
    return new Aisle(end)
  }
  static at(offset = 0) {
    const centre = new Aisle(new Uint8Array(), MID)
    return centre.step(offset)!
  }

  static parse(value: string) {
    const s = value.trim().replace('−','-')
    const n = /^[+-]?[0-9a-z]{1,11}$/i.test(s) ? parseInt(s, CODE_BASE) : NaN
    if (!Number.isSafeInteger(n)) throw new RangeError('Enter an aisle such as 00, 2N or -1A. Load a .hell file for longer addresses.')
    return Aisle.at(n)
  }

  get long() { return this.offset === null }

  step(delta: number): Aisle | null {
    if (delta === 0) return this
    const d = this.add(delta)
    return d ? new Aisle(d, this.padding) : null
  }
}

export const CENTRE = Aisle.at()

/** Subtract before taking logs. Borrowing through the mixed-radix seam
 * preserves the distance between adjacent, million-digit coordinates. */
export function difference(a: Coordinate, b: Coordinate) {
  const sign = a.compare(b)
  if (!sign) return {sign:0, units:0, log10:-Infinity}
  const high = sign > 0 ? a : b, low = sign > 0 ? b : a
  const width = high.widthWith(low)
  let borrow = 0, fraction = 0, leading = 0, place = 0, previous = BASE, exact = 0
  for (let i = 0; i < width; i++) {
    const base = i < a.axis.low ? BASE : a.axis.high
    let digit = high.digit(i) - low.digit(i) - borrow
    borrow = Number(digit < 0)
    digit += borrow * base
    if (i <= SHORT) exact += digit * BASE ** i
    fraction = digit + fraction / previous
    previous = base
    if (digit) {
      leading = fraction
      place = i
    }
  }
  const log10 = Math.log10(leading) + Math.min(place, a.axis.low) * Math.log10(BASE)
    + Math.max(0, place - a.axis.low) * Math.log10(a.axis.high)
  const units = place <= SHORT ? exact : 10 ** log10
  return {sign, units:sign * units, log10}
}
