import { BASE, FLOOR_BYTES, join, split } from './format.ts'

export const two = (n: number) => String(n).padStart(2, '0')

/**
 * Common floors fit in a few digits. Keep only significant base-95 digits
 * between operations, including for the much longer results of inverse lookup.
 */
export class Floor {
  readonly digits: Uint8Array
  readonly label: string
  readonly top: boolean

  private constructor(digits: Uint8Array) {
    this.digits = digits
    this.top = digits.length === FLOOR_BYTES && digits.every(v => v === BASE - 1)
    if (digits.length <= 8) {
      this.label = digits.reduce((n, v) => n * 95n + BigInt(v), 0n).toString().padStart(2, '0')
    } else {
      this.label = '…' + Array.from(digits.slice(-3), two).join('·')
    }
  }

  static fromDigits(bytes: Uint8Array) {
    const start = bytes.findIndex(v => v !== 0)
    return new Floor(start < 0 ? new Uint8Array() : bytes.slice(start))
  }

  static decimal(s: string | number) {
    if (!/^\d{1,15}$/.test(String(s))) throw new RangeError('Enter a floor of up to 15 digits, or load a position file.')
    const d = []
    let n = Number(s)
    while (n > 0) {
      d.push(n % BASE)
      n = Math.floor(n / BASE)
    }
    return new Floor(new Uint8Array(d.reverse()))
  }

  get bottom() { return this.digits.length === 0 }
  get long() { return this.digits.length > 8 }

  step(dir: 1 | -1) {
    if (dir === -1 ? this.bottom : this.top) return this
    const d = this.digits.slice()
    let i = d.length - 1
    for (; i >= 0; i--) {
      const sum = d[i] + dir
      if (sum >= 0 && sum < BASE) {
        d[i] = sum
        return new Floor(d[0] === 0 ? d.slice(1) : d)
      }
      d[i] = dir === 1 ? 0 : BASE - 1
    }
    const carry = new Uint8Array(d.length + 1)
    carry[0] = 1
    return new Floor(carry)
  }

  compare(other: Floor) {
    if (this === other) return 0
    const a = this.digits, b = other.digits
    if (a.length !== b.length) return Math.sign(a.length - b.length)
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return Math.sign(a[i] - b[i])
    return 0
  }

  equals(other: Floor) {
    if (this === other) return true
    const a = this.digits, b = other.digits
    if (a.length !== b.length || this.label !== other.label) return false
    for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return false
    return true
  }

  raw() {
    const bytes = new Uint8Array(FLOOR_BYTES)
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
