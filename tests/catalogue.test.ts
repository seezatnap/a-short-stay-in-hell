import { place, faceBook } from './position.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Aisle, Floor, addressFrom, type Address } from '../src/books/address.ts'
import { N } from '../src/books/format.ts'
import { SHARED, VERTICAL, logSize } from '../src/books/coordinates.ts'
import { LEVEL, SPAN, spineLocation } from '../src/game/layout.ts'
import { LIGHT_YEAR, distanceTo, floorDifference } from '../src/game/distance.ts'
import { nearestBooks } from '../src/game/nearby.ts'
import { Session } from '../src/game/session.ts'

test('light-year exponents on ordinary, adjacent enormous and extreme floors',()=>{
  const p=new Session().player
  p.floor=Floor.decimal(1)
  const a={floor:Floor.decimal(41),aisle:Aisle.at(12),shelf:61,slot:0}
  const loc=spineLocation(a,p.anchor)
  const expected=Math.hypot(p.x,loc.z-p.z,40*LEVEL+loc.y-p.eye)
  assert.equal(distanceTo(p,a).metres,expected)
  assert.equal(distanceTo(p,a).exponent,Math.log10(expected/LIGHT_YEAR))
  const huge=new Uint8Array(N)
  huge[0]=19
  const high=addressFrom(huge).floor
  const low=high.step(-1)
  assert.equal(floorDifference(high,low).levels,1)
  assert.equal(floorDifference(low,high).levels,-1)
  const top=addressFrom(new Uint8Array(N).fill(94)).floor
  p.floor=Floor.decimal(0)
  const result=distanceTo(p,{...a,floor:top})
  assert.equal(result.sign,1)
  assert(Math.abs(result.exponent-(logSize(VERTICAL)+Math.log10(LEVEL/2/LIGHT_YEAR)))<1e-8)
})

test('PRIME remains the middle HELL/1 address and nearby physical distances retain their signs',()=>{
  const p=new Session().player
  assert.equal(p.floor.label,'PRIME')
  assert(p.floor.raw().every((d,i)=>d===(i<SHARED?2:47)))
  assert(!p.floor.top && !p.floor.bottom)
  assert.equal(p.floor.digits.length,0)
  const bottom=Floor.decimal(0)
  const top=addressFrom(new Uint8Array(N).fill(94)).floor
  const below=floorDifference(bottom,p.floor)
  const above=floorDifference(top,p.floor)
  assert.equal(below.sign,-1)
  assert.equal(above.sign,1)
  assert.equal(below.log10,above.log10)
  assert(Math.abs(above.log10-(logSize(VERTICAL)-Math.log10(4)))<1e-8)
  for(const n of [-4513,-48,-47,-1,0,1,47,48,4513]) {
    const target=Floor.prime(n)
    assert.equal(target.compare(p.floor),Math.sign(n))
    assert(Math.abs(floorDifference(target,p.floor).levels-n)<1e-9)
    assert(Math.abs(floorDifference(p.floor,target).levels+n)<1e-9)
    assert(target.step(-1).equals(Floor.prime(n-1)))
    assert(target.step(1).equals(Floor.prime(n+1)))
  }
})

test('outward scan includes all nearer spines even across levels, station gaps and the old loop boundaries',()=>{
  const p=new Session().player
  for(const [x,z,floor,y] of [[1.36,24.26,1,0],[.35,0,0,0],[-9.99,-6.03,1,-3.8],[3,6080.5,5,0],[.76,-25.89,12,3.83]]) {
    place(p,x,z,Floor.decimal(floor))
    p.y=y
    const radius=10.9
    const brute:string[]=[], actual:string[]=[]
    const key=(a:Address)=>[a.floor.label,a.aisle.label,a.shelf,a.slot].join('/')
    for(let n=Math.max(0,floor-5);n<=floor+5;n++) {
      const f=Floor.decimal(n)
      for(let i=Math.floor(z/64)-2;i<=Math.floor(z/64)+2;i++)for(let shelf=0;shelf<95;shelf++){
        const mid={floor:f,aisle:Aisle.at(i),shelf,slot:47}
        if(Math.abs(spineLocation(mid).z-p.z)>radius+2)continue
        for(let slot=0;slot<95;slot++) {
          const a={...mid,slot}
          if(distanceTo(p,a).metres<=radius)brute.push(key(a))
        }
      }
    }
    let last=0
    for (const entry of nearestBooks(p)) {
      if(entry.metres>radius)break
      assert(entry.metres>=last)
      assert(Math.abs(entry.metres-distanceTo(p,entry.address).metres)<1e-9)
      actual.push(key(entry.address))
      last=entry.metres
    }
    assert.deepEqual(actual.sort(),brute.sort())
  }
})

