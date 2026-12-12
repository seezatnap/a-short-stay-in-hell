import { place, faceBook } from './position.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Aisle, Floor } from '../src/books/address.ts'
import { Player } from '../src/game/player.ts'
import { RAIL, RADIUS, LEVEL, station, spineLocation, spineAt, PITCH } from '../src/game/layout.ts'

test('all bays, row edges and slot limits agree across adjacent sections', () => {
  const floor = Floor.decimal(0)
  for (let aisle = 0; aisle < 95; aisle++) {
    for (let shelf = 0; shelf < 95; shelf++) {
      for (const slot of [0, 1, 47, 93, 94]) {
        const a = {floor, aisle:Aisle.at(aisle), shelf, slot}
        const s = spineLocation(a)
        assert.deepEqual(spineAt(s.z, s.y, floor), a)
        assert.deepEqual(spineAt(s.z + 6080, s.y, floor), {...a,aisle:Aisle.at(aisle+95)})
      }
    }
  }
})

test('stairs work up, down, and reversing on the landing at speed', () => {
  const p = new Player()
  place(p,1, -6.9, Floor.decimal(1))
  p.translate(-10.4,0)
  assert.equal(p.y, LEVEL/2)
  p.translate(0,1.95)
  p.translate(10.4,0)
  assert.equal(p.floor.label,'02')
  assert.equal(p.y,0)
  p.translate(-10.4,0)
  assert.equal(p.y,-LEVEL/2)
  p.translate(10.4,0)
  assert.equal(p.floor.label,'02')
  p.translate(-10.4,0)
  p.translate(0,-1.95)
  p.translate(10.4,0)
  assert.equal(p.floor.label,'01')
  assert.equal(p.y,0)
  place(p,1, PITCH - 5, Floor.decimal(0))
  p.translate(-10,0)
  assert(p.x >= -5.25 && p.y === 0)
  assert.equal(p.stationLabel, '01')
  assert.equal(p.anchor.offset,5)
  assert(Math.abs(station(p.z)) < 1e-6)
})

test('walls, beds, stair divider and railing resist high speed traversal', () => {
  const p = new Player()
  p.translate(-50,0)
  assert(p.x >= RADIUS)
  p.translate(50,0)
  assert(p.x < RAIL - RADIUS)
  place(p,1,3.18,Floor.decimal(1))
  p.translate(-20,0)
  assert.equal(p.zone,'Dormitory')
  assert(p.x > -8)
  place(p,1,-6.9,p.floor)
  p.translate(-8,0)
  p.translate(0,15)
  assert(p.z < -6)
  assert(p.y > 0 && p.y < LEVEL/2)
})

test('aiming at a book returns its location in both horizontal directions', () => {
  const p = new Player()
  for (const aisle of [-950, -95, -1, 0, 1, 4, 5, 74, 94, 95, 1234]) for (const shelf of [0, 1, 34, 55, 94]) {
    const a = {floor:p.floor, aisle:Aisle.at(aisle), shelf, slot:94}
    faceBook(p,a)
    const hit = p.pick()
    assert(hit?.kind === 'book')
    assert.deepEqual(hit.address, a)
  }
})
