import { BASE, N, index, validate } from './format.ts'
import { Aisle, Floor, HORIZONTAL, MID, SHARED, VERTICAL, locationCode, type Coordinate } from './coordinates.ts'

export { Aisle, Floor, CENTRE, CODE_TAIL, locationCode, parseIndex, type Side } from './coordinates.ts'
export const two = (n: number) => String(n).padStart(2, '0')

export type Index = { aisle: Aisle, shelf: number, slot: number }
export type Address = Index & { floor: Floor }

// Preserve the exact HELL/1 wire format and Feistel input.
// [shared prefix][aisle suffix except units][gallery suffix][aisle units][shelf][slot]
// Rotating the units digit puts the old PRIME aisle 00 at the horizontal
// midpoint, retaining its books and those immediately to either side.
const Y_START = SHARED + HORIZONTAL.low - 1
export function addressFrom(bytes: Uint8Array): Address {
  validate(bytes, N, 0, 'position')
  const x = new Uint8Array(SHARED + HORIZONTAL.low)
  const y = new Uint8Array(SHARED + VERTICAL.low)
  for (let i = 0; i < SHARED; i++) {
    x[i] = bytes[i] % HORIZONTAL.high
    y[i] = Math.floor(bytes[i] / HORIZONTAL.high)
  }
  x.set(bytes.subarray(SHARED, Y_START), SHARED)
  x[x.length - 1] = (bytes[N-3] + MID) % BASE
  y.set(bytes.subarray(Y_START, N-3), SHARED)
  return { floor: Floor.fromDigits(y), aisle: Aisle.fromDigits(x), shelf: bytes[N-2], slot: bytes[N-1] }
}

// The scan worker receives only the varying suffixes. Avoid allocating a
// million-byte array per axis for each book in a nearest-match search.
type Packed = Pick<Coordinate, 'digits' | 'padding'>
type PackedAddress = {floor: Packed, aisle: Packed, shelf: number, slot: number}

function suffix(out: Uint8Array, start: number, size: number, c: Packed) {
  const digits = c.digits.subarray(Math.max(0, c.digits.length - size))
  const split = start + size - digits.length
  out.fill(c.padding, start, split)
  out.set(digits, split)
}

export function writePosition(out: Uint8Array, a: PackedAddress) {
  const x = a.aisle, y = a.floor
  const nx = x.digits.length - HORIZONTAL.low
  const ny = y.digits.length - VERTICAL.low
  const px = x.padding ? (HORIZONTAL.high - 1) / 2 : 0
  const py = y.padding ? (VERTICAL.high - 1) / 2 : 0
  const start = SHARED - Math.max(0, nx, ny)
  out.fill(py * HORIZONTAL.high + px, 0, start)
  for (let i = start; i < SHARED; i++) {
    const xd = x.digits[i - SHARED + nx] ?? px
    const yd = y.digits[i - SHARED + ny] ?? py
    out[i] = yd * HORIZONTAL.high + xd
  }
  // Stage the aisle's units in the first byte of the gallery suffix.
  // Save it before the gallery overwrites that byte.
  suffix(out, SHARED, HORIZONTAL.low, x)
  const units = out[Y_START]
  suffix(out, Y_START, VERTICAL.low, y)
  out[N-3] = (units + BASE - MID) % BASE
  out[N-2] = index(a.shelf)
  out[N-1] = index(a.slot)
  return out
}

export function position(a: Address) { return writePosition(new Uint8Array(N), a) }

export function same(a: Address, b: Address) {
  return a.slot === b.slot && a.shelf === b.shelf && a.aisle.equals(b.aisle) && a.floor.equals(b.floor)
}

export function addressLabel(a: Address) {
  return `Floor ${a.floor.label} · Side ${a.floor.side} · Aisle ${a.aisle.label} · Shelf ${locationCode(a.shelf)} · Slot ${locationCode(a.slot)}`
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
