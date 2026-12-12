import test from 'node:test'
import assert from 'node:assert/strict'
import { Floor } from '../src/books/address.ts'
import { descent, TERMINAL } from '../src/game/dive.ts'
import { DAWN, DAY, Session } from '../src/game/session.ts'
import { EYES, GAP, LEVEL, LOOP, RAIL, WIDTH } from '../src/game/layout.ts'
import { place } from './position.ts'

function launch(minutes=DAWN,side:'A'|'B'='A') {
  const s=new Session()
  s.minutes=minutes
  const p=s.player
  place(p,3.1,23.8,Floor.prime(0,side),Math.PI/2,-.23)
  assert(p.dive.jump())
  return s
}
function reach(s:Session,far=false) {
  const d=s.player.dive
  d.update(s,.6,0,0)
  assert(!d.grab(0))
  d.update(s,far?3.7:1,far?1:-1,0)
  assert(d.canGrab)
  assert.equal(d.opposite,far)
}

test('a jump requires a deliberate command facing the rail, away from stairs and bottom',()=>{
  const s=new Session(),p=s.player,d=p.dive
  assert(!d.jump())
  place(p,3,25,p.floor,-Math.PI/2)
  assert(!d.jump())
  p.look(Math.PI,0)
  p.flight=1
  assert(!d.jump())
  p.flight=0
  p.floor=Floor.decimal(0)
  assert(!d.jump())
  p.floor=Floor.prime()
  p.move(2,1,0,true)
  assert(p.x<RAIL && !d.active)
  assert(d.jump())
  assert(!d.jump())
  assert(!d.grab(0))
  d.update(s,.23,0,0)
  assert.equal(d.phase,'vault')
  assert(p.eye>2)
  assert(!s.hit())
  assert(!s.wait('dawn'))
  assert.equal(p.move(1,1,0,true),0)
})

test('gravity, steering and chronological elapsed time are independent of frame rate and walking clock',()=>{
  const a=launch(),b=launch()
  b.rate=15
  const tick=(s:Session,dt:number)=>s.player.dive.update(s,dt,0,.36)
  tick(a,24)
  for(let i=0;i<1440;i++)tick(b,1/60)
  assert.equal(a.player.dive.phase,'falling')
  for (const k of ['x','y','z','pitch'] as const)assert(Math.abs(a.player[k]-b.player[k])<1e-7,k)
  assert(Math.abs(a.minutes-b.minutes)<1e-8)
  assert(Math.abs(b.minutes-DAWN-.4)<1e-8)
  assert(a.player.floor.equals(b.player.floor))
  const d=a.player.dive
  assert(d.speed>54.9 && d.speed<=TERMINAL)
  assert(Math.abs(d.metres-d.floors*LEVEL+a.player.y)<1e-8)
  assert(d.floors>200 && Math.abs(a.player.y)<=LEVEL/2)
  assert.equal(descent(0).metres,0)
  assert.equal(descent(86400).speed,TERMINAL)
  assert(Number.isFinite(descent(86400).metres))
  assert(!d.canGrab)
  assert(!d.grab(.05))
  a.player.look(-Math.PI/2,0)
  d.update(a,650,1,0)
  assert(Math.abs(a.player.z)<=LOOP/2)
  d.update(a,6,0,1)
  assert(d.canGrab && d.opposite && a.player.x<WIDTH+GAP)
})

test('exactly ten of one hundred equally spaced rolls catch a rail and no attempt can be repeated',()=>{
  let successes=0
  for(let i=0;i<100;i++) {
    const s=launch(),d=s.player.dive
    reach(s)
    assert(d.grab(i/100))
    if(d.phase==='caught')successes++
    assert.equal(d.phase,i<10?'caught':'dead')
    assert(!d.canGrab)
    assert(!d.grab(i<10?1:0))
  }
  assert.equal(successes,10)
})

