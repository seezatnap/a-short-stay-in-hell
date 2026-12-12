import { BASE, FLOOR_BYTES, join, split } from './format.ts'

export const two = (n: number) => String(n).padStart(2, '0')

// In base 95 the midpoint (95^FLOOR_BYTES - 1) / 2 is all 47s.
const PRIME_DIGIT = (BASE - 1) / 2
const SHORT_DIGITS = 8 // Even 95^8 - 1 fits exactly in a JS integer.

/** Keep the common leading zeros or 47s implicit. A step near PRIME and a
 * message to a scan worker both need only the few digits that changed. */
export class Floor {
  readonly padding: number
  readonly digits: Uint8Array
  readonly label: string
  readonly top: boolean

  private constructor(bytes: Uint8Array, padding = 0) {
    // Full addresses, including those recovered from a book, set their own prefix.
    if (bytes.length === FLOOR_BYTES) padding = bytes[0] === PRIME_DIGIT ? PRIME_DIGIT : 0
    this.padding = padding
    let start = 0
    while (start < bytes.length && bytes[start] === padding) start++
    const digits = this.digits = bytes.slice(start)
    this.top = digits.length === FLOOR_BYTES && digits.every(v => v === BASE - 1)
    if (digits.length <= SHORT_DIGITS) {
      const n = digits.reduce((value, digit) => value * BASE + digit - padding, 0)
      this.label = padding === PRIME_DIGIT
        ? n === 0 ? 'PRIME' : 'PRIME' + (n > 0 ? '+' : '') + n
        : String(n).padStart(2, '0')
    } else {
      this.label = '…' + Array.from(digits.slice(-3), two).join('·')
    }
  }

  static fromDigits(bytes: Uint8Array) {
    return new Floor(bytes)
  }

  static prime(offset = 0) {
    const centre = (BASE ** SHORT_DIGITS - 1) / 2
    if (!Number.isSafeInteger(offset) || Math.abs(offset) > centre) throw new RangeError('Invalid PRIME offset.')
    let n = centre + offset
    const tail = new Uint8Array(SHORT_DIGITS)
    for (let i = tail.length - 1; i >= 0; i--) {
      tail[i] = n % BASE
      n = Math.floor(n / BASE)
    }
    return new Floor(tail, PRIME_DIGIT)
  }

  static parse(value: string) {
    const s = value.trim().replace('−', '-')
    const match = /^PRIME([+-]\d{1,16})?$/i.exec(s)
    if (match) return Floor.prime(Number(match[1] ?? 0))
    return Floor.decimal(s)
  }

  static decimal(s: string | number) {
    if (!/^\d{1,16}$/.test(String(s)) || Number(s) >= BASE ** SHORT_DIGITS) {
      throw new RangeError('Enter PRIME, a floor such as PRIME-1, or a floor number. For longer addresses, load a .hell file.')
    }
    const d = []
    let n = Number(s)
    while (n > 0) {
      d.push(n % BASE)
      n = Math.floor(n / BASE)
    }
    return new Floor(new Uint8Array(d.reverse()))
  }

  get bottom() { return this.padding === 0 && this.digits.length === 0 }
  get long() { return this.digits.length > SHORT_DIGITS }

  step(dir: 1 | -1) {
    if (dir === -1 ? this.bottom : this.top) return this
    const d = this.digits.slice()
    let i = d.length - 1
    for (; i >= 0; i--) {
      const sum = d[i] + dir
      if (sum >= 0 && sum < BASE) {
        d[i] = sum
        return new Floor(d, this.padding)
      }
      d[i] = dir === 1 ? 0 : BASE - 1
    }
    const carry = new Uint8Array(d.length + 1)
    carry[0] = this.padding + dir
    carry.set(d, 1) // A borrow from PRIME's prefix leaves trailing 94s.
    return new Floor(carry, this.padding)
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
  return `Floor ${a.floor.label} · Aisle ${two(a.aisle)} · Shelf ${two(a.shelf)} · Slot ${two(a.slot)}`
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
