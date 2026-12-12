import * as T from 'three'
import type { Palette } from './materials.ts'
import { MeshWriter } from './mesh.ts'
import { AISLE_PITCH, BOOK_HEIGHT, RAIL, SLOT, along } from '../game/layout.ts'
import { difference } from '../books/coordinates.ts'
import type { Aisle } from '../books/address.ts'
import type { Player } from '../game/player.ts'
import { requests } from '../game/session.ts'

function closedBook(m:Palette) {
  const b=new MeshWriter()
  const w=.221,h=BOOK_HEIGHT,t=SLOT*.97
  b.box(0,0,0,w-.012,h-.012,t-.005,0xe4d1a5)
  b.box(-w/2+.005,0,0,.01,h,t,0x4f3426)
  m.material('looseSpine',{tex:(m.list.spine as T.ShaderMaterial).uniforms.surfaceMap.value,polish:.18})
  b.use('looseSpine').face(-w/2-.0004,0,0,t,h,'-x')
  for(const side of [1,-1]) {
    const z=side*t/2
    b.use('plain').box(0,0,z,w,h,.003,0x553629)
    b.box(-.093,0,z+side*.0017,.004,h,.001,0x35241c)
    const face=z+side*.002
    for(const sign of [1,-1]) {
      b.box(.006,.132*sign,face,.161,.0013,.0007,0xa68043)
      b.box(.006+sign*.0805,0,face,.0013,.264,.0007,0xa68043)
      for(const i of [1,-1])b.tube([.006,sign*.024,face],[.006+i*.019,0,face],.00094,0xc49c59,5,false)
    }
  }
  return b.build(m.list)
}

export class ThrownBooks extends T.Group {
  private template:T.Group
  private flights:{mesh:T.Group, anchor:Aisle, t:number, x:number, y:number, z:number, vx:number, vy:number, vz:number}[]=[]
  constructor(m:Palette) {
    super()
    this.template=closedBook(m)
  }
  get active(){return !!this.flights.length}

  toss(p:Player) {
    const d=p.facing
    const mesh=this.template.clone()
    const x=p.x+.28*d.x
    // Give even a steep downward throw enough lift to clear the pipe rail.
    const vx=Math.max(4.2,6.3*d.x)
    const vy=Math.max(1.72+Math.max(0,RAIL-x)*.35,2.52+3.05*d.y)
    this.flights.push({mesh,anchor:p.anchor,t:0,x,y:p.eye-.13,z:p.z+.28*d.z,vx,vy,vz:d.z*6.15})
    this.add(mesh)
    this.update(p,0)
  }

  reset() {
    this.clear()
    this.flights=[]
  }

  update(p:Player,dt:number) {
    for(let i=this.flights.length-1;i>=0;i--) {
      const f=this.flights[i]
      const t=f.t+=dt
      if(t>4.45) {
        this.remove(f.mesh)
        this.flights.splice(i,1)
        continue
      }
      const z=f.z+f.vz*t+along(p.floor.side,difference(f.anchor,p.anchor).units)*AISLE_PITCH
      f.mesh.position.set(f.x+f.vx*t,f.y+t*(f.vy-4.905*t),z)
      f.mesh.rotation.set(-1.24+5.2*t,-.57+2.09*t,.13-3.37*t)
    }
  }
}

function drink(b:MeshWriter,i:number) {
  const soup=i===3
  const h=soup?.072:.147,r=soup?.104:.057
  b.use('gloss').tube([0,0,0],[0,h,0],soup?.068:.039,0xece3ce,28,true,r)
  b.tube([0,h-.004,0],[0,h+.002,0],r+.002,0xfff8e8,28)
  b.tube([0,h+.002,0],[0,h+.003,0],r-.005,[0x351c0b,0x95572d,0x93c4cd,0xb66731][i],28)
  if(soup) {
    for(let k=0;k<12;k++) {
      const x=Math.sin(k*2.31)*(.02+.004*k),z=Math.cos(k*2.31)*.061
      b.rounded(x,h+.002,z,.017,.01,.013,.004,[0xdd9b44,0x668545,0xe1c79e][k%3])
    }
    b.use('metal').tube([.045,h,0],[.16,h+.049,-.044],.005,0xe4ddc5)
  } else {
    b.use('plain').tube([0,.043,0],[0,.093,0],.046,[0x884533,0x496248,0x52737a][i],28,false,.052)
    for(const y of [.045,.089])b.tube([0,y,0],[0,y+.002,0],.042+y*.122,0xcfb977,28)
  }
}

function meal(m:Palette,i:number) {
  const b=new MeshWriter()
  if(i<4)drink(b,i)
  if(i===4) {
    b.use('gloss').tube([0,.002,0],[0,.015,0],.092,0xe7e0cf,28,true,.112)
    b.use('plain').rounded(0,.059,0,.212,.097,.14,.048,0xba7136,3)
    for(const x of [-.06,0,.06]) {
      b.pipe([[x-.018,.090,-.05],[x-.008,.108,-.026],[x+.008,.108,.024],[x+.018,.09,.05]],.008,0xe0a75a)
    }
  }
  if(i===5) {
    b.use('gloss')
    const profile=[[0,.026],[.013,.045],[.053,.062],[.084,.067],[.108,.059],[.125,.041],[.127,.022],[.118,.004]]
    for(let j=1;j<profile.length;j++) {
      const [h0,r0]=profile[j-1],[h1,r1]=profile[j]
      b.tube([0,h0,0],[0,h1,0],r0,j<3?0xad3921:0xc73925,22,false,r1)
    }
    b.use('plain').tube([0,.112,0],[.014,.158,.005],.004,0x513321)
    b.rounded(-.015,.145,0,.049,.008,.023,.004,0x788443)
  }
  b.use('shadow').face(0,.002,0,.272,.19,'+y')
  return b.build(m.list)
}

export class MealTray extends T.Group {
  private items:T.Group[]
  private served=-1
  private elapsed=0
  constructor(m:Palette) {
    super()
    this.items=requests.map((_,i)=>meal(m,i))
    this.position.set(-3.686,.827,-7.13)
  }
  update(index:number,dt:number) {
    if(this.served!==index) {
      this.clear()
      this.served=index
      this.elapsed=0
      if(index>=0)this.add(this.items[index])
    }
    if(index<0)return
    this.elapsed+=dt
    const fall=Math.max(0,1-(this.elapsed/.205)**2)*.196
    this.items[index].position.y=fall
  }
}
