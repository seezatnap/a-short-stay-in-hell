import { same, two, type Address } from '../books/address.ts'
import { BATH_DOOR, BED_DOOR, DIVIDER, FOYER, RAIL, STAIR_END, STAIR_START,
  AISLES_PER_STATION, PITCH, HALF_STATION, along, atStation, spineLocation, station, type Fixture } from './layout.ts'
import { type Destination } from './distance.ts'
import { Player, type Hit, type View } from './player.ts'

export const DAWN = 360
export const DARK = 1320
export const DAY = 1440
export const requests = ['Coffee', 'Tea', 'Water', 'Soup', 'Bread', 'Apple']
export const actions:Record<Fixture,string> = {
  bed:'Rest', rules:'Read house rules', submit:'', clock:'Wait', kiosk:'Order food or drink',
  drink:'Drink water', sink:'Wash hands', shower:'Take a shower', mirror:'Look in mirror'
}

export function timeLabel(minute:number) {
  const h = Math.floor(minute/60)
  return `${two(h % 12 || 12)}:${two(Math.floor(minute%60))} ${h<12?'AM':'PM'}`
}

export type Waypoint = {x:number,y:number,z:number,description:string}

export class Session {
  player = new Player()
  day = 1
  minutes = DAWN
  rate = 1 // One library minute per real second.
  held:Address|null = null
  discarded:Address[] = []
  revision=0
  guide:Destination|null=null
  get destination() {
    return this.guide?.address ?? null
  }

  guideTo(result:Destination|null) {
    this.guide=result
  }

  pages = new Map<Address,number>()
  lastBook:Address|null=null
  served=-1

  get light() { return this.minutes>=DAWN && this.minutes<DARK }
  get canToss() {
    const p=this.player
    return Boolean(this.held && p.x>RAIL-1.9 && p.facing.x>.22 && !p.flight && !p.dive.active)
  }
  get missing() { return this.held ? [this.held,...this.discarded] : this.discarded }
  get nightWait() {return this.minutes<DAWN ? DAWN-this.minutes : DAY+DAWN-this.minutes}
  get untilTomorrow() {return DAY+DAWN-this.minutes}

  /** Handle the 06:00 event once, including jumps that cross midnight. */
  elapse(minutes:number) {
    if (!Number.isFinite(minutes) || minutes<=0) return false
    const restore=minutes>=this.nightWait
    const total=this.minutes+minutes
    this.day+=Math.floor(total/DAY)
    this.minutes=total%DAY
    if (restore) {
      this.revision++
      this.discarded=[]
      this.served=-1
    }
    return restore
  }

  wait(when:'dawn'|'night'|'hour') {
    if(this.player.dive.active)return false
    if (when==='dawn') return this.elapse(this.nightWait)
    if (when==='night') return this.elapse(DARK-this.minutes+(this.minutes>=DARK?DAY:0))
    return this.elapse(60)
  }

  take(address:Address) {
    if (this.gone(address)) return false
    this.held=address
    this.revision++
    return true
  }

  returnBook() {
    this.held=null
    this.revision++
  }

  toss() {
    if (!this.held||!this.canToss) return false
    this.discarded.push(this.held)
    this.returnBook()
    return true
  }

  gone(address:Address) {
    return this.discarded.some(a=>same(a,address))
  }

  pageFor(address:Address) {
    for (const [a,page] of this.pages) if(same(a,address))return page
    return 1
  }

  mark(address:Address,page:number) {
    for(const a of this.pages.keys()) if(same(a,address)) this.pages.delete(a)
    this.pages.set(address,page)
    if(this.pages.size>32)this.pages.delete(this.pages.keys().next().value!)
  }

  hit(d?:View):Hit|null {
    const hit=this.player.pick(d)
    // The submission box is part of the scenery. It occludes objects behind it.
    if (hit?.kind==='submit')return null
    if (hit?.kind==='book') {
      const a=hit.address
      if (this.held && same(a,this.held)) return null
      if (this.gone(a)) return null
    }
    return hit
  }