test('opposing spines face back along z and nearest results are merged across both galleries',()=>{
  const p=new Session().player
  for(const s of ['A','B'] as const) {
    p.floor=Floor.prime(0,s)
    const a={floor:p.floor.opposite()!,aisle:Aisle.at(94),shelf:69,slot:3}
    const loc=spineLocation(a)
    const d=distanceTo(p,a)
    assert.equal(d.sign,0)
    assert.equal(d.metres,Math.hypot(SPAN-p.x,loc.z+p.z,loc.y-p.eye))
    assert.equal(floorDifference(a.floor.step(-2),p.floor).levels,-2)
    // Test the geometric search at mid-span where both galleries can
    // appear early in the same result set, without scanning millions.
    const eye={x:SPAN/2,z:23.8,eye:p.eye,floor:p.floor}
    const seen=new Set()
    const sides=new Set()
    let last=0
    for (const {address,metres} of nearestBooks(eye)) {
      assert(metres>=last)
      assert(Math.abs(metres-distanceTo(eye,address).metres)<1e-9)
      last=metres
      sides.add(address.floor.side)
      const id=[address.floor.label,address.floor.side,address.aisle.label,address.shelf,address.slot].join('/')
      assert(!seen.has(id))
      seen.add(id)
      if(seen.size===3000)break
    }
    assert.equal(sides.size,2)
  }
})

test('the unpaired uppermost gallery can locate books on the highest opposite balcony',()=>{
  const floor=addressFrom(new Uint8Array(N).fill(94)).floor
  const p={floor,eye:1.62,x:SPAN-.2,z:25}
  const first=nearestBooks(p).next().value!
  assert.equal(first.address.floor.side,'A')
  assert(first.address.floor.top)
  assert.equal(floorDifference(first.address.floor,floor).levels,-1)
  assert(Math.abs(first.metres-distanceTo(p,first.address).metres)<1e-8)
})

test('catalogue guidance preserves player position and tracks exactly one spine',()=>{
  const s=new Session(),p=s.player
  const pos=[p.x,p.eye,p.z,p.floor,p.yaw,p.pitch]
  const a={floor:p.floor,aisle:Aisle.at(0),shelf:14,slot:26}
  s.guideTo({address:a})
  assert.deepEqual([p.x,p.eye,p.z,p.floor,p.yaw,p.pitch],pos)
  assert.equal(s.waypoint()?.z,spineLocation(a,p.anchor).z)
  faceBook(p,{...a,slot:27})
  const hit=s.hit()
  assert(hit?.kind==='book'&&hit.address.slot===27)
  faceBook(p,a)
  assert.equal(s.action(s.hit()),'Read located book')
  s.take(a)
  assert.equal(s.waypoint(),null)
  s.returnBook()
  s.guideTo({...s.guide!,address:{...a,floor:Floor.decimal(0)}})
  place(p,1,-5,p.floor)
  assert.equal(s.waypoint()?.description,'Stairs down')
  s.guideTo(null)
  assert.equal(s.waypoint(),null)
})

import { PAGE_BYTES, pageText, visibleMatch } from '../src/books/format.ts'
import { validateQuery } from '../src/game/search.ts'

test('literal case, whitespace and matches spanning rendered lines and pages',()=>{
  assert.doesNotThrow(()=>validateQuery('  HELL  '))
  for(const q of ['', 'tab\t', '\nx', 'à', 'a'.repeat(N+1)])assert.throws(()=>validateQuery(q))
  const bytes=new Uint8Array(N)
  for(let i=0;i<N;i++)bytes[i]=32+i%95
  for(const [offset,length] of [[0,1],[0,80],[79,3],[80,12],[3197,14],[3200,3200],[N-5,5],[0,N]]){
    let match=''
    for(let page=0;page<N/PAGE_BYTES;page++) {
      const range=visibleMatch(offset,length,page)
      if(range)match+=pageText(bytes,page).slice(range.start,range.end).replaceAll('\n','')
    }
    assert.equal(match,new TextDecoder().decode(bytes.slice(offset,offset+length)))
  }
})

test('waypoints work through doorways and repeated flights both above and below PRIME',()=>{
  for(const floor of [Floor.prime(3),Floor.prime(-3)]) for(const [x,z] of [[1.36,24.26],[-8.65,5],[-6.5,-3.03],[-4.53,-5.9],[-3.9,6]]) {
    const s=new Session(),p=s.player
    place(p,x,z,p.floor)
    const a={floor,aisle:Aisle.at(0),shelf:23,slot:31}
    s.guideTo({address:a})
    for(let i=0;i<2200;i++) {
      const wp=s.waypoint()!
      const dx=wp.x-p.x, dz=wp.z-p.z
      const d=Math.hypot(dx,dz)
      if(wp.description==='Located book' && d<2) {
        p.yaw=Math.atan2(dx,-dz)
        p.pitch=Math.atan2(wp.y-p.eye,d)
        if(s.action(s.hit())==='Read located book')break
      }
      const step=Math.min(.06,d)/d
      assert(p.translate(dx*step,dz*step)>1e-6)
    }
    const hit=s.hit()
    assert(hit?.kind==='book')
    assert.deepEqual(hit.address,a)
  }
})
