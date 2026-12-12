import { CENTRE, type Address, type Aisle, type Floor, type Side } from '../books/address.ts'
import { AISLES_PER_STATION, difference } from '../books/coordinates.ts'

// Metres. At z=0 the player is in the middle of station 0. x=0 is the
// book spines, x>0 heads for the chasm and y is up.
export const WIDTH = 3.658
export const GAP = 30.48
export const SPAN = 2*WIDTH + GAP // distance from spine to opposing spine
export const CEILING = 3.42
export const LEVEL = 3.84
export const RAIL = WIDTH - 0.075
export const BAY = 3.2
export const RUN = 19 * BAY
export const HALF_STATION = 8
export const PITCH = 320
export { AISLES_PER_STATION }
export const AISLE_PITCH = PITCH / AISLES_PER_STATION
export const BOARD = .052
export const SLOT = (BAY - 2 * BOARD) / 95
export const ROW = .376
export const BASE_Y = .122
export const BOOK_HEIGHT = .308
export const CASE_HEIGHT = 2.075
export const EYES = 1.625
export const RADIUS = .232
export const STEP_COUNT = 11
export const STAIR_START = -5.25
export const STAIR_END = STAIR_START - STEP_COUNT * .30
export const STAIR_BACK = -10.42
export const DIVIDER = -5.92
export const STAIR_WIDTH = 1.90
export const FOYER = -4.96
export const BACK_WALL = -12.4
export const ROOM_SPLIT = 2
export const BED_DOOR = 3.18
export const BATH_DOOR = -.92
export const DOOR_WIDTH = 1.46
export const BED_POSITIONS = [-6.98, -8.47, -9.96, -11.45]
export const mod = (x: number, n: number) => ((x % n) + n) % n
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const station = (z: number) => Math.round(z / PITCH) * PITCH
export const atStation = (z: number) => Math.abs(z - station(z)) < HALF_STATION
export const bayIndex = (z: number) => Math.floor((z - HALF_STATION) / BAY + 1e-8)
export const bayStart = (i: number) => i * BAY + HALF_STATION
export const isCase = (i: number) => mod(i, 100) < 95

// Only the camera and scenery are local. Aisles increase in the same
// physical direction along both walls, despite the rotated B camera.
export function localAisle(z: number) {
  const strip = Math.floor((z - HALF_STATION + .00001) / PITCH)
  const local = z - HALF_STATION - strip * PITCH
  return strip * AISLES_PER_STATION + Math.min(AISLES_PER_STATION - 1, Math.floor((local + .00001) / RUN))
}

export const along = (side: Side, n: number) => side === 'A' ? n : -n
export const orientAisle = (side: Side, n: number) => side === 'A' ? n : -1 - n

export function aisleAt(z: number, anchor = CENTRE, side: Side = 'A') {
  return anchor.step(orientAisle(side, localAisle(z)))
}

export function spineAt(z: number, y: number, floor: Floor, anchor = CENTRE): Address | null {
  const bay = bayIndex(z)
  const d = z - bayStart(bay) - BOARD
  const row = Math.floor((y - BASE_Y + .008) / ROW)
  if (!isCase(bay) || d < 0 || d >= SLOT * 95 || row < 0 || row >= 5) return null
  if (y - BASE_Y - row * ROW > BOOK_HEIGHT + .022) return null
  const aisle = aisleAt(z, anchor, floor.side)
  if (!aisle) return null
  return {
    floor, aisle, shelf: mod(bay, 100) % 19 * 5 + row,
    slot: Math.floor(d / SLOT)
  }
}

export function spineZ(aisle: number, shelf: number, slot: number) {
  if (!Number.isFinite(aisle)) return aisle
  return Math.floor(aisle / AISLES_PER_STATION) * PITCH + HALF_STATION + mod(aisle, AISLES_PER_STATION) * RUN
    + Math.floor(shelf / 5) * BAY + BOARD + (slot + .5) * SLOT
}

export function spineLocation(a: Address, anchor: Aisle = CENTRE, delta = difference(a.aisle,anchor).units) {
  const z = spineZ(orientAisle(a.floor.side,delta),a.shelf,a.slot)
  return {z, y: BASE_Y + a.shelf % 5 * ROW + BOOK_HEIGHT / 2}
}

export type Fixture = 'rules' | 'submit' | 'kiosk' | 'clock' | 'drink' | 'bed' | 'sink' | 'shower' | 'mirror'
export type ObjectBounds = {
  x0: number, x1: number, z0: number, z1: number, bottom: number, top: number,
  kind?: Fixture, solid: boolean
}

export const objects: ObjectBounds[] = []
function block(x0: number, x1: number, z0: number, z1: number, top = CEILING,
  kind?: Fixture, bottom = 0, solid = true) {
  objects.push({ x0, x1, z0, z1, bottom, top, kind, solid })
}

// Solid geometry doubles as occluders for station interactions.
block(STAIR_BACK, .07, -8.17, -7.86)
block(BACK_WALL, .07, 7.86, 8.17)
block(BACK_WALL - .15, BACK_WALL, -3.94, 8)
block(STAIR_BACK - .15, STAIR_BACK, -8, -3.94)
block(BACK_WALL, FOYER, -4.06, -3.90)
block(BACK_WALL, FOYER, ROOM_SPLIT - .08, ROOM_SPLIT + .08)
block(FOYER - .15, FOYER, -4.06, BATH_DOOR - DOOR_WIDTH / 2)
block(FOYER - .15, FOYER, BATH_DOOR + DOOR_WIDTH / 2, BED_DOOR - DOOR_WIDTH / 2)
block(FOYER - .15, FOYER, BED_DOOR + DOOR_WIDTH / 2, 8)
block(STAIR_END - .03, STAIR_START + .13, DIVIDER - .085, DIVIDER + .085, 1.15)

block(-4.32, -2.62, -7.87, -7.20, 2.35, 'kiosk')
block(-2.32, -1.27, -7.87, -7.42, 1.56, 'submit')
block(-1.1, -.20, -7.875, -7.77, 2.03, 'rules', .83, false)
block(-2.23, -1.35, -7.87, -7.70, 2.73, 'clock', 1.87, false)
block(-4.90, -4.224, 4.67, 7.26, 1.045)
block(FOYER, FOYER + .46, .31, 1.68, 1.18, 'drink')
for (const [i, x] of BED_POSITIONS.entries()) {
  block(x - .48, x + .48, 5.77, 7.86, 1.04, 'bed')
  if (i > 0) block(x - .48, x + .48, 2.08, 4.17, 1.04, 'bed')
}
block(-9.72, -5.55, -3.90, -3.29, 1.01, 'sink')
block(-9.72, -5.55, -3.91, -3.83, 2.19, 'mirror', 1.09, false)
block(-8.40, -5.48, 1.82, 1.91, 2.28, 'mirror', .08, false)
for (let i = 0; i < 3; i++) {
  const z = -3.90 + i * 1.94
  if (i > 0) block(BACK_WALL, -10.42, z - .045, z + .045, 2.15)
  block(BACK_WALL, BACK_WALL + .22, z, z + 1.94, 2.36, 'shower', 0, false)
}
