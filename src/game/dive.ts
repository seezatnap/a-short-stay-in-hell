import { EYES, GAP, LEVEL, LOOP, RAIL, SPAN, WIDTH, clamp, mod } from './layout.ts'
import { floorDifference } from './distance.ts'
import type { Player } from './player.ts'
import type { Session } from './session.ts'

export const TERMINAL = 55 // metres per second
export const CATCH_CHANCE = 1 / 4
const GRAVITY = 9.81
const REACH = 1.25
const VAULT = .58
const WAKE = 1.85
const BLACKOUT = 3.65
export const LANDING_X = WIDTH - 1.36
const wrap = (z:number) => mod(z + LOOP/2, LOOP) - LOOP/2
const smooth = (t:number) => {
  t=clamp(t,0,1)
  return t*t*(3-2*t)
}
const mix = (a:number,b:number,t:number) => a+(b-a)*t

type Phase = 'ground'|'vault'|'falling'|'caught'|'dead'|'waking'

/** Analytic integration of gravity with quadratic drag. The log form of
 * log(cosh(t)) remains finite even for a fall lasting several days. */
export function descent(seconds:number) {
  const t=GRAVITY*seconds/TERMINAL
  return {
    speed:TERMINAL*Math.tanh(t),
    metres:TERMINAL**2/GRAVITY*(t+Math.log1p(Math.exp(-2*t))-Math.LN2)
  }
}

export class Dive {
  private p:Player
  phase:Phase='ground'
  age=0
  roll=0
  speed=0
  metres=0
  floors=0
  private vx=0
  private vz=0
  private fromX=0
  private fromY=0
  private fromPitch=0
  private fromYaw=0
  private fromRoll=0
  private toYaw=0
  private impactMetres=0
  private dawnMetres:number|null=null

  constructor(player:Player) { this.p=player }

  get active() { return this.phase!=='ground' }
  get flying() { return this.phase==='vault'||this.phase==='falling' }
  get incapacitated() { return this.active&&!this.flying }
  get outside() {
    return this.phase==='falling'||this.phase==='dead'||(this.phase==='waking' && this.dawnMetres!==null)
  }
  get canJump() {
    const p=this.p
    return !this.active && !p.flight && !p.floor.bottom && p.x>=RAIL-REACH && Math.sin(p.yaw)>.22
  }
  get opposite() { return this.p.x>WIDTH+GAP/2 }
  get edge() { return Math.max(0,Math.min(this.p.x-WIDTH,WIDTH+GAP-this.p.x)) }
  get canGrab() {
    const f=this.p.floor
    return this.phase==='falling' && this.edge<=REACH && !(this.opposite && f.top && f.side==='B')
  }
  get targetSide() {
    const side=this.p.floor.side
    return this.opposite?(side==='A'?'B':'A'):side
  }
  get fade() {
    if(this.phase==='waking')return 1-smooth((this.age-.14)/1.38)
    return this.incapacitated?smooth((this.age-2.04)/1.39):0
  }
  get blood() {
    if(this.phase==='dead')return 1
    return this.phase==='caught'?smooth((this.age-.26)/.21):0
  }
  get pool() { return this.phase==='caught'?smooth((this.age-.54)/.82):0 }

  jump() {
    if(!this.canJump)return false
    const p=this.p
    this.phase='vault'
    this.age=this.roll=this.metres=this.floors=this.speed=0
    this.dawnMetres=null
    this.fromX=p.x
    p.bob=p.velocity=0
    this.vx=4.3
    this.vz=-Math.cos(p.yaw)*3
    return true
  }

  /** Rebase to the other gallery's local coordinates, preserving the view. */
  private cross() {
    const p=this.p
    p.floor=p.floor.opposite()!
    p.x=SPAN-p.x
    p.z=wrap(-p.z)
    p.yaw=(p.yaw+Math.PI)%(2*Math.PI)
  }

  grab(roll?:number) {
    if(!this.canGrab)return false
    const p=this.p
    this.age=0
    this.fromPitch=p.pitch
    this.fromRoll=this.roll
    if((roll??Math.random())<CATCH_CHANCE) {
      this.phase='caught'
      if(this.opposite)this.cross()
      this.dawnMetres=null
      this.speed=0
      this.fromX=p.x
      this.fromY=p.y
      this.fromYaw=p.yaw
      const aim=Math.cos(p.yaw)>=0?.15:Math.PI-.15
      this.toYaw=p.yaw+Math.atan2(Math.sin(aim-p.yaw),Math.cos(aim-p.yaw))
    } else {
      this.phase='dead'
      this.speed=TERMINAL
      this.impactMetres=this.metres
    }
    return true
  }

