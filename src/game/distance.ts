import type { Address, Floor } from '../books/address.ts'
import { BASE } from '../books/format.ts'
import { LEVEL, SPAN, spineLocation } from './layout.ts'

export const LIGHT_YEAR = 9_460_730_472_580_800 // metres in a Julian light-year
export type Eye = { x:number, z:number, eye:number, floor:Floor }
export type Destination = {
  address: Address
  match?: { offset:number, length:number }
}

/** Subtract in base 95 before approximating. Even two million-digit floors
 * can be adjacent. Work from the low end to carry each borrow correctly. */
export function floorDifference(a:Floor,b:Floor) {
  // Compare the same parity before subtracting. Two HELL/1 floors share
  // each height and opposite bookcases have the same vertical coordinate.
  if(a.side!==b.side) {
    if(a.side==='A')a=a.opposite()!
    else b=b.opposite()!
  }
  const sign=a.compare(b)
  if(!sign)return {sign:0,levels:0,log10:-Infinity}
  const high=sign>0?a:b
  const low=sign>0?b:a
  const width=high.widthWith(low)
  let borrow=0, fraction=0, leading=0, place=0
  for(let i=0;i<width;i++) {
    let digit=high.digit(i)-low.digit(i)-borrow
    borrow=Number(digit<0)
    digit+=borrow*BASE
    fraction=digit+fraction/BASE
    if(digit) {
      leading=fraction
      place=i
    }
  }
  const log10=Math.log10(leading/2)+place*Math.log10(BASE)
  return {sign, levels:sign*leading/2*BASE**place, log10}
}

/** Straight-line distance from the current eye to the spine centre, taking
 * the nearer direction around the circuit. The logarithm never overflows. */
export function distanceTo(p:Eye,a:Address) {
  const delta=floorDifference(a.floor,p.floor)
  const opposite=p.floor.side!==a.floor.side
  const localZ=opposite?-p.z:p.z
  const {y,z}=spineLocation(a,localZ)
  const metres=Math.hypot(opposite?SPAN-p.x:p.x,z-localZ,LEVEL*delta.levels+y-p.eye)
  const exponent=Number.isFinite(metres) ? Math.log10(metres/LIGHT_YEAR)
    : delta.log10+Math.log10(LEVEL/LIGHT_YEAR)
  return {metres,exponent,sign:delta.sign}
}

export function metric(metres:number) {
  if(metres>=1000)return (metres/1000).toFixed(2)+' km'
  if(metres>=10)return Math.round(metres)+' m'
  return metres.toFixed(2)+' m'
}

export function exponentLabel(n:number) {
  return n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).replace('-','−')
}
