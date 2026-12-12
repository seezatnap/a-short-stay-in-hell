import * as T from 'three'
import { BACK_WALL, FOYER, clamp } from '../game/layout.ts'

type Fixture='drink'|'sink'|'shower'

// Reuse a single line buffer for the short runs of water. All trajectories
// are local to the selected faucet or individual holes in a shower head.
export class Water extends T.LineSegments<T.BufferGeometry,T.LineBasicMaterial> {
  private age=0
  private kind:Fixture='drink'
  private vertices:T.BufferAttribute
  private flow=1.12
  constructor() {
    const g=new T.BufferGeometry()
    const vertices=new T.BufferAttribute(new Float32Array(36*22*6),3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',vertices)
    super(g,new T.LineBasicMaterial({transparent:true,depthWrite:false,color:0xcdebef,opacity:.64}))
    this.vertices=vertices
    this.visible=false
    this.frustumCulled=false
    this.layers.enable(1)
  }

  start(kind:Fixture,x:number,z:number) {
    this.kind=kind
    this.age=0
    this.visible=true
    if(kind==='drink') {
      const right=z>1.02
      this.position.set(FOYER+.275,(right?.88:1.026)+.104,1.02+(right?.348:-.348)+.129)
    } else if(kind==='sink') {
      this.position.set(-6.07-1.035*clamp(Math.round((-6.07-x)/1.035),0,3),1.065,-3.632)
    } else {
      this.position.set(BACK_WALL+.544,2.002,-2.93+1.94*clamp(Math.round((z+2.93)/1.94),0,2))
    }
  }

  step(dt:number,light:boolean) {
    if(!this.visible)return
    const shower=this.kind==='shower'
    const drink=this.kind==='drink'
    const duration=shower?.49:drink?.355:.17
    this.age+=dt
    if(this.age>this.flow+duration) {
      this.visible=false
      return
    }
    this.material.opacity=(light?1:.17)*(shower?.46:.66)
    const count=shower?36:7
    let k=0
    const n=shower?22:16
    for(let i=0;i<count;i++) {
      const r=shower?(i<6?1:i<18?2:3):1
      const theta=i*Math.PI/(shower?r*3:3.5)
      const dx=Math.cos(theta)*r*(shower?.02:.004)
      const dz=Math.sin(theta)*r*(shower?.028:.004)
      const vx=shower?1.48+dx*8:drink?-.149+dx:.011
      const vy=shower?-1.73:drink?1.337:-.975
      const vz=shower?dz*8:drink?-.454+dz:-.008
      const phase=(this.age/duration+i*.61803)*n
      const start=Math.max(0,this.age-this.flow)
      const end=Math.min(this.age,duration)
      for(let j=0;j<n;j++) {
        const t0=(j+phase%1)*duration/n
        const t1=t0+duration/n*(shower?.46:1.05)
        if(t0>end || t1<start)continue
        for(const t of [Math.max(start,t0),Math.min(end,t1)]) {
          this.vertices.setXYZ(k++,dx+vx*t,(shower?dx:0)+t*(vy-4.905*t),dz+vz*t)
        }
      }
    }
    this.geometry.setDrawRange(0,k)
    this.vertices.needsUpdate=true
  }
}
