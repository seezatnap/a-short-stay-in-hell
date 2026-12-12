import type { Address, Floor } from '../books/address.ts'
import { BASE } from '../books/format.ts'
import { LEVEL, spineLocation } from './layout.ts'

export const LIGHT_YEAR = 9_460_730_472_580_800 // metres in a Julian light-year
export type Eye = { x:number, z:number, eye:number, floor:Floor }
export type Destination = {
  address: Address
  match?: { offset:number, length:number }
}

/** Subtract in base 95 before approximating. Even two million-digit floors
 * can be adjacent. Work from the low end to carry each borrow correctly. */
export function floorDifference(a:Floor,b:Floor) {
  const sign=a.compare(b)
  if(!sign)return {sign:0,levels:0,log10:-Infinity}
  const high=sign>0?a.digits:b.digits
  const low=sign>0?b.digits:a.digits
  let borrow=0, fraction=0, leading=0, place=0
  for(let i=0;i<high.length;i++) {
    let digit=high[high.length-1-i]-(low[low.length-1-i]??0)-borrow
    borrow=Number(digit<0)
    digit+=borrow*BASE
    fraction=digit+fraction/BASE
    if(digit) {
      leading=fraction
      place=i
    }
  }
  const log10=Math.log10(leading)+place*Math.log10(BASE)
  return {sign, levels:sign*leading*BASE**place, log10}
}

/** Straight-line distance from the current eye to the spine centre, taking
 * the nearer direction around the circuit. The logarithm never overflows. */
export function distanceTo(p:Eye,a:Address) {
  const delta=floorDifference(a.floor,p.floor)
  const {y,z}=spineLocation(a,p.z)
  const metres=Math.hypot(p.x,z-p.z,LEVEL*delta.levels+y-p.eye)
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
