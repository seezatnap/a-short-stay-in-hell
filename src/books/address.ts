import { BASE, FLOOR_BYTES, join, split } from './format.ts'

export const two = (n: number) => String(n).padStart(2, '0')

// Only the human-readable address changes radix. HELL/1 digits stay in base 95.
const CODE_BASE = 36
export const locationCode = (n: number | bigint, width = 2) =>
  n.toString(CODE_BASE).toUpperCase().padStart(width, '0')

export function parseIndex(value: string) {
  const s = value.trim()
  const n = /^[0-9a-z]{1,2}$/i.test(s) ? parseInt(s, CODE_BASE) : NaN
  if (Number.isNaN(n) || n >= BASE) throw new RangeError('Use base-36 codes from 00 to ' + locationCode(BASE - 1) + ' for aisle, shelf and slot.')
  return n
}

export const FLOOR_TAIL = 6
const PAIR_MODULUS = 2 * CODE_BASE ** FLOOR_TAIL
const TRIPLET_BASE = BASE ** 3

/** The remainder of 2L + side gives both the gallery bit and the final
 * base-36 digits of level L. Each group of three keeps the intermediate
 * value below 2 × 36^6 × 95^3, safely within exact integer precision. */
function ordinalRemainder(bytes: Uint8Array, padding: number) {
  let r = 0
  if (padding) {
    for (let i = bytes.length; i < FLOOR_BYTES; i++) r = (r * BASE + padding) % PAIR_MODULUS
  }
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const group = (bytes[i] * BASE + bytes[i + 1]) * BASE + bytes[i + 2]
    const v = r * TRIPLET_BASE + group
    // Avoid a floating-point remainder call for every three bytes. The
    // quotient stays below 95^3 and the product below 2^52.
    r = v - Math.floor(v / PAIR_MODULUS) * PAIR_MODULUS
  }
  for (; i < bytes.length; i++) r = (r * BASE + bytes[i]) % PAIR_MODULUS
  return r
}

// In base 95 the midpoint (95^FLOOR_BYTES - 1) / 2 is all 47s.
const PRIME_DIGIT = (BASE - 1) / 2
const SHORT_DIGITS = 8 // Even 95^8 - 1 fits exactly in a JS integer.
const RADIX = BigInt(BASE)
const SHORT_LIMIT = BASE ** SHORT_DIGITS
const PRIME_LIMIT = (SHORT_LIMIT - 1) / 2
export type Side = 'A' | 'B'

/** Keep the common leading zeros or 47s implicit. A step near PRIME and a
 * message to a scan worker both need only the few digits that changed. */
export class Floor {
  readonly padding: number
  readonly digits: Uint8Array
  readonly label: string
  readonly top: boolean
  readonly side: Side

  private constructor(bytes: Uint8Array, padding = 0) {
    // Full addresses, including those recovered from a book, set their own prefix.
    if (bytes.length === FLOOR_BYTES) padding = bytes[0] === PRIME_DIGIT ? PRIME_DIGIT : 0
    this.padding = padding
    let start = 0
    while (start < bytes.length && bytes[start] === padding) start++
    const digits = this.digits = bytes.slice(start)
    // HELL/1 keeps every original byte. Physical level L holds raw floors
    // 2L (B) and 2L+1 (A), so the all-47s PRIME address stays on side A.
    const last = BASE - 1
    this.top = digits.length === FLOOR_BYTES && digits.at(-1)! >= last - 1 &&
      digits.subarray(0,-1).every(v => v === last)
    if (digits.length <= SHORT_DIGITS + 1) {
      // Relative to side B at either origin, the low bit identifies the
      // side and an arithmetic shift gives the signed physical level.
      const offset = digits.reduce((n, d) => n * RADIX + BigInt(d - padding), 0n)
      const ordinal = padding === PRIME_DIGIT ? offset + 1n : offset
      const n = ordinal >> 1n
      if (padding === PRIME_DIGIT ? n >= -PRIME_LIMIT && n <= PRIME_LIMIT : n < SHORT_LIMIT) {
        this.side = ordinal & 1n ? 'A' : 'B'
        if (padding === PRIME_DIGIT) {
          this.label = n === 0n ? 'PRIME' : 'PRIME' + (n > 0n ? '+' : '') + locationCode(n, 1)
        } else {
          // PRIME is itself a valid base-36 number. Escape that absolute prefix.
          const code = locationCode(n)
          this.label = code.startsWith('PRIME') ? '0' + code : code
        }
        return
      }
    }
    const tail = ordinalRemainder(bytes, padding)
    this.side = tail % 2 ? 'A' : 'B'
    this.label = '…' + locationCode(Math.floor(tail / 2), FLOOR_TAIL)
  }

  static fromDigits(bytes: Uint8Array) {
    return new Floor(bytes)
  }

