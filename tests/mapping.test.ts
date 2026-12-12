import { test } from 'node:test'
import { SHARED, VERTICAL } from '../src/books/coordinates.ts'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { permute, generate, locate } from '../src/books/mapping.ts'
import { N, PAGES, FLOOR_BYTES, split, join, encodePosition, decodePosition, paddedBook, pageText } from '../src/books/format.ts'
import { Aisle, Floor, addressFrom, addressLabel, locationCode, parseIndex, position, same } from '../src/books/address.ts'

const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
const at = (n: number) => {
  const a = new Uint8Array(N)
  for (let i = N - 1; n > 0; i--, n = Math.floor(n / 95)) a[i] = n % 95
  return a
}

test('four-digit diagnostic vectors', () => {
  assert.deepEqual(permute(Uint8Array.of(0, 0, 0, 0)), Uint8Array.of(0x56,0x28,0x30,0x52))
  assert.deepEqual(permute(Uint8Array.of(0, 1, 2, 94)), Uint8Array.of(0x33,0x36,0x14,0x28))
})

test('every two-digit input is unique and reversible', () => {
  const seen = new Set()
  for (let i = 0; i < 9025; i++) {
    const input = Uint8Array.of(Math.floor(i / 95), i % 95)
    const out = permute(input)
    seen.add(out[0] * 95 + out[1])
    assert.deepEqual(permute(out, true), input)
  }
  assert.equal(seen.size, 9025)
})

test('full-length known answers and their inverses', () => {
  for (const [p, hash] of [
    [at(0), 'bb82fe42534a72d8eadd8661959ff6aa8e66290f410a3d01e05c0e185e461c3f'],
    [at(1), 'b0689549184eea1d531f343d9bfc3b64e1b91326cc95041e549741b893d751dd'],
    [at(0).fill(94), 'eabb4339865f9f38cd5dba97dbe68f1b07eacd4ab44505aac8777c2350d036b9']
  ] as const) {
    const data = generate(p)
    assert.equal(sha(data), hash)
    assert.deepEqual(locate(data), p)
  }
  const blank = paddedBook('')
  const p = locate(blank)
  assert.equal(sha(p), '22650138a07ab41cf2f53ef8967381232d2d869fc25737148e3e810a3f4db534')
  assert.deepEqual(split(p).slice(1), [54,35,24])
  assert.deepEqual(generate(p), blank)
  assert.deepEqual(position(addressFrom(p)), p)
  const last = blank.slice()
  last[N-1] = 126
  const alt = locate(last)
  assert.notEqual(sha(p), sha(alt))
  assert.deepEqual(generate(alt), last)
})

test('every line and character survives page layout', () => {
  const data = generate(at(123))
  data[0] = 32
  data[N-1] = 126
  const pages = Array.from({length:PAGES}, (_,i) => pageText(data, i))
  for (const page of pages) {
    const lines = page.split('\n')
    assert.equal(lines.length, 40)
    assert(lines.every(l => l.length === 80))
  }
  assert.deepEqual(new TextEncoder().encode(pages.join('').replaceAll('\n', '')), data)
  assert.equal(pageText(paddedBook(''), PAGES-1).at(-1), ' ')
  assert.throws(() => pageText(data, 410))
})

test('coordinate carries and file round trips', () => {
  for (const [n, tail] of [[94,[0,0,0,94]], [95,[0,0,1,0]], [9024,[0,0,94,94]], [9025,[0,1,0,0]], [857374,[0,94,94,94]], [857375,[1,0,0,0]]] as const) {
    const p = at(n)
    const [floor, ...location] = split(p)
    assert.deepEqual([floor.at(-1), ...location], tail)
    assert.deepEqual(join(floor, ...location), p)
    assert.deepEqual(decodePosition(encodePosition(p)), p)
    assert.deepEqual(position(addressFrom(p)), p)
    assert(same(addressFrom(p),addressFrom(p)))
  }
  for (const n of [0,1,94,95,9024,9025,857374,857375,999999999999998]) {
    const floor = Floor.decimal(n)
    assert(floor.step(1).equals(Floor.decimal(n+1)))
    assert(floor.step(1).step(-1).equals(floor))
  }
  assert(Floor.decimal(0).step(-1).bottom)
  const top = addressFrom(new Uint8Array(N).fill(94)).floor
  assert(top.step(1).top)
  assert(top.step(-1).step(1).equals(top))
})

