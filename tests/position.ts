import type { Address, Floor } from '../src/books/address.ts'
import { EYES, spineLocation } from '../src/game/layout.ts'
import type { Player } from '../src/game/player.ts'

// Test fixture setup stays outside the game. Real movement always uses collisions.
export function place(p:Player,x:number,z:number,floor:Floor,yaw=0,pitch=-.04) {
  Object.assign(p,{x,z,floor,yaw,pitch,y:0,flight:0,bob:0,velocity:0})
}

export function faceBook(p:Player,a:Address) {
  const {y,z}=spineLocation(a,p.anchor)
  place(p,1.14,z,a.floor,-Math.PI/2,Math.atan2(y-EYES,1.14))
}
