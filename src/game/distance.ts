import { CENTRE, type Address, type Aisle, type Floor } from '../books/address.ts'
import { difference, HORIZONTAL, logSize, VERTICAL } from '../books/coordinates.ts'
import { AISLE_PITCH, LEVEL, SPAN, along, spineLocation } from './layout.ts'

export const LIGHT_YEAR = 9_460_730_472_580_800 // metres in a Julian light-year
export const EXTENT = {
  width: logSize(HORIZONTAL) + Math.log10(AISLE_PITCH / LIGHT_YEAR),
  height: logSize(VERTICAL) + Math.log10(LEVEL / 2 / LIGHT_YEAR)
}
export type Eye = { x:number, z:number, eye:number, floor:Floor, anchor?:Aisle }
export type Destination = {
  address: Address
  match?: { offset:number, length:number }
}

export function floorDifference(a:Floor,b:Floor) {
  // Compare the same parity so matching balconies have zero separation.
  if (a.side !== b.side) {
    if (a.side === 'A') a = a.opposite()!
    else b = b.opposite()!
  }
  const {sign,units,log10}=difference(a,b)
  return {sign, levels:units/2, log10:log10-Math.log10(2)}
}

function hypotLog(a:number,b:number) {
  const max=Math.max(a,b)
  return max+Math.log10(Math.hypot(10**(a-max),10**(b-max)))
}

/** The three distances are to the spine centre. Use exact local offsets
 * at human scale and combine both exponents when either axis overflows. */
export function distanceTo(p:Eye,a:Address) {
  const anchor=p.anchor??CENTRE
  const delta=floorDifference(a.floor,p.floor)
  const horizontal=difference(a.aisle,anchor)
  const opposite=p.floor.side!==a.floor.side
  const {y,z}=spineLocation(a,anchor,horizontal.units)
  const dz=along(a.floor.side,z)-along(p.floor.side,p.z)
  const dy=LEVEL*delta.levels+y-p.eye
  const metres=Math.hypot(opposite?SPAN-p.x:p.x,dz,dy)
  const verticalExponent=Number.isFinite(dy)?Math.log10(Math.abs(dy)/LIGHT_YEAR)
    :delta.log10+Math.log10(LEVEL/LIGHT_YEAR)
  const horizontalExponent=Number.isFinite(dz)?Math.log10(Math.abs(dz)/LIGHT_YEAR)
    :horizontal.log10+Math.log10(AISLE_PITCH/LIGHT_YEAR)
  const exponent=Number.isFinite(metres)?Math.log10(metres/LIGHT_YEAR):hypotLog(horizontalExponent,verticalExponent)
  return {metres,exponent,sign:delta.sign,along:Math.sign(dz),horizontalExponent,verticalExponent}
}

export function metric(metres:number) {
  if(metres>=1000)return (metres/1000).toFixed(2)+' km'
  if(metres>=10)return Math.round(metres)+' m'
  return metres.toFixed(2)+' m'
}

export function exponentLabel(n:number) {
  return n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).replace('-','−')
}