test('base-36 physical addresses match both galleries and round-trip without changing the book', () => {
  const labels = Array.from({length:95}, (_,i) => locationCode(i))
  assert.equal(new Set(labels).size, 95)
  assert.deepEqual([0,9,10,35,36,47,72,94].map(i=>labels[i]), ['00','09','0A','0Z','10','1B','20','2M'])
  labels.forEach((s,i) => assert.equal(parseIndex(s.toLowerCase()), i))
  for (const value of ['2N','ZZ','-1','+1','0!','?A','001','', '1.5']) assert.throws(() => parseIndex(value))
  for (const side of ['A','B'] as const) {
    const floor = Floor.parse(' prime−9im7r ', side)
    assert(floor.equals(Floor.prime(-15985143,side)))
    const place = {floor,aisle:Aisle.at(10),shelf:35,slot:94}
    assert.equal(addressLabel(place), 'Floor PRIME-9IM7R · Side '+side+' · Aisle 0A · Shelf 0Z · Slot 2M')
    assert(same(place,addressFrom(decodePosition(encodePosition(position(place))))))
    assert.equal(Floor.prime(35,side).step(1).label,'PRIME+10')
    assert.equal(Floor.parse('prime-10',side).step(1).label,'PRIME-Z')
    assert(Floor.parse('10',side).equals(Floor.decimal(36,side)))
    for(const n of [parseInt('PRIME',36),parseInt('PRIME1',36),95**8-1]) {
      const f=Floor.decimal(n,side)
      assert(!f.label.startsWith('PRIME'))
      assert(Floor.parse(f.label,side).equals(f))
    }
  }
})

test('a distant level shows its true final six base-36 digits on both sides', () => {
  const raw = Uint8Array.from([94,77,34,11,35,73,0,0,19,30,23,16,52,81,37,60])
  const level = raw.reduce((n,d)=>n*95n+BigInt(d),0n)/2n
  const floor = Floor.fromDigits(raw)
  assert(floor.long)
  for (const delta of [-1,0,1]) {
    const moved = floor.step(delta)
    const label = '…'+(level+BigInt(delta)).toString(36).slice(-6).toUpperCase()
    assert.equal(moved.label,label)
    assert.equal(moved.opposite()!.label,label)
    assert.throws(()=>Floor.parse(label))
  }
  // A full HELL/1 floor with implicit leading 47s, crossing ZZZZZZ → 000000.
  const bytes = new Uint8Array(SHARED+VERTICAL.low).fill(47)
  bytes.fill(2,0,SHARED)
  bytes[6] = 1
  const modulus = 2n * 36n ** 6n
  const prefix = bytes.subarray(0,-5).reduce((n,d,i)=>(n*(i<SHARED?5n:95n)+BigInt(d))%modulus,0n)
  let low = (modulus-1n - prefix * 95n**5n % modulus)
  for (let i=bytes.length-1;i>=bytes.length-5;i--) {
    bytes[i]=Number(low%95n)
    low/=95n
  }
  const edge=Floor.fromDigits(bytes)
  assert.equal(edge.side,'A')
  assert.equal(edge.label,'…ZZZZZZ')
  assert.equal(edge.step(1).label,'…000000')
  assert.equal(edge.opposite()!.step(1).label,'…000000')
})