test('a catch on either balcony lands on the side, fades out, and heals exactly there at 06:00',()=>{
  for(const side of ['A','B'] as const)for(const far of [true,false]) {
    const s=launch(1321,side),p=s.player,d=p.dive
    reach(s,far)
    const floor=p.floor,z=p.z
    assert.equal(s.light,false)
    assert(d.grab(.09999))
    d.update(s,1.5,1,1)
    assert.equal(d.phase,'caught')
    assert(d.blood===1 && d.pool===1 && Math.abs(d.roll)>1.5 && p.eye<.2)
    assert.equal(p.floor.side===side,!far)
    assert.equal(p.floor.compareLevel(floor),0)
    assert(Math.abs(p.z-(far?-z:z))<1e-8)
    assert(p.canStand(p.x,p.z))
    const spot=[p.x,p.z,p.floor]
    const yaw=p.yaw
    p.look(3,1)
    assert.equal(p.yaw,yaw)
    d.update(s,2,1,1)
    assert.equal(d.fade,1)
    assert.equal(s.day,1)
    d.update(s,.21,1,1)
    assert.equal(d.phase,'waking')
    assert.equal(d.blood+d.pool,0)
    assert.equal(s.day,2)
    assert.equal(s.minutes,DAWN)
    assert(s.light)
    d.update(s,2,0,0)
    assert.equal(d.phase,'ground')
    assert.equal(d.blood+d.pool+d.fade+Math.abs(d.roll),0)
    assert.equal(p.eye,EYES)
    assert.deepEqual([p.x,p.z,p.floor],spot)
  }
})

test('a missed grab falls at terminal velocity until 06:00 on the following calendar day, exactly once',()=>{
  for(const minutes of [0,73,359.8,DAWN,720,1320,1439.95,1439.999])for(const far of [true,false]) {
    const s=launch(minutes),p=s.player,d=p.dive
    const held={floor:p.floor,aisle:33,shelf:47,slot:84}
    s.held=held
    s.discarded.push({...held,slot:2})
    s.guideTo({address:{...held,slot:32}})
    reach(s,far)
    assert.equal(s.canToss,false)
    assert.equal(s.waypoint(),null)
    assert(d.grab(.1))
    const day=s.day,remaining=DAY+DAWN-s.minutes
    const metres=d.metres+remaining*60*TERMINAL
    const floors=Math.round(metres/LEVEL)
    d.update(s,1.12,1,1)
    assert.equal(d.phase,'dead')
    assert(d.blood>0 && d.pool===0)
    d.update(s,2.46,0,0)
    assert.equal(d.fade,1)
    d.update(s,3,0,0)
    assert.equal(d.phase,'ground')
    assert.equal(d.speed,0)
    assert.equal(d.floors,floors)
    assert(Math.abs(d.metres-metres)<.000001)
    assert.equal(p.floor.label,'PRIME-'+floors)
    assert.equal(p.floor.side,far?'B':'A')
    assert(p.canStand(p.x,p.z))
    assert.equal(s.day,day+1)
    assert.equal(s.minutes,DAWN)
    assert.equal(s.light,true)
    assert.equal(s.held,held)
    assert.equal(s.discarded.length,0)
    assert(s.waypoint())
    assert.equal(d.fade+d.blood+d.pool,0)
  }
})

test('consecutive crossings return to the original gallery and descent stops at the finite bottom',()=>{
  const s=launch(),p=s.player,d=p.dive
  for(const n of [0,1]) {
    if(n) {
      p.yaw=Math.PI/2
      p.move(.5,1,0,false)
      assert(d.jump())
    }
    reach(s,true)
    d.grab(.02)
    d.update(s,6,0,0)
    assert.equal(p.floor.side,n===0?'B':'A')
    assert.equal(d.phase,'ground')
  }
  place(p,3.1,26,Floor.decimal(3,'B'),Math.PI/2)
  assert(d.jump())
  d.update(s,20,0,0)
  assert.equal(d.phase,'dead')
  d.update(s,6,0,0)
  assert.equal(d.floors,3)
  assert(p.floor.bottom)
  assert(!d.jump())
})
