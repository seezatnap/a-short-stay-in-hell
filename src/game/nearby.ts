import type { Address } from '../books/address.ts'
import type { Eye } from './distance.ts'
import { BASE_Y, BOOK_HEIGHT, LEVEL, LOOP, ROW, SPAN, clamp, mod, spineLocation } from './layout.ts'

const HEIGHT = BASE_Y+BOOK_HEIGHT/2
const COLUMNS = 95*19*95 // vertical stacks of 5 spines in one circuit

// The horizontal positions are identical across every floor. Start at
// the binary-search insertion point, then merge the left and right walks.
function column(i:number, z:number) {
  const col=mod(i,COLUMNS)
  const bay=Math.floor(col/95)
  const location={aisle:Math.floor(bay/19),shelf:bay%19*5,slot:col%95}
  const dz=spineLocation(location,LOOP/2).z+Math.floor(i/COLUMNS)*LOOP-z
  return {location,dz}
}

function *columns(z:number) {
  let lo=0,hi=COLUMNS
  while(lo<hi) {
    const mid=Math.floor((lo+hi)/2)
    if(column(mid,z).dz<0)lo=mid+1
    else hi=mid
  }
  let l=lo-1,r=lo
  let left=column(l,z),right=column(r,z)
  for(let n=0;n<COLUMNS;n++) {
    if(-left.dz<=right.dz) {
      yield left
      left=column(--l,z)
    } else {
      yield right
      right=column(++r,z)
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
  const p={x:origin.x,z:mod(origin.z,LOOP),eye:origin.eye,floor:origin.floor}
  const heights=rows(p)
  let next=heights.next().value
  function *rowStream(height:Exclude<typeof next,void>) {
    const {floor,row,dy}=height
    for(const {location,dz} of columns(p.z)) {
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
  const there=gallery({x:SPAN-p.x,z:-p.z,eye:p.eye+(opposite?0:LEVEL),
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
