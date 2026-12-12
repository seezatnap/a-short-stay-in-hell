import test from 'node:test'
import assert from 'node:assert/strict'
import { Aisle, CENTRE, Floor, addressFrom, position, same, writePosition } from '../src/books/address.ts'
import { HORIZONTAL, SHARED, VERTICAL, difference, logSize } from '../src/books/coordinates.ts'
import { BASE, N, decodePosition, encodePosition } from '../src/books/format.ts'
import { distanceTo, EXTENT, floorDifference } from '../src/game/distance.ts'
import { AISLE_PITCH, LEVEL, PITCH, RADIUS, RUN, HALF_STATION, SPAN, spineAt, spineLocation } from '../src/game/layout.ts'
import { nearestBooks } from '../src/game/nearby.ts'
import { Session } from '../src/game/session.ts'

const near=(actual:number,expected:number,tolerance=1e-8)=>
  assert(Math.abs(actual-expected)<tolerance,actual+' should equal '+expected)
const address=(aisle:number,floor=Floor.prime())=>({floor,aisle:Aisle.at(aisle),shelf:29,slot:6})

test('both physical dimensions span about 5.97 × 10^1,297,369 light-years with the exact original capacity',()=>{
  assert.equal(HORIZONTAL.high*VERTICAL.high,BASE)
  assert.equal(HORIZONTAL.low+VERTICAL.low+SHARED+2,N)
  assert.equal(AISLE_PITCH*5,5*RUN+2*HALF_STATION)
  near(logSize(HORIZONTAL)+logSize(VERTICAL)+2*Math.log10(BASE),N*Math.log10(BASE))
  near(EXTENT.width,1297369.7762369656)
  near(EXTENT.height,1297369.7760866547)
  assert(Math.abs(10**(EXTENT.width-EXTENT.height)-1)<.00035)
  const raw=position(address(0))
  assert(raw.subarray(0,N-3).every(d=>d===47))
  assert.deepEqual([...raw.slice(-3)],[0,29,6])
  assert.deepEqual([...position(address(-1)).slice(-3)],[94,29,6])
})

test('all shared digit pairs, raw endpoints and dense HELL/1 files round-trip across both axes',()=>{
  const bytes=Uint8Array.from({length:N},(_,i)=>(i*43+52)%95)
  const reused=new Uint8Array(N)
  for(const n of [null,94,0,47]) {
    if(n!==null)bytes.fill(n)
    const a=addressFrom(decodePosition(encodePosition(bytes)))
    const x=a.aisle.raw(),y=a.floor.raw()
    for(let i=0;i<SHARED;i++)assert.equal(y[i]*19+x[i],bytes[i])
    assert.deepEqual(position(a),bytes)
    // The substring workers receive structured clones without prototypes.
    assert.deepEqual(writePosition(reused,structuredClone(a)),bytes)
    for(const step of [-1,1]) {
      const other=a.aisle.step(step)
      if(!other)continue
      const b={...a,aisle:other}
      assert(!same(a,b))
      assert(same(b,addressFrom(position(b))))
      assert.equal(difference(other,a.aisle).units,step)
      assert(other.step(-step)!.equals(a.aisle))
    }
  }
  for(const side of ['A','B'] as const)for(const n of [-6080,-96,-48,-47,-1,0,47,48,94,95,96,6080]) {
    const a=address(n,Floor.prime(n,side))
    assert(same(a,addressFrom(writePosition(reused,structuredClone(a)))))
    assert.equal(a.aisle.offset,n)
    assert(Aisle.parse(a.aisle.label.toLowerCase()).equals(a.aisle))
  }
})

test('extreme distances combine both axes without losing small differences at a radix change',()=>{
  const first=new Uint8Array(N),last=new Uint8Array(N).fill(94)
  // The units byte is rotated by 47 on the wire.
  first[N-3]=48
  last[N-3]=47
  const a=addressFrom(first),b=addressFrom(last)
  assert.equal(a.aisle.step(-1),null)
  assert.equal(b.aisle.step(1),null)
  assert(a.floor.bottom && b.floor.top)
  const left=a.aisle.step(2)!,right=b.aisle.step(-2)!
  const d=distanceTo({x:1.2,z:0,eye:1.6,anchor:left,floor:a.floor},b)
  near(d.horizontalExponent,EXTENT.width)
  near(d.verticalExponent,EXTENT.height)
  near(d.exponent,EXTENT.height+Math.log10(Math.hypot(1,10**(EXTENT.width-EXTENT.height))))
  assert(d.exponent>Math.max(EXTENT.height,EXTENT.width))
  assert.equal(d.sign,1)
  assert.equal(d.along,1)
  const level=distanceTo({x:1.2,z:0,eye:1.6,anchor:right,floor:b.floor},b)
  assert(Number.isFinite(level.metres) && level.metres<PITCH)
  const c=Aisle.fromDigits(new Uint8Array(HORIZONTAL.low).fill(94)), next=c.step(1)!
  assert.equal(next.digit(HORIZONTAL.low),1)
  assert.equal(difference(next,c).units,1)
  const f=Floor.fromDigits(new Uint8Array(VERTICAL.low).fill(94))
  assert.equal(f.step(1).digit(VERTICAL.low),1)
  assert.equal(floorDifference(f.step(1),f).levels,1)
  for(const n of [0,1,2]) {
    const edge=distanceTo({x:1,z:0,eye:1.6,anchor:CENTRE,floor:a.floor},{...b,floor:a.floor.step(n)})
    near(edge.exponent,EXTENT.width-Math.log10(2))
    assert.equal(edge.sign,Math.sign(n))
  }
})

