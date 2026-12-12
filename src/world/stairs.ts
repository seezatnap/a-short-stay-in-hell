import * as T from 'three'
import { DIVIDER, LEVEL, STAIR_BACK, STAIR_END, STAIR_START, STAIR_WIDTH, STEP_COUNT } from '../game/layout.ts'
import { type Floor } from '../books/address.ts'
import { type Palette } from './materials.ts'
import { MeshWriter } from './mesh.ts'
import { panel } from './signs.ts'

const H = LEVEL/2
const width=STAIR_WIDTH
const start=STAIR_START
const end=STAIR_END
const back=STAIR_BACK
const span=(start-end)/STEP_COUNT
const rise=H/STEP_COUNT
const red=0xa64d3a

function stairs() {
  const b = new MeshWriter()
  const length = start-back
  // This module spans from one entrance to the entrance above it.
  for(const dir of [-1,1]) {
    const z = DIVIDER+dir*width/2
    b.use('concrete').box((start+back)/2,LEVEL/2,DIVIDER+dir*(width+.05),length,LEVEL,.10,0xe8e7df,.58)
    for (let i=0;i<STEP_COUNT;i++) {
      const y=dir===-1?(i+1)*rise:LEVEL-i*rise
      const x=start-(i+.5)*span
      b.use('concrete').box(x,y-rise/2-.064,z,span+.0001,rise+.093,width,0xb8b8ae,1.6)
      b.use('plain').box(x,y-.011,z,span-.0005,.022,width-.01,0x898983)
      const edge=x-dir*(span/2-.027)
      b.use('metal').box(edge,y+.002,z,.067,.012,width-.03,0xb3aa88)
      b.use('plain').box(edge,y+.009,z,.032,.004,width-.04,0x373b35)
      b.face(x-dir*(span/2+.001),y-.037,z,width-.018,.058,dir<0?'+x':'-x',0x544e42)
      b.box(x,y+.037,DIVIDER+dir*(width-.017),span,.075,.036,0x47483f)
    }
    b.use('concrete').plane([(start+end)/2,H+dir*H*.5-.28,z],
      [0,0,-width],[start-end,dir*H,0],0x9d9587,[0,0,1,2])
    // Continuous handrails along both edges, bolted into each flight.
    for (const side of [-1,1]) {
      const railZ = z+(width/2-.086)*side
      const y0 = H+dir*H+.99
      const y1 = H+.99
      const x0 = start+.105, x1 = end-.12
      b.use('rail').pipe([[x0,.3+y0-.99,railZ],[x0,y0-.088,railZ],[x0-.024,y0-.026,railZ],
        [x0-.087,y0,railZ],[start,y0,railZ],[end,y1,railZ],[x1+.07,y1,railZ],
        [x1+.016,y1-.025,railZ],[x1,y1-.088,railZ],[x1,H+.03,railZ]],.036,red,12)
      b.tube([x0,y0-.5,railZ],[x1,y1-.5,railZ],.024,red,10)
      for(const f of [0,.25,.5,.75,1]) {
        const x = start-(start-end)*f
        const y = y0+(y1-y0)*f
        b.tube([x,y-1.04,railZ],[x,y,railZ],.027,red,10,false)
      }
    }
  }
  const size = end-back
  b.use('concrete').box((back+end)/2,H-.14,DIVIDER,size,.28,width*2,0xa8acac,1)
  b.use('tile').face((back+end)/2,H+.001,DIVIDER,size,width*2,'+y',0x9d9b89,[0,0,1,2])
  b.use('plaster').face(back,LEVEL/2,DIVIDER,width*2,LEVEL,'+x',0xd8d6c9,[0,0,2,2])
  b.face(back+.002,H+.6,DIVIDER,width*2,1.2,'+x',0x77928b,[0,0,2,1])
  b.use('plain').box(back+.023,H+1.2,DIVIDER,.04,.055,width*2,0x4c554e)
  b.box(back+.026,H+.07,DIVIDER,.052,.14,width*2,0x47483f)
  b.box(back+.042,H+1.76,DIVIDER,.08,.28,1.22,0x343732)
  panel(b,'next',back+.083,H+1.76,DIVIDER,1.205,.26,'+x')
  b.use('metal').box(back+.068,H+2.45,DIVIDER,.133,.24,1.35,0x746b5a)
  b.use('light').box(back+.125,H+2.45,DIVIDER,.092,.16,1.28,0xf7e5be)
  b.use('glow').face(back+.18,H+2.45,DIVIDER,2.6,1.29,'+x')
  return b
}

export class Stairwell extends T.Group {
  levels:T.Group[]=[]
  bottomBarrier:T.Group
  topBarrier:T.Group
  constructor(m:Palette) {
    super()
    const template=stairs().build(m.list)
    for(let i=-2;i<=1;i++) {
      const layer=template.clone()
      layer.position.y=i*LEVEL
      this.levels.push(layer)
      this.add(layer)
    }
    const barrier = new MeshWriter('concrete')
    barrier.box(start-.08,1.69,0,.16,3.38,width)
    panel(barrier,'end',start+.004,1.6,0,1.02,.29,'+x')
    this.bottomBarrier=barrier.build(m.list)
    this.bottomBarrier.position.z = DIVIDER + width/2
    this.topBarrier = this.bottomBarrier.clone()
    this.topBarrier.position.z = DIVIDER - width/2
    this.add(this.bottomBarrier,this.topBarrier)
  }

  update(f:Floor,flight:number) {
    this.bottomBarrier.visible=f.bottom
    this.topBarrier.visible=f.top
    this.levels[0].visible=flight===-1
    this.levels[3].visible=true
  }
}
