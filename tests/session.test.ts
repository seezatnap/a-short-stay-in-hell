import { place, faceBook } from './position.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Session, timeLabel } from '../src/game/session.ts'
import { Aisle, Floor } from '../src/books/address.ts'

test('exact opening time, midnight, dark and dawn',()=>{
  const s=new Session()
  s.elapse(959.99)
  assert(s.light)
  s.elapse(.01)
  assert(!s.light)
  assert.equal(timeLabel(s.minutes),'10:00 PM')
  assert(!s.elapse(120))
  assert.equal(s.day,2)
  assert.equal(timeLabel(s.minutes),'12:00 AM')
  assert(!s.elapse(359))
  assert(s.elapse(1))
  assert(s.light)
  assert.equal(s.day,2)
  assert.equal(timeLabel(s.minutes),'06:00 AM')
  assert(s.wait('dawn'))
  assert.equal(s.day,3)
})

const book={floor:Floor.decimal(2),aisle:Aisle.at(0),shelf:8,slot:47}

test('carry, reject invalid toss, discard, recover and return',()=>{
  const s=new Session()
  const p=s.player
  faceBook(p,book)
  assert.equal(s.hit()?.kind,'book')
  assert(s.take(book))
  assert.equal(s.hit(),null)
  assert(!s.toss())
  place(p,3,22,p.floor,Math.PI/2)
  assert(s.toss())
  assert(!s.take(book))
  faceBook(p,book)
  assert(!s.hit())
  s.elapse(1439.5)
  assert(!s.hit())
  s.elapse(.5)
  assert(s.hit())
  assert(s.take(book))
  s.returnBook()
  assert(!s.held)
})

test('the submission box is a fixed, inert fixture',()=>{
  const s=new Session()
  place(s.player,-1.795,-5,Floor.decimal(1),0,-.23)
  assert.equal(s.player.pick()?.kind,'submit')
  assert.equal(s.hit(),null)
  assert(s.take(book))
  assert.equal(s.hit(),null)
  assert.equal(s.held,book)
  assert.equal(s.waypoint(),null)
})

test('waypoints guide the player from the stairs to the book',()=>{
  const s=new Session()
  s.guideTo({address:book})
  const p=s.player
  assert.equal(s.waypoint()?.description,'Rest area')
  place(p,1,-6.86,Floor.decimal(1))
  assert.equal(s.waypoint()?.description,'Stairs up')
  p.translate(-10.4,0)
  assert.equal(s.waypoint()?.description,'Turn on landing')
  p.translate(0,1.9)
  assert.equal(s.waypoint()?.description,'Finish flight')
  p.translate(10.4,0)
  assert.equal(s.waypoint()?.description,'Located book')
  s.take(book)
  assert.equal(s.waypoint(),null)
})