  // Keep the camera within half a level of zero, even after millions of floors.
  private descend(metres:number) {
    const p=this.p
    const next=Math.round(metres/LEVEL)
    const drop=next-this.floors
    if(drop && !p.floor.bottom) {
      const floor=p.floor.step(-drop)
      this.floors+=floor.bottom?Math.round(floorDifference(p.floor,floor).levels):drop
      p.floor=floor
    }
    this.metres=metres
    // At the finite lower bound the last address stays catchable. Keep
    // moving through the shaft without inventing negative addresses.
    p.y=next*LEVEL-metres
  }

  private steer(dt:number,forward:number,right:number) {
    const p=this.p,s=Math.sin(p.yaw),c=Math.cos(p.yaw)
    const speed=10/Math.max(1,Math.hypot(forward,right))
    const vx=(forward*s+right*c)*speed, vz=(right*s-forward*c)*speed
    // Integrate the turn into the wind, including the coast after key-up.
    const k=1-Math.exp(-dt*3.5)
    p.x+=vx*dt+(this.vx-vx)*k/3.5
    p.z=wrap(p.z+vz*dt+(this.vz-vz)*k/3.5)
    this.vx=mix(this.vx,vx,k)
    this.vz=mix(this.vz,vz,k)
    if(this.edge<.39) {
      p.x=clamp(p.x,WIDTH+.39,WIDTH+GAP-.39)
      this.vx=0
    }
    this.roll=mix(this.roll,-.112*right*p.motion,k)
  }

  private land() {
    const p=this.p,t=this.age
    // Clear the rail before dropping onto the carpet. Keep the eye just
    // above the floor so the pool and the aisle share the sideways view.
    p.x=mix(this.fromX,LANDING_X,smooth((t-.14)/.44))
    p.y=mix(mix(this.fromY,.47,smooth(t/.16)),.17-EYES,smooth((t-.3)/.32))
    p.yaw=mix(this.fromYaw,this.toYaw,smooth(t/.62))
    p.pitch=mix(this.fromPitch,-.207,smooth(t/.67))
    this.roll=mix(this.fromRoll,-1.52,smooth((t-.24)/.49))
    if(p.motion)p.y+=.053*Math.sin(Math.max(0,t-.62)*23)*Math.exp(-Math.max(0,t-.62)*10)
  }

  private recover(s:Session) {
    const p=this.p
    if(this.phase==='dead') {
      // Preserve the shaft coordinates and heading. Only a catch changes
      // galleries. Horizontal drift has died away during the night.
      this.dawnMetres=this.impactMetres+TERMINAL*s.untilTomorrow*60
      this.vx=this.vz=0
      this.speed=TERMINAL
      p.pitch=this.fromPitch
    } else {
      p.y=0
      p.pitch=-.078
    }
    s.elapse(s.untilTomorrow)
    this.phase='waking'
    this.age=this.roll=p.bob=0
  }

  update(s:Session,dt:number,forward:number,right:number) {
    const p=this.p
    // Walking uses a sped-up clock. Flight uses seconds for both travel
    // and time of day so distance and terminal velocity use the same units.
    if(this.flying)s.elapse(dt/60)
    if(this.phase==='vault') {
      const step=Math.min(dt,VAULT-this.age)
      this.age+=step
      dt-=step
      const t=this.age/VAULT
      p.x=mix(this.fromX,WIDTH+1.47,smooth(t))
      p.y=2.64*t*(1-t)
      p.z=wrap(p.z+this.vz*step)
      p.pitch=mix(p.pitch,-.94,1-Math.exp(-step*3.7))
      if(this.age<VAULT)return
      this.phase='falling'
      this.age=0
    }
    if(this.phase==='falling') {
      this.age+=dt
      this.steer(dt,forward,right)
      if(this.dawnMetres!==null) {
        this.descend(this.dawnMetres+TERMINAL*this.age)
        return
      }
      const fall=descent(this.age)
      this.speed=fall.speed
      this.descend(fall.metres)
      if(p.floor.bottom) {
        this.impactMetres=this.metres
        this.phase='dead'
        this.age=0
        this.fromPitch=p.pitch
        this.fromRoll=this.roll
      }
      return
    }
    if(this.phase==='dead'||this.phase==='caught') {
      this.age+=dt
      if(this.phase==='caught')this.land()
      else {
        this.descend(this.impactMetres+TERMINAL*Math.min(this.age,BLACKOUT))
        p.pitch=mix(this.fromPitch,-1.34,smooth(this.age/.69))
        this.roll=mix(this.fromRoll,this.opposite?1.12:-1.12,smooth(this.age/1.45))*p.motion
      }
      if(this.age<BLACKOUT)return
      dt=this.age-BLACKOUT
      this.recover(s)
    }
    if(this.phase==='waking') {
      this.age+=dt
      // Show the final seconds of the overnight drop during the fade-in.
      // Control returns at exactly 06:00 with that full distance counted once.
      if(this.dawnMetres!==null)this.descend(this.dawnMetres-TERMINAL*Math.max(0,WAKE-this.age))
      if(this.age>=WAKE) {
        this.phase=this.dawnMetres===null?'ground':'falling'
        this.age=0
      }
    }
  }
}