  action(hit:Hit|null) {
    if(!hit)return ''
    if(hit.kind==='book') {
      const target=this.destination
      if(target && same(target,hit.address))return 'Read located book'
      return 'Read book'
    }
    if(hit.kind==='kiosk'&&this.served>=0)return 'Collect '+ requests[this.served].toLowerCase()
    return actions[hit.kind]
  }

  waypoint():Waypoint|null {
    const target=this.destination
    if(!target || this.player.dive.active || (this.held && same(target,this.held)))return null
    const p=this.player
    const base=p.anchor.endStation?0:station(p.z)
    const dz=p.z-base
    const point=(x:number,z:number,description:string,y=1.3)=>({x,y,z:z+base,description})
    const across=target.floor.side!==p.floor.side
    const up=across?p.floor.bottom:target.floor.compare(p.floor)>0
    const lane=up?-6.84:-4.95
    if(p.flight){
      const enteredUp=p.flight===1
      const inLane=(dz<DIVIDER)===enteredUp
      if (!target.floor.equals(p.floor) && up===enteredUp) {
        if (inLane && p.x>STAIR_END-.49) return point(-9.5,lane,'Half landing',p.y+1.15)
        if (Math.abs(dz-(enteredUp?-4.94:-6.86))>.61 && p.x<STAIR_END-.35)
          return point(-9.5,enteredUp?-4.94:-6.86,'Turn on landing',p.y+1.24)
        return point(-4.75,enteredUp?-4.94:-6.86,'Finish flight',p.flight*3.84+1.12)
      }
      if(!inLane && p.x>STAIR_END-.49) return point(-9.5,dz,'Half landing',p.y+1.15)
      return point(-4.75,enteredUp?-6.86:-4.94,'Back to foyer')
    }
    if(p.x<FOYER && dz>-4) {
      const door = dz>2?BED_DOOR:BATH_DOOR
      if (dz>2 && p.x<-7.66 && Math.abs(dz-5)>.57) return point(p.x,5,'Between beds')
      if (dz>2 && p.x<-7.61) return point(-6.08,5,'Dormitory exit')
      if (dz<2 && p.x<-10.34) return point(-9.83,dz,'Washroom exit')
      return point(-4.08,door,'Foyer')
    }
    if(across && !p.floor.bottom) {
      if(p.x<.34)return point(1.43,Math.max(-6.7,Math.min(7.35,dz)),'Back to stacks')
      return point(RAIL+.3,dz,'Cross to side '+target.floor.side)
    }
    const needsStairs=across||!p.floor.equals(target.floor)
    if (needsStairs) {
      if (dz>7.59||dz< -7.56) return point(1.36,-5.16,'Rest area')
      if (p.x< -4.32 && dz>-.1) return point(-3.42,dz,'Foyer')
      if(Math.abs(dz-lane)>.53)return point(-3.45,lane,up?'Stairs up':'Stairs down')
      return point(STAIR_START-.47,lane,up?'Stairs up':'Stairs down',up?1.49:.94)
    }
    if(p.x<.34 && atStation(p.z))return point(1.43,Math.max(-6.7,Math.min(7.35,dz)),'Back to stacks')
    // A distant result may have a z coordinate beyond Number.MAX_VALUE.
    // Point to the next real station until the shelf is within one pitch.
    const direction=along(p.floor.side,target.aisle.compare(p.anchor))
    const shift=direction*p.z < -HALF_STATION ? 0 : direction
    const next=p.anchor.step(along(p.floor.side,shift)*AISLES_PER_STATION)
    if(next && direction && along(p.floor.side,target.aisle.compare(next))*direction>0) {
      return point(1.32,shift*PITCH-base,'Station '+next.stationLabel)
    }
    const shelf=spineLocation(target,p.anchor)
    const near=Math.abs(shelf.z-p.z)<1.8
    return {x:near?0:1.12,y:near?shelf.y:1.42,z:shelf.z,description:this.gone(target)?'Returns at dawn':'Located book'}
  }
}