  static prime(offset = 0, side: Side = 'A') {
    if (!Number.isSafeInteger(offset) || Math.abs(offset) > PRIME_LIMIT) throw new RangeError('Invalid PRIME offset.')
    return new Floor(new Uint8Array(), PRIME_DIGIT).shift(2 * offset - Number(side === 'B'))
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

  /** An odd count of raw floors leaves exactly one gallery at the very top. */
  opposite() {
    if (this.top && this.side === 'B') return null
    return this.shift(this.side === 'A' ? -1 : 1)
  }

  /** Add a signed distance without walking through every intermediate floor. */
  step(delta: number) {
    if (!Number.isSafeInteger(2 * delta)) throw new RangeError('Invalid floor distance.')
    if (!delta || (delta < 0 ? this.bottom : this.top)) return this
    return this.shift(delta * 2)
  }

  private shift(delta: number): Floor {
    if (!delta) return this
    const size = Math.min(FLOOR_BYTES, Math.max(SHORT_DIGITS + 1, this.digits.length + 1))
    const d = new Uint8Array(size).fill(this.padding)
    d.set(this.digits, size - this.digits.length)
    for (let i = size - 1; delta && i >= 0; i--) {
      const sum = d[i] + delta % BASE
      delta = Math.trunc(delta / BASE) + Math.floor(sum / BASE)
      d[i] = (sum + BASE) % BASE
    }
    if (delta < 0) return Floor.decimal(0,this.side)
    if (delta > 0) {
      d.fill(BASE - 1)
      if(this.side === 'A') d[size-1]--
    }
    return new Floor(d, this.padding)
  }

  /** Zero-based from the least significant digit. */
  digit(place: number) {
    const index = this.digits.length - 1 - place
    return index < 0 ? this.padding : this.digits[index]
  }

  widthWith(other: Floor) {
    return this.padding === other.padding ? Math.max(this.digits.length, other.digits.length) : FLOOR_BYTES
  }

  compare(other: Floor) {
    if (this === other) return 0
    for (let i = this.widthWith(other) - 1; i >= 0; i--) {
      const diff = this.digit(i) - other.digit(i)
      if (diff) return Math.sign(diff)
    }
    return 0
  }

  compareLevel(other: Floor) {
    return this.side === other.side ? this.compare(other) :
      this.side === 'A' ? this.opposite()!.compare(other) : this.compare(other.opposite()!)
  }

  equals(other: Floor) {
    return this.compare(other) === 0
  }

  raw() {
    const bytes = new Uint8Array(FLOOR_BYTES).fill(this.padding)
    bytes.set(this.digits, FLOOR_BYTES - this.digits.length)
    return bytes
  }
}

export type Index = { aisle: number, shelf: number, slot: number }
export type Address = Index & { floor: Floor }

export function addressFrom(bytes: Uint8Array): Address {
  const [floor, aisle, shelf, slot] = split(bytes)
  return { floor: Floor.fromDigits(floor), aisle, shelf, slot }
}

export function position(a: Address) { return join(a.floor.raw(), a.aisle, a.shelf, a.slot) }

export function same(a: Address, b: Address) {
  return a.slot === b.slot && a.shelf === b.shelf && a.aisle === b.aisle && a.floor.equals(b.floor)
}

export function addressLabel(a: Address) {
  return `Floor ${a.floor.label} · Side ${a.floor.side} · Aisle ${locationCode(a.aisle)} · Shelf ${locationCode(a.shelf)} · Slot ${locationCode(a.slot)}`
}

/** One worker per game. Cache the most recently used books so page turns and reopens are instant. */
export class Library {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  private id = 0
  private jobs = new Map<number, { resolve: (data: Uint8Array) => void, reject: (error: Error) => void }>()
  private cache: { address: Address, book: Uint8Array }[] = []

  constructor() {
    this.worker.onmessage = ({ data }) => {
      const job = this.jobs.get(data.id)
      this.jobs.delete(data.id)
      if (data.error) job?.reject(new Error(data.error))
      else job?.resolve(data.result)
    }
    this.worker.onerror = () => {
      for (const job of this.jobs.values()) job.reject(new Error('The library worker stopped. Please reload.'))
      this.jobs.clear()
    }
  }

  private send(action: 'generate' | 'locate', bytes: Uint8Array) {
    return new Promise<Uint8Array>((resolve, reject) => {
      const id = ++this.id
      this.jobs.set(id, { resolve, reject })
      this.worker.postMessage({ id, action, bytes }, [bytes.buffer])
    })
  }

  get recent() {return this.cache as readonly {address:Address,book:Uint8Array}[]}

  async read(address: Address) {
    const saved = this.cache.find(entry => same(entry.address, address))
    if (saved) return saved.book
    const book = await this.send('generate', position(address))
    this.cache.unshift({ address, book })
    this.cache.length = Math.min(4, this.cache.length)
    return book
  }

  async locate(book: Uint8Array) {
    return addressFrom(await this.send('locate', book.slice()))
  }
}