test('signed aisle codes carry past Z and a 6.08 km translation never aliases the original book',()=>{
  for(const n of [Number.MAX_SAFE_INTEGER,95**8-1,95**8-2,95**8,95**8+1]) {
    for(const sign of [-1,1]) {
      const a=Aisle.at(sign*n)
      assert.equal(Aisle.parse(a.label).offset,sign*n)
      assert.equal(difference(a,CENTRE).units,sign*n)
    }
  }
  assert.equal(Aisle.at(35).step(1)!.label,'10')
  assert.equal(Aisle.at(-36).step(1)!.label,'-0Z')
  assert.equal(Aisle.parse('−2n').offset,-95)
  assert.equal(Aisle.parse('+2n').offset,95)
  for(const bad of ['','…000001','--A','-','3.3','A/3','ZZZZZZZZZZZ'])assert.throws(()=>Aisle.parse(bad))
  for(const side of ['A','B'] as const) {
    const s=new Session(),p=s.player
    p.floor=Floor.prime(0,side)
    p.yaw=-Math.PI/2
    p.pitch=.1135
    if(side==='B')p.z=-p.z
    const hit=p.pick()
    assert(hit?.kind==='book')
    const start=hit.address
    s.take(start)
    for(const delta of [95,-190,95]){
      const dz=delta*AISLE_PITCH*(side==='A'?1:-1)
      near(p.translate(0,dz),Math.abs(dz),1e-6)
      const h=p.pick()
      assert(h?.kind==='book')
      assert.equal(h.address.aisle.offset,p.anchor.offset)
      assert.equal(h.address.shelf,start.shelf)
      assert.equal(h.address.slot,start.slot)
      if(p.anchor.offset) {
        assert(!same(start,h.address))
        assert(s.hit())
        near(distanceTo(p,start).metres,Math.hypot(p.x,spineLocation(start,p.anchor).z-p.z,
          spineLocation(start,p.anchor).y-p.eye))
      } else {
        assert(same(h.address,start))
        assert.equal(s.hit(),null)
      }
    }
  }
})

test('both physical ends stop travel on both galleries and retain the exact final base-36 digits',()=>{
  const half=(19n**3006n*95n**654055n-1n)/2n
  const code=(n:bigint)=>(n%36n**6n).toString(36).toUpperCase().padStart(6,'0')
  for(const edge of [-1,1]) {
    const anchor=Aisle.outerStation(edge)
    const prefix=edge<0?'-…':'…'
    assert.equal(anchor.endStation,edge)
    assert.equal(anchor.stationLabel,prefix+code((half-2n)/5n))
    assert.equal(anchor.step(2*edge)!.label,prefix+code(half))
    assert.equal(anchor.step(3*edge),null)
    for(const side of ['A','B'] as const) {
      const s=new Session(),p=s.player
      const outward=side==='A'?edge:-edge
      p.floor=Floor.prime(0,side)
      p.anchor=anchor.step(-10*edge)!
      p.z=0
      assert.equal(p.wallZ,null)
      const extent=HALF_STATION+(edge<0?2:3)*RUN
      near(p.translate(0,5*PITCH*outward),2*PITCH+extent-RADIUS,1e-6)
      near(p.wallZ!,outward*extent)
      near(p.z,outward*(extent-RADIUS))
      assert(p.anchor.equals(anchor))
      assert(p.aisle.equals(anchor.step(2*edge)!))
      near(p.translate(0,outward),0)
      const h=spineAt(p.z,1.78,p.floor,p.anchor)!
      assert(h.aisle.equals(p.aisle))
      assert(same(h,addressFrom(position(h))))
      assert.equal(spineAt(p.wallZ!+outward,1.78,p.floor,p.anchor),null)
      const nearer=nearestBooks(p).next().value!
      assert(nearer.address.aisle.equals(p.aisle))
      near(nearer.metres,distanceTo(p,nearer.address).metres)
      s.guideTo({address:{...h,floor:p.floor.step(1)}})
      near(s.waypoint()!.z,-5.16)
      p.translate(0,-p.z)
      near(p.z,0)
      near(p.translate(0,-PITCH*outward),PITCH)
      assert(p.anchor.equals(anchor.step(-5*edge)!))
      assert.equal(p.wallZ,null)
    }
  }
})