test('paired PRIME offsets preserve the original file format, including carries and borrows', () => {
  assert.equal(Floor.parse('prime').label, 'PRIME')
  assert.equal(Floor.parse('prime+1').label, 'PRIME+1')
  assert.equal(Floor.parse('PRIME−1').label, 'PRIME-1')
  assert.equal(Floor.parse('47').label, '47')
  assert(!Floor.prime().equals(Floor.decimal(47)))
  for (const value of ['PRIME1', 'PRIME+', 'PRIME--2', 'PRIME+0.1', 'PRIME-3317102156445313', '-9', '95.2']) {
    assert.throws(() => Floor.parse(value))
  }
  for (const side of ['A','B'] as const) for (const delta of [0,1,-1,47,-47,48,-48,4512,-4513,3317102156445312,-3317102156445312]) {
    const floor = Floor.prime(delta,side)
    assert(Floor.parse(floor.label,side).equals(floor))
    assert.equal(floor.side,side)
    const a = {floor, aisle:Aisle.at(-1), shelf:0, slot:17}
    const bytes = position(a)
    assert(bytes.subarray(0,FLOOR_BYTES-9).every(v=>v===47))
    const low = bytes.subarray(FLOOR_BYTES-9,FLOOR_BYTES).reduce((n,d)=>n*95n+BigInt(d),0n)
    assert.equal(low,(95n**9n-1n)/2n+2n*BigInt(delta)-BigInt(side==='B'))
    const imported = addressFrom(decodePosition(encodePosition(bytes)))
    assert(same(a,imported))
    assert.equal(imported.floor.label,floor.label)
    assert.deepEqual(position(imported),bytes)
    assert(floor.step(1).step(-1).equals(floor))
    assert(floor.step(-1).step(1).equals(floor))
  }
})

test('A and B partition old HELL/1 floor ordinals, including the one unpaired top gallery', () => {
  for(const ordinal of [0,1,2,3,93,94,95,96,9024,9025,857374,857375,12000001]) {
    const bytes = at(ordinal*95**3+75)
    const a=addressFrom(bytes)
    assert.equal(a.floor.side,ordinal%2?'A':'B')
    assert.equal(parseInt(a.floor.label,36),Math.floor(ordinal/2))
    assert(a.floor.equals(Floor.decimal(Math.floor(ordinal/2),a.floor.side)))
    assert.deepEqual(position(a),bytes)
    const other=a.floor.opposite()!
    assert(!same(a,{...a,floor:other}))
    assert.equal(other.label,a.floor.label)
    assert(other.opposite()!.equals(a.floor))
    assert.equal(other.compareLevel(a.floor),0)
    assert.deepEqual(position({...a,floor:other}),at((ordinal+(ordinal%2?-1:1))*95**3+75))
  }
  const top=addressFrom(new Uint8Array(N).fill(94)).floor
  assert.equal(top.side,'B')
  assert.equal(top.opposite(),null)
  const lastA=top.step(-1).opposite()!
  assert.equal(lastA.side,'A')
  assert(lastA.top)
  assert(lastA.step(1).equals(lastA))
  assert(lastA.opposite()!.step(1).equals(top))
  for (const side of ['A','B'] as const) {
    const bottom=Floor.decimal(0,side)
    assert(bottom.bottom)
    assert(bottom.step(3274551).step(-4000000).equals(bottom))
    assert(Floor.prime(0,side).step(-1237500).equals(Floor.prime(-1237500,side)))
  }
})

test('malformed lengths, alphabets, headers, and indices are rejected', () => {
  for (const n of [N-1,N+1]) {
    assert.throws(() => generate(new Uint8Array(n)))
    assert.throws(() => locate(new Uint8Array(n).fill(32)))
  }
  for (const value of [10, 127]) {
    const data = paddedBook('a  ')
    data[N-1] = value
    assert.throws(() => locate(data))
  }
  const pos = at(0)
  const file = encodePosition(pos)
  assert.throws(() => decodePosition(file.slice(1)))
  assert.throws(() => decodePosition(new Uint8Array(file.length+1)))
  file[5]++
  assert.throws(() => decodePosition(file))
  file[5]--
  file[file.length-1] = 95
  assert.throws(() => decodePosition(file))
  pos[92] = 95
  assert.throws(() => split(pos))
  assert.throws(() => generate(pos))
  assert.throws(() => paddedBook('a\nb'))
  assert.throws(() => paddedBook('é'))
  assert.throws(() => join(pos,0,0,0))
  for (const value of [-1,95,1.5,NaN]) {
    const floor = new Uint8Array(FLOOR_BYTES)
    assert.throws(() => join(floor, value, 0, 0))
    assert.throws(() => join(floor, 0, value, 0))
    assert.throws(() => join(floor, 0, 0, value))
  }
})
