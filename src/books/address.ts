import { BASE, FLOOR_BYTES, join, split } from './format.ts'

export const two = (n: number) => String(n).padStart(2, '0')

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
    // 95 is odd, hence parity is just the parity of the digit sum.
    let sum = (FLOOR_BYTES - digits.length) * padding
    for (const d of digits) sum += d
    this.side = sum % 2 ? 'A' : 'B'
    const last = BASE - 1
    this.top = digits.length === FLOOR_BYTES && digits.at(-1)! >= last - 1 &&
      digits.subarray(0,-1).every(v => v === last)
    if (digits.length <= SHORT_DIGITS + 1) {
      // Only the short suffix needs integer conversion. PRIME is odd, so
      // the offset of a B address is one less than twice its level offset.
      const offset = digits.reduce((n, d) => n * RADIX + BigInt(d - padding), 0n)
      const n = padding === PRIME_DIGIT ? (offset + BigInt(this.side === 'B')) / 2n : offset / 2n
      if (padding === PRIME_DIGIT ? n >= -PRIME_LIMIT && n <= PRIME_LIMIT : n < SHORT_LIMIT) {
        this.label = padding === PRIME_DIGIT
          ? n === 0n ? 'PRIME' : 'PRIME' + (n > 0n ? '+' : '') + n
          : String(n).padStart(2, '0')
        return
      }
    }
    const tail = digits.slice(-3)
    // Long division by two only needs the preceding digits' parity.
    let carry = (sum - tail[0] - tail[1] - tail[2]) % 2
    for (let i = 0; i < 3; i++) {
      const v = carry * BASE + tail[i]
      tail[i] = Math.floor(v / 2)
      carry = v % 2
    }
    this.label = '…' + Array.from(tail, two).join('·')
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
    const match = /^PRIME([+-]\d{1,16})?$/i.exec(s)
    if (match) return Floor.prime(Number(match[1] ?? 0),side)
    return Floor.decimal(s,side)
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
  return `Floor ${a.floor.label} · Side ${a.floor.side} · Aisle ${two(a.aisle)} · Shelf ${two(a.shelf)} · Slot ${two(a.slot)}`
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