test('nearest-book search follows a rebased origin and lines up the two galleries',()=>{
  for(const offset of [-475,95,123450]) {
    const anchor=Aisle.at(offset)
    const floor=Floor.prime(-18)
    const eye={x:SPAN/2,z:24.26,eye:1.625,floor,anchor}
    const seen=new Set<string>()
    let last=0
    const sides=new Set<string>()
    for(const {address:a,metres} of nearestBooks(eye)) {
      near(metres,distanceTo(eye,a).metres)
      assert(metres>=last)
      last=metres
      assert.equal(a.aisle.offset,offset)
      const key=[a.floor.label,a.floor.side,a.aisle.label,a.shelf,a.slot].join('/')
      assert(!seen.has(key))
      seen.add(key)
      sides.add(a.floor.side)
      if(seen.size===300)break
    }
    assert.equal(sides.size,2)
    const opposite=floor.opposite()!
    const here=spineAt(24.26,1.78,floor,anchor)!,there=spineAt(-24.26,1.78,opposite,anchor)!
    assert(here.aisle.equals(there.aisle))
    assert(!same(here,there))
    near(spineLocation(here,anchor).z,-spineLocation(there,anchor).z)
    near(distanceTo({...eye,x:1},there).metres,Math.hypot(SPAN-1,spineLocation(there,anchor).y-eye.eye,
      spineLocation(there,anchor).z+eye.z))
  }
})

test('the guide advances through stations and finds signed addresses in both directions',()=>{
  for(const side of ['A','B'] as const)for(const delta of [-97,109]) {
    const s=new Session(),p=s.player
    p.floor=Floor.prime(0,side)
    const target=address(delta,p.floor)
    s.guideTo({address:target})
    for(let i=0;i<400;i++) {
      const wp=s.waypoint()!
      const dx=wp.x-p.x,dz=wp.z-p.z
      const metres=Math.hypot(dx,dz)
      assert(Number.isFinite(metres) && metres>0)
      if(wp.description==='Located book' && metres<1.85) {
        p.yaw=Math.atan2(dx,-dz)
        p.pitch=Math.atan2(wp.y-p.eye,metres)
        break
      }
      const fraction=Math.min(25,metres)/metres
      p.translate(dx*fraction,dz*fraction)
    }
    const hit=s.hit()
    assert(hit?.kind==='book')
    assert(same(hit.address,target))
    assert.equal(s.action(hit),'Read located book')
  }
})

test('a same-floor route to either end always points to a reachable station, even when metres overflow',()=>{
  for(const dir of [-1,1])for(const side of ['A','B'] as const) {
    const s=new Session(),p=s.player
    p.floor=Floor.prime(0,side)
    p.z=0
    const goal={floor:p.floor,aisle:Aisle.outerStation(dir).step(2*dir)!,shelf:0,slot:0}
    s.guideTo({address:goal})
    const d=distanceTo(p,goal)
    assert.equal(d.metres,Infinity)
    assert.equal(d.along,dir)
    assert.equal(d.sign,0)
    near(d.exponent,EXTENT.width-Math.log10(2))
    const dz=PITCH*dir*(side==='A'?1:-1)
    for(let i=1;i<=3;i++) {
      const wp=s.waypoint()!
      near(wp.z,dz)
      assert.equal(wp.description,'Station '+(dir<0?'-':'')+'0'+i)
      near(p.translate(0,wp.z),PITCH)
    }
  }
})

test('steering thousands of metres in free fall preserves the aisle through death, landing and stairs',()=>{
  for(const side of ['A','B'] as const) {
    const s=new Session(),p=s.player,d=p.dive
    p.floor=Floor.prime(0,side)
    p.x=3.1
    p.yaw=Math.PI/2
    assert(d.jump())
    d.update(s,650,0,1)
    assert(Math.abs(p.z)<=PITCH/2)
    const offset=side==='A'?100:-100
    assert.equal(p.anchor.offset,offset)
    d.update(s,4.2,1,0)
    assert(d.opposite && d.canGrab)
    const a=p.aisle, z=p.z
    assert(d.grab(.9))
    d.update(s,5.5,0,0)
    assert.equal(d.phase,'falling')
    assert(a.equals(p.aisle) && d.canGrab)
    assert(d.grab(.05))
    d.update(s,5.5,0,0)
    assert.equal(d.phase,'ground')
    assert.notEqual(p.floor.side,side)
    assert(a.equals(p.aisle))
    near(z,-p.z)
    p.translate(0,-p.z-6.86)
    const floor=p.floor
    p.translate(-p.x-9.5,0)
    p.translate(0,1.91)
    p.translate(10.86,0)
    assert(floor.step(1).equals(p.floor))
    assert.equal(p.anchor.offset,offset)
  }
})
