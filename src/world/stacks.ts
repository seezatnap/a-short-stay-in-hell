import * as T from 'three'
import { type Address, type Floor, type Side, type Aisle, same, locationCode } from '../books/address.ts'
import { BASE_Y, BAY, BOARD, BOOK_HEIGHT, CASE_HEIGHT, ROW, SLOT, localAisle, orientAisle, bayIndex, bayStart, isCase, mod, spineLocation } from '../game/layout.ts'
import { type Palette } from './materials.ts'
import { MeshWriter, type Materials } from './mesh.ts'
import { canvas, circle, codeFont, gradient, label, line, rect, rowBooks, texture, type Draw } from './paint.ts'

/** A fixed-capacity row of translated copies with one matrix upload per update. */
export class Instances extends T.Group {
  parts: T.InstancedMesh[] = []
  constructor(template: T.Group, capacity: number) {
    super()
    for (const part of template.children as T.Mesh[]) {
      const copies = new T.InstancedMesh(part.geometry,part.material,capacity)
      copies.frustumCulled = false
      copies.name = part.name
      copies.count = 0
      this.parts.push(copies)
      this.add(copies)
    }
  }
  reset() { for (const mesh of this.parts) mesh.count = 0 }
  push(matrix:T.Matrix4) {
    for (const mesh of this.parts) {
      mesh.setMatrixAt(mesh.count++,matrix)
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}

const labels:Draw = (c,w,h) => {
  const s = h/19
  for(let i=0;i<95;i++) {
    const x=(i%5)*w/5, y=(18-Math.floor(i/5))*s
    gradient(c,x,y,w/5,s,['#806138','#dfbe80','#a87d49','#c2a064'],true)
    rect(c,'#48351f',x+4,y+4,w/5-8,s-8)
    rect(c,'#ddcda6',x+7,y+7,w/5-14,s-14)
    for (const a of [x+15,x+w/5-15]) {
      circle(c,'#825e36',a,y+s/2,4)
      line(c,'#503527',1,a-3,y+s/2-1,a+3,y+s/2+1)
    }
    label(c,locationCode(i),x+w/10,y+s/2+1,44,'#251d17','center',codeFont)
  }
}

// At most four aisle centers fit in the 61-bay sign window. Repaint
// only the tile that enters the window, independent of world length.
const SIGN_COUNT = 4
const SIGN_W = 512, SIGN_H = 160
function drawAisle(c:CanvasRenderingContext2D,i:number,code:string) {
  const y=(SIGN_COUNT-1-i)*SIGN_H
  rect(c,'#383832',0,y,SIGN_W,SIGN_H)
  rect(c,'#deceaa',8,y+8,496,144)
  rect(c,'#283c35',14,y+14,484,132)
  label(c,'AISLE',134,y+80,76,'#f3e8cb')
  line(c,'#b8ad8d',2.8,233,y+38,233,y+122)
  label(c,code,352,y+80,Math.min(99,340/code.length),'#fff1cc','center',codeFont)
  for(const x of [34,478]) {
    circle(c,'#23251f',x,y+82,8)
    circle(c,'#a1967d',x,y+80,6)
  }
}

function aisleSigns(m:Materials,i:number) {
  const b=new MeshWriter()
  for(const bay of [-9,-3,3,9]) {
    b.use('plain').box(-.249,2.525,bay*BAY,.046,.31,.991,0x424338,0,['+x'])
    b.use('aisles').face(-.226,2.525,bay*BAY,.991,.31,'+x',0xffffff,[0,i/SIGN_COUNT,1,1/SIGN_COUNT])
  }
  return b.build(m)
}

export const farStacks:Draw = (c,w,h) => {
  const row = canvas(1024,512,rowBooks)
  const by=h/3.42
  function y(v:number) {return h-v*by}
  rect(c,'#ada693',0,0,w,h)
  gradient(c,0,0,w,h*.4,['#534d43','#c5bda7','#ccc2ac','#645744'],true)
  for(let i=0;i<2;i++) {
    const x=i*w/2
    const a=w/2
    rect(c,'#281e18',x,y(2.07),a,2.07*by)
    for(let r=0;r<5;r++) {
      const b=.12+r*ROW
      for(let k=0;k<5;k++) c.drawImage(row,x+6+k*(a-12)/5,y(b+BOOK_HEIGHT),(a-12)/5,BOOK_HEIGHT*by)
      gradient(c,x,y(b),a,.045*by,['#b88a57','#896648','#2c1f15'],true)
      rect(c,'#c9ae83',x+a/2-7,y(b)+.5,14,.03*by)
    }
    gradient(c,x,y(2.04),8,2*by,['#48301e','#91623e','#412d1b'])
    gradient(c,x,y(2.07),a,.11*by,['#b18d6b','#7e5d3f','#332016'],true)
  }
  gradient(c,0,0,w,h,['#fff1b83a','#54463528','#201c1c75','#54463528','#fff1b83a'])
  gradient(c,0,y(.64),w,.64*by,['#120a0100','#1b110b8a'],true)
}

/** Bevelled cloth spine. The side and page block are visible from above. */
export function singleBook() {
  const g = new MeshWriter('spine')
  const w = SLOT*.493
  const h = BOOK_HEIGHT
  const angles = [-1.18,-.52,-.20,0,.20,.52,1.18]
  const z = [1,.85,.55,0,-.55,-.85,-1]
  const x = [-.006,-.0026,-.0009,0,-.0009,-.0026,-.006]
  for(let i=0;i<z.length-1;i++) {
    g.strip([x[i],0,z[i]*w],[x[i+1],0,z[i+1]*w],h,
      [Math.cos(angles[i]),0,-Math.sin(angles[i])],[Math.cos(angles[i+1]),0,-Math.sin(angles[i+1])],
      (1-z[i])*.5,(1-z[i+1])*.5)
  }
  g.face(-.116,h*.5,w,.22,h,'+z',0xa59684,[.02,0,.37,1])
  g.face(-.116,h*.5,-w,.22,h,'-z',0xa59684,[.02,0,.37,1])
  g.use('plain')
  g.face(-.112,h-.003,0,.209,w*1.77,'+y',0x706451)
  g.face(-.112,.002,0,.209,w*1.77,'-y',0x665842)
  g.face(-.006,h-.001,0,.011,w*1.94,'+y',0x432f24)
  for (const sign of [-1,1]) g.face(-.116,h,.92*w*sign,.22,.0025,'+y',0x39291d)
  return g
}

// Each strip follows a single open profile. The bevel is real geometry.
// Carry the grain around the bends at a constant physical scale.
function carcass() {
  const b = new MeshWriter('wood')
  const w = BAY
  function profile(points:number[][], length:number, start:number, z?:number) {
    let v=start
    for(let i=1;i<points.length;i++) {
      const [x0,y0]=points[i-1], [x1,y1,c]=points[i]
      const dx=x1-x0,dy=y1-y0
      const x=(x0+x1)/2, y=(y0+y1)/2
      const dv=Math.hypot(dx,dy)/.82
      const uv:[number,number,number,number]=[start,v,length/3.28,dv]
      if(z===undefined)b.plane([x,y,0],[0,0,-length],[dx,dy,0],c,uv)
      else b.plane([x,.08+length/2,z+y],[0,length,0],[dx,0,dy],c,uv)
      v+=dv
    }
  }
  profile([[-.30,0],[.003,0,0x846551],[.003,.082,0x957867]],w,.04)
  profile([[-.30,1.944],[.034,1.944,0x8c6c56],[.043,1.957,0xb09474],[.043,2.037,0xe3d3bc],
    [.057,2.045,0xc09b73],[.057,2.059,0xffedd0],[.068,2.063,0xe9cca8],
    [.068,CASE_HEIGHT,0xfff4e3],[-.30,CASE_HEIGHT,0xdacbb6]],w,.26)
  for(let row=0;row<5;row++) {
    const y=BASE_Y+row*ROW
    profile([[-.30,y-.04],[.04,y-.04,0xab9175],[.046,y-.034,0xc69b74],
      [.046,y-.004,0xffefd6],[.042,y,0xfff6e8],[-.30,y,0xdfccb0]],w-2*BOARD,.16+row*.172)
  }
  const h=BOARD/2
  for(const side of [-1,1]) {
    profile([[-.30,-h],[.05,-h,0xd3bd9b],[.056,-h+.006,0xecceab],[.056,h-.006,0xeddabb],
      [.05,h,0xc3a58b],[-.30,h,0xd3bd9b]],1.864,side*.31,side*(BAY/2-h))
  }
  b.use('plain').face(-.265,1,0,w,2,'+x',0x100b09)
  b.use('plaster').face(-.27,2.69,0,w,1.48,'+x',0xfff5e0,[0,0,2,1])
  b.use('plain').box(-.251,2.18,0,.034,.051,w,0x9d917d)
  return b
}

function farRow() {
  const b = new MeshWriter('rows')
  for (let row=0;row<5;row++) {
    b.face(-.0008,BASE_Y+row*ROW+BOOK_HEIGHT/2,0,BAY-BOARD*2,BOOK_HEIGHT,'+x',0xffffff,[0,0,5,1])
  }
  return b
}

function plates(m:Materials, bay:number) {
  const b = new MeshWriter('plates')
  for (let row=0;row<5;row++) {
    b.face(.048,BASE_Y+row*ROW-.02,0,.095,.039,'+x',0xffffff,[row/5,bay/19,.2,1/19])
  }
  return b.build(m)
}

const count = 95*5
const tmp = new T.Matrix4()
const unit = new T.Vector3(1,1,1)
const hidden = new T.Matrix4().makeScale(0,0,0)

class NearBay extends T.Group {
  list: T.InstancedMesh[] = []
  index = -9999
  constructor(template:T.Group) {
    super()
    for(const mesh of template.children as T.Mesh[]) {
      const batch = new T.InstancedMesh(mesh.geometry,mesh.material,count)
      this.list.push(batch)
      this.add(batch)
    }
    for(let i=0;i<count;i++) this.translateBook(i,0)
    for(const batch of this.list) {
      batch.boundingSphere=new T.Sphere(new T.Vector3(-.125,1,0),2.12)
    }
  }
  translateBook(i:number, offset:number) {
    const x = offset - .002*(1+Math.sin(i*137.5))
    const y = BASE_Y+Math.floor(i/95)*ROW
    const z = -BAY/2+BOARD+(i%95+.5)*SLOT
    const matrix = offset <= -.2 ? hidden : tmp.makeTranslation(x,y,z).scale(unit)
    for (const mesh of this.list) {
      mesh.setMatrixAt(i,matrix)
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}

export class Stacks extends T.Group {
  frames: Instances
  farBooks: Instances
  near: NearBay[] = []
  plates: T.Group[]
  signs: T.Group[]
  private signTexture = texture(SIGN_W,SIGN_H*SIGN_COUNT,()=>{},8,false)
  private codes: string[] = []
  private side?: Side
  private anchor?: Aisle
  center = -10000
  private lastFocus: Address | null = null
  private focus: { bay: NearBay, i: number, x: number } | null = null
  private missing: {bay:NearBay,i:number}[] = []
  private revision = -1

  constructor(m:Palette) {
    super()
    m.material('plates',{tex:texture(640,19*56,labels,4,false),polish:.17})
    m.material('aisles',{tex:this.signTexture,emissive:.15})
    this.signs=Array.from({length:SIGN_COUNT},(_,i)=>aisleSigns(m.list,i))
    this.add(...this.signs)
    this.frames = new Instances(carcass().build(m.list),110)
    this.farBooks = new Instances(farRow().build(m.list),110)
    this.add(this.frames,this.farBooks)
    const book = singleBook().build(m.list)
    for(let i=0;i<7;i++) {
      const bay = new NearBay(book)
      this.near.push(bay)
      this.add(bay)
    }
    this.plates = Array.from({length:19},(_,i)=>plates(m.list,i))
    this.add(...this.plates)
  }

  private bind(a:Address) {
    const i = bayIndex(spineLocation(a,this.anchor).z)
    const bay = this.near.find(b=>b.index===i)
    if (bay) return {bay,i:(a.shelf%5)*95+a.slot}
  }

  update(z:number,floor:Floor,anchor:Aisle,aim:Address|null,removed:Address[],revision:number,dt:number) {
    const index = bayIndex(z)
    const change = this.center !== index || this.anchor !== anchor || this.side !== floor.side
    const reset = change || this.revision !== revision
    const tracking=aim && this.lastFocus && same(aim,this.lastFocus)
    // The same book can move to a new instance when the origin shifts.
    const pull=tracking && this.focus ? this.focus.x : 0
    if (reset || !tracking) {
      if(this.focus) this.focus.bay.translateBook(this.focus.i,0)
      this.focus = this.lastFocus = null
    }
    if (change) {
      this.center = index
      this.anchor = anchor
      this.side = floor.side
      // Keep the float32 instance translations local to the current bay.
      this.position.z = bayStart(index)+BAY/2
      this.frames.reset()
      this.farBooks.reset()
      for (const p of this.plates) p.visible = false
      for (const label of this.signs) label.visible = false
      for (const bay of this.near) {
        bay.visible = false
        bay.index = -9999
      }
      for(let i=index-49; i<=index+49; i++) {
        if (!isCase(i)) continue
        const origin = (i-index)*BAY
        const delta = Math.abs(i-index)
        this.frames.push(tmp.makeTranslation(0,0,origin))
        if(delta<=3) {
          const bay = this.near[mod(i,this.near.length)]
          bay.position.z = origin
          bay.index = i
          bay.visible = true
        } else this.farBooks.push(tmp)
        if(mod(i,100)%19===9 && delta<31) {
          const local=localAisle(this.position.z+origin)
          const aisle=anchor.step(orientAisle(floor.side,local))
          if(!aisle)continue
          const tile=mod(local,SIGN_COUNT)
          const label=this.signs[tile]
          if(this.codes[tile]!==aisle.label) {
            this.codes[tile]=aisle.label
            drawAisle(this.signTexture.image.getContext('2d')!,tile,aisle.label)
            this.signTexture.needsUpdate=true
          }
          label.visible=true
          label.position.z=origin
        }
        if(delta<=7) {
          const plate = this.plates[mod(i,100)%19]
          plate.visible = true
          plate.position.z = origin
        }
      }
    }
    if (reset) {
      this.revision = revision
      for (const missing of this.missing) missing.bay.translateBook(missing.i,0)
      this.missing.length = 0
      for (const a of removed) {
        if (!a.floor.equals(floor)) continue
        const address = this.bind(a)
        if (address) {
          this.missing.push(address)
          address.bay.translateBook(address.i,-1)
        }
      }
    }
    if(aim && !this.focus) {
      const address = this.bind(aim)
      if (address) {
        this.lastFocus = aim
        this.focus = {...address,x:pull}
        if(pull) address.bay.translateBook(address.i,pull)
      }
    }
    if (this.focus && this.focus.x<.0699) {
      const f = this.focus
      f.x += (.07-f.x)*Math.min(1,dt*22)
      f.bay.translateBook(f.i,f.x)
    }
  }
}
