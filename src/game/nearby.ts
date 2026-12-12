import { CENTRE, type Address, type Aisle, type Side } from '../books/address.ts'
import type { Eye } from './distance.ts'
import { AISLES_PER_STATION, BASE_Y, BOOK_HEIGHT, LEVEL, PITCH, ROW, SPAN, clamp, mod, orientAisle, spineZ } from './layout.ts'

const HEIGHT = BASE_Y+BOOK_HEIGHT/2
const PER_AISLE = 19*95

// The horizontal positions are identical across every floor. Start at
// the binary-search insertion point, then merge the left and right walks.
function column(i:number, z:number) {
  const local=Math.floor(i/PER_AISLE)
  const shelf=mod(Math.floor(i/95),19)*5, slot=mod(i,95)
  return {local,shelf,slot,dz:spineZ(local,shelf,slot)-z}
}

function *columns(z:number,anchor:Aisle,side:Side) {
  // Bracket the viewer by the two adjacent stations, then lazily explore
  // as far as the current search requires in either direction.
  let lo=Math.floor(z/PITCH)*AISLES_PER_STATION*PER_AISLE,hi=lo+AISLES_PER_STATION*PER_AISLE
  while(lo<hi) {
    const mid=Math.floor((lo+hi)/2)
    if(column(mid,z).dz<0)lo=mid+1
    else hi=mid
  }
  const at=(i:number)=>{
    const {local,shelf,slot,dz}=column(i,z)
    const aisle=anchor.step(orientAisle(side,local))
    return aisle ? {location:{aisle,shelf,slot},dz} : null
  }
  let l=lo-1,r=lo
  let left=at(l),right=at(r)
  while(left||right) {
    if(left && (!right || -left.dz<=right.dz)) {
      yield left
      left=at(--l)
    } else {
      yield right!
      right=at(++r)
    }
  }
}

// Merge the rows above and below eye level, including when on a landing.
function *vertical(p:Eye,dir:1|-1) {
  const initial=Math.floor(p.eye/LEVEL)
  const row=clamp(Math.ceil((p.eye-initial*LEVEL-HEIGHT)/ROW),0,5)
  let index=initial*5+row+(dir===1?0:-1)
  // A viewer on the unpaired top balcony is above every row opposite.
  if(dir<0 && p.floor.top)index=Math.min(index,4)
  if(dir>0 && p.floor.bottom)index=Math.max(0,index)
  let floor=p.floor, level=0
  while(true) {
    const next=Math.floor(index/5)
    while(level!==next) {
      const step=level<next?1:-1
      if(step>0?floor.top:floor.bottom)return
      floor=floor.step(step)
      level+=step
    }
    const row=mod(index,5)
    yield {floor,row,dy:level*LEVEL+HEIGHT+row*ROW-p.eye}
    index+=dir
  }
}

function *rows(p:Eye) {
  const up=vertical(p,1),down=vertical(p,-1)
  let a=up.next().value,b=down.next().value
  while(a||b) {
    if(a && (!b || a.dy<=-b.dy)) {
      yield a
      a=up.next().value
    } else {
      yield b!
      b=down.next().value
    }
  }
}

export type Nearby = { address:Address, metres:number }

/** One cursor per row within the current radius. Each unopened row is
 * bounded by its vertical separation alone. No full floor is materialized. */
function *gallery(origin:Eye):Generator<Nearby,void> {
  const p=origin
  const heights=rows(p)
  let next=heights.next().value
  function *rowStream(height:Exclude<typeof next,void>) {
    const {floor,row,dy}=height
    for(const {location,dz} of columns(p.z,p.anchor??CENTRE,p.floor.side)) {
      const address={...location,floor,shelf:location.shelf+row}
      yield {address,r2:dz*dz+dy*dy}
    }
  }
  const open:{items:ReturnType<typeof rowStream>,head:{address:Address,r2:number}}[]=[]
  while(next||open.length) {
    let k=0
    for(let i=1;i<open.length;i++)if(open[i].head.r2<open[k].head.r2)k=i
    if(next && (!open.length || next.dy*next.dy<=open[k].head.r2)) {
      const items=rowStream(next)
      open.push({items,head:items.next().value!})
      next=heights.next().value
      continue
    }
    const {items,head}=open[k]
    yield {address:head.address,metres:Math.sqrt(p.x*p.x+head.r2)}
    const item=items.next()
    if(item.done)open.splice(k,1)
    else open[k].head=item.value
  }
}

/** The opposite gallery faces back along z. Merge both sorted streams so
 * a verified nearest match accounts for both sides of the chasm. */
export function *nearestBooks(p:Eye):Generator<Nearby,void> {
  const opposite=p.floor.opposite()
  const here=gallery(p)
  const there=gallery({x:SPAN-p.x,z:-p.z,anchor:p.anchor,eye:p.eye+(opposite?0:LEVEL),
    floor:opposite??p.floor.step(-1).opposite()!})
  let a=here.next().value,b=there.next().value
  while(a||b) {
    if(a && (!b||a.metres<=b.metres)) {
      yield a
      a=here.next().value
    } else {
      yield b!
      b=there.next().value
    }
  }
}
