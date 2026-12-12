/** The fixed-width, versioned HELL/1 byte format. No text normalization. */
export const PAGES = 410
export const LINES = 40
export const COLUMNS = 80
export const PAGE_BYTES = LINES * COLUMNS
export const N = PAGES * PAGE_BYTES
// Original HELL/1 wire split for join/split. The physical aisle and
// gallery now share this prefix. See address.ts for both directions.
export const FLOOR_BYTES = N - 3
export const BASE = 95
export const HEADER = new Uint8Array([0x48, 0x45, 0x4c, 0x4c, 0x2f, 0x31, 0])

export function validate(bytes: Uint8Array, size: number, min: number, label: string) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== size) {
    throw new RangeError(`Invalid ${label}. Expected ${size.toLocaleString('en-US')} bytes.`)
  }
  for (let i = 0; i < size; i++) {
    if (bytes[i] < min || bytes[i] >= min + BASE) {
      throw new RangeError(`Invalid ${label} byte at offset ${i}. Expected ${min}–${min + BASE - 1}.`)
    }
  }
}

export function index(value: number) {
  if (!Number.isInteger(value) || value < 0 || value >= BASE) throw new RangeError('Expected an index from 0 to 94.')
  return value
}

export function split(position: Uint8Array): [Uint8Array, number, number, number] {
  validate(position, N, 0, 'position')
  return [position.slice(0, FLOOR_BYTES), position[N - 3], position[N - 2], position[N - 1]]
}

export function join(floor: Uint8Array, aisle: number, shelf: number, slot: number) {
  const digits = [index(aisle), index(shelf), index(slot)]
  validate(floor, FLOOR_BYTES, 0, 'floor')
  const position = new Uint8Array(N)
  position.set(floor)
  position.set(digits, FLOOR_BYTES)
  return position
}

export function encodePosition(position: Uint8Array) {
  validate(position, N, 0, 'position')
  const file = new Uint8Array(HEADER.length + N)
  file.set(HEADER)
  file.set(position, HEADER.length)
  return file
}

export function decodePosition(file: Uint8Array) {
  if (!(file instanceof Uint8Array) || file.length !== N + HEADER.length ||
    HEADER.some((v, i) => file[i] !== v)) {
    throw new RangeError('Expected a HELL/1 position file with its original header and length.')
  }
  const bytes = file.slice(HEADER.length)
  validate(bytes, N, 0, 'position')
  return bytes
}

/** Explicitly opt in to a single completion of a prefix. */
export function paddedBook(text: string) {
  if (text.length > N || /[^ -~]/.test(text)) {
    throw new RangeError('Use up to 1,312,000 printable ASCII characters, with no line breaks.')
  }
  const book = new Uint8Array(N).fill(32)
  book.set(new TextEncoder().encode(text))
  return book
}

const decoder = new TextDecoder()
/** Render an already validated volume. The extra 39 newlines belong only to the layout. */
export function pageText(book: Uint8Array, page: number) {
  if (!Number.isInteger(page) || page < 0 || page >= PAGES || book.length !== N) {
    throw new RangeError('Invalid page or book size.')
  }
  const offset = page * PAGE_BYTES
  const text = decoder.decode(book.subarray(offset, offset + PAGE_BYTES))
  const lines = []
  for (let i = 0; i < PAGE_BYTES; i += COLUMNS) lines.push(text.slice(i, i + COLUMNS))
  return lines.join('\n')
}

/** Project a canonical substring onto one page of the reader. Generated
 * line breaks count for DOM offsets only, never for the stored query. */
export function visibleMatch(offset:number,length:number,page:number) {
  const from=Math.max(0,offset-page*PAGE_BYTES)
  const end=Math.min(PAGE_BYTES,offset+length-page*PAGE_BYTES)
  if(from>=end)return null
  return {start:from+Math.floor(from/COLUMNS),end:end+Math.floor((end-1)/COLUMNS)}
}
