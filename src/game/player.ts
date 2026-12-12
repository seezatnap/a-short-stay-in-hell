import { Aisle, CENTRE, Floor, type Address } from '../books/address.ts'
import { difference } from '../books/coordinates.ts'
import { Dive } from './dive.ts'
import {
  CEILING, DIVIDER, EYES, FOYER, HALF_STATION, LEVEL, PITCH, RADIUS, RAIL, STAIR_BACK,
  AISLES_PER_STATION, AISLE_PITCH, RUN, aisleAt, along,
  STAIR_END, STAIR_START, BACK_WALL, clamp, objects, spineAt, station,
  type Fixture
} from './layout.ts'

type Flight = -1 | 0 | 1
export type Hit = { kind: 'book', address: Address, distance: number } | { kind: Fixture, distance: number }
export type View = { x: number, y: number, z: number }

export function direction(yaw: number, pitch: number): View {
  return { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
}

export class Player {
  x = 1.36
  z = 24.26
  y = 0
  yaw = .247
  pitch = -.078
  floor = Floor.prime()
  // The first A-facing aisle after the station at local z = 0.
  anchor = CENTRE
  dive = new Dive(this)
  flight: Flight = 0
  distance = 0
  velocity = 0
  bob = 0
  sprintSpeed = 14
  motion = 1

  get eye() { return this.y + EYES + this.bob }
  get facing() { return direction(this.yaw, this.pitch) }
  get aisle() { return aisleAt(this.z,this.anchor,this.floor.side) ?? this.anchor }
  get stationLabel() { return this.anchor.stationLabel }

  get wallZ() {
    // The central station comes just before aisle 00. That leaves two
    // aisles before the first station and three after the last one.
    const edge = this.anchor.endStation
    if (!edge) return null
    const runs = (AISLES_PER_STATION + edge) / 2
    return along(this.floor.side, edge * (HALF_STATION + runs * RUN))
  }

  /** Move the render origin by whole station pitches. The camera stays
   * near zero while the exact aisle address advances without a circuit. */
  rebase() {
    const count = Math.round(this.z / PITCH)
    const shift = along(this.floor.side, count * AISLES_PER_STATION)
    if (count && shift * this.anchor.endStation <= 0) {
      const next = this.anchor.step(shift)
      if (next) {
        this.z -= count * PITCH
        this.anchor = next
      } else {
        // A long simulation step may overshoot several whole stations.
        const limit = Aisle.outerStation(shift)
        this.z -= along(this.floor.side, difference(limit,this.anchor).units) * AISLE_PITCH
        this.anchor = limit
      }
    }
    const wall = this.wallZ
    if (wall === null) return 0
    const before = this.z
    this.z = wall < 0 ? Math.max(this.z,wall+RADIUS) : Math.min(this.z,wall-RADIUS)
    return before - this.z
  }

  look(dx: number, dy: number) {
    if (this.dive.incapacitated) return
    this.yaw = (this.yaw + dx) % (2 * Math.PI)
    this.pitch = clamp(this.pitch + dy, -1.546, 1.546)
  }

  /** The spine and railing are solid except at a real cutout for each station. */
  canStand(x: number, z: number) {
    if (x > RAIL - RADIUS - .05 || x < BACK_WALL + RADIUS) return false
    if (x >= RADIUS + .07) return true
    const dz = z - station(z)
    if (Math.abs(dz) > HALF_STATION - RADIUS) return false
    if (dz < -4 && x < STAIR_BACK + RADIUS) return false
    if (dz < -4 && x < STAIR_START && this.flight === 0) {
      if (dz < DIVIDER ? this.floor.top : this.floor.bottom) return false
    }
    for (const o of objects) {
      if (!o.solid || x <= o.x0 - RADIUS || x >= o.x1 + RADIUS ||
          dz <= o.z0 - RADIUS || dz >= o.z1 + RADIUS) continue
      const dX = x - clamp(x, o.x0, o.x1)
      const dZ = dz - clamp(dz, o.z0, o.z1)
      if (dX * dX + dZ * dZ < RADIUS * RADIUS) return false
    }
    return true
  }

  /**
   * The two lanes share a half-landing. On the far side of the handrail
   * you can turn and either complete the flight or retrace your steps.
   * Rebase to y=0 only when stepping back onto a full-height landing.
   */
  private climb() {
    const dz = this.z - station(this.z)
    if (this.flight === 0 && (this.x >= STAIR_START || dz >= -4)) return
    const upLane = dz < DIVIDER
    if (!this.flight) this.flight = upLane ? 1 : -1
    const sameSide = upLane === (this.flight > 0)
    const p = clamp((STAIR_START - this.x) / (STAIR_START - STAIR_END), 0, 1)
    this.y = this.flight * LEVEL * (sameSide ? p * .5 : 1 - p * .5)
    if (this.x >= STAIR_START) {
      if (!sameSide) this.floor = this.floor.step(this.flight)
      this.y = this.flight = 0
    }
  }

  translate(dx: number, dz: number) {
    // Prevent tunnelling even during very fast sprints or after a slow frame.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .065))
    dx /= steps
    dz /= steps
    const x = this.x, z = this.z
    for (let i = 0; i < steps; i++) {
      if (this.canStand(this.x + dx, this.z)) this.x += dx
      if (this.canStand(this.x, this.z + dz)) this.z += dz
      this.climb()
    }
    const path = this.z - z
    const clipped = this.rebase()
    const moved = Math.hypot(this.x - x, path - clipped)
    this.distance += moved
    return moved
  }

  move(dt: number, forward: number, right: number, sprint: boolean) {
    if (this.dive.active) return 0
    const speed = (sprint ? this.sprintSpeed : 3.55) / Math.max(1, Math.hypot(forward, right))
    const dx = (forward * Math.sin(this.yaw) + right * Math.cos(this.yaw)) * speed * dt
    const dz = (right * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) * speed * dt
    const moved = dx || dz ? this.translate(dx, dz) : 0
    this.velocity = dt ? moved / dt : 0
    const bob = moved ? Math.sin(this.distance * (sprint ? 3 : 4.45)) * .017 * this.motion : 0
    this.bob += (bob - this.bob) * Math.min(1, 16 * dt)
    return moved
  }

  pick(d: View = this.facing): Hit | null {
    const p = { x: this.x, y: this.eye, z: this.z - station(this.z) }
    if (this.flight || this.dive.active) return null
    if (p.x > 0 && d.x < -.001) {
      const t = -p.x / d.x
      if (t < 3.65) {
        const address = spineAt(this.z + d.z * t, p.y + d.y * t, this.floor, this.anchor)
        if (address) return { kind: 'book', address, distance: t }
      }
    }
    if (Math.abs(p.z) > HALF_STATION + 3 || p.y < 0 || p.y > CEILING) return null
    let best = 3.6
    let hit: Hit | null = null
    const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9)
    for (const o of objects) {
      const x0 = (o.x0 - p.x) * ix, x1 = (o.x1 - p.x) * ix
      const y0 = (o.bottom - p.y) * iy, y1 = (o.top - p.y) * iy
      const z0 = (o.z0 - p.z) * iz, z1 = (o.z1 - p.z) * iz
      const t = Math.max(Math.min(x0,x1), Math.min(y0,y1), Math.min(z0,z1), 0)
      const end = Math.min(Math.max(x0,x1), Math.max(y0,y1), Math.max(z0,z1))
      if (t < best && end >= t) {
        best = t
        hit = o.kind ? { kind: o.kind, distance: t } : null
      }
    }
    return hit
  }

  get zone() {
    if (this.dive.flying || this.dive.outside) return 'Chasm'
    const dz = this.z - station(this.z)
    if (Math.abs(dz) >= HALF_STATION) return 'Aisle'
    if (this.x > FOYER) return 'Station'
    return dz < -4 ? 'Stairs' : dz > 2 ? 'Dormitory' : 'Washroom'
  }
}
