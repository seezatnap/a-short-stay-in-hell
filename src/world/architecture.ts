import * as T from 'three'
import { CEILING, LEVEL, RAIL, SPAN, WIDTH } from '../game/layout.ts'
import type { Dive } from '../game/dive.ts'
import { Instances, farStacks } from './stacks.ts'
import { type Palette } from './materials.ts'
import { MeshWriter, type Point } from './mesh.ts'
import { gradient, grain, line, rect, texture } from './paint.ts'

const FAR_RAIL = SPAN - RAIL
const FAR_SPINE = SPAN
const SKY_LENGTH = 358.4

/** Repeat a gallery on both walls, reserving the walkable level for the
 * detailed scene unless the player is out in the shaft. */
export class GalleryLevels extends T.Group {
  private home:Instances
  private landing:Instances
  constructor(template:T.Group,opposite=false) {
    super()
    const far=new Instances(template,85)
    this.home=new Instances(template,84)
    this.landing=new Instances(template,1)
    const local=new T.Matrix4()
    const across=new T.Matrix4().makeRotationY(Math.PI)
    for(let i=-42;i<=42;i++) {
      local.setPosition(0,i*LEVEL,0)
      across.setPosition(SPAN,i*LEVEL,0)
      far.push(opposite?local:across)
      const layer=i===0?this.landing:this.home
      layer.push(opposite?across:local)
    }
    this.add(far,this.home,this.landing)
  }
  update(dive:Dive) {
    this.home.visible=dive.active
    this.landing.visible=dive.outside
  }
}

/** The opposing balconies are actual layered geometry. Long, repeated planes
 * are cheap and preserve parallax even at steep views into the chasm. */
export class Abyss extends T.Group {
  levels:GalleryLevels
  constructor(p:Palette) {
    super()
    const sky = new T.SphereGeometry(187,32,16).scale(-1,1,1)
    sky.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(sky.attributes.position.count*3).fill(1),3))
    const shell = new T.Mesh(sky,p.list.far)
    shell.renderOrder = 10
    this.add(shell)
    p.material('farStacks' ,{tex:texture(1024,512,farStacks,4),far:true})
    p.material('farCeiling',{tex:texture(512,512,(c,w,h)=>{
      rect(c,'#736f65',0,0,w,h)
      gradient(c,0,0,w,h,['#383730','#7b786e','#8f8978','#757065'])
      gradient(c,0,0,w,h,['#2b241c99','#ffecd018','#fff4ca8a','#ffecd018','#2b241c99'],true)
      for(let i=0;i<=8;i++) {
        line(c,'#241d1440',2,0,i*64,w,i*64)
        line(c,'#241d1440',2,i*64,0,i*64,w)
      }
      grain(c,w,h,.16)
    }),far:true})
    p.material('farGlow',{tex:texture(512,256,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
      g.addColorStop(0,'rgba(255,231,172,.74)')
      g.addColorStop(.36,'rgba(255,218,127,.31)')
      g.addColorStop(1,'rgba(255,210,150,0)')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },1,false),far:true,blend:'add',opacity:.42})

    const b=new MeshWriter('far')
    const edge = SPAN-WIDTH-.023
    const width = FAR_SPINE+.27-edge
    const len=SKY_LENGTH
    const x0 = edge+width/2
    b.use('farCeiling').face(x0,CEILING,0,width,len,'-y',0xfffdfa,[0,.5,1,56])
    b.use('farConcrete').face(edge,-.21,0,len,.42,'-x',0xc9c4bb,[0,0,112,1])
    b.use('carpet').face(x0,0,0,width,len,'+y',0xffffff,[0,0,width/3.2,112])
    b.use('far')
    b.face(edge-.006,-.005,0,len,.076,'-x',0x64594c)
    b.face(edge-.01,-.35,0,len,.09,'-x',0x61594d)
    b.face(edge-.012,-.394,0,len,.03,'-x',0x342c23)
    b.face(edge-.006,-.063,0,len,.028,'-x',0xccc1a2)
    b.face(edge+.08,CEILING-.005,0,.19,len,'-y',0x655f55)
    for(const [height,radius] of [[1.165,.054],[.68,.037],[.214,.031]])
      b.use('rail').tube([FAR_RAIL,height,-len/2],[FAR_RAIL,height,len/2],radius,railColor,12,false)
    for(let i=-112;i<=112;i++) {
      const z=i*1.60
      b.use('rail').box(FAR_RAIL,.578,z,.078,1.156,.078,railColor,0,['+x','+y','-y'])
      if (i%4!==0) continue
      b.use('far')
      const lx=FAR_SPINE-1.64
      b.face(lx,3.21,z,.33,2,'-y',0xfff6cc)
      b.face(lx-.17,3.265,z,2.02,.11,'-x',0xfffbdc)
      b.face(lx-.173,3.34,z,2.08,.045,'-x',0x4b473f)
      b.use('farGlow').face(lx-.2,3.04,z,4.86,1.72,'-x')
      b.use('far')
      if(i%8===0) {
        b.face(FAR_SPINE-1.84,3.235,z+3.2,3.6,.32,'+z',0x7d7667)
        b.face(FAR_SPINE-1.84,3.235,z+3.01,3.6,.32,'-z',0x7d7667)
        b.face(FAR_SPINE-1.84,3.075,z+3.1,3.6,.2,'-y',0x716757)
      }
    }
    this.levels=new GalleryLevels(b.build(p.list),true)
    this.add(this.levels)
  }
}

const railColor=0x9f4e40
const jointColor=0x914639

function guardrail(b:MeshWriter,center:number,detail:boolean) {
  const x=RAIL, t=1.165
  const z0=center-6.4+.09, z1=center+6.4-.09, r=.235
  const sides=detail?16:8
  const points:Point[] = [[x,.03,z0]]
  for(let i=0; i<=6; i++) {
    const a=i*Math.PI/12
    points.push([x,t-r+Math.sin(a)*r,z0+r-Math.cos(a)*r])
  }
  for(let i=0; i<=6; i++) {
    const a=i*Math.PI/12
    points.push([x,t-r+Math.cos(a)*r,z1-r+Math.sin(a)*r])
  }
  points.push([x,.03,z1])
  b.use('rail').pipe(points,.054,railColor,sides,false)
  for (const y of [.68,.214]) b.tube([x,y,z0],[x,y,z1],y>.5?.037:.031,railColor,sides,false)
  for(let i=0;i<=8;i++) {
    const z = i===0 ? z0 : i===8 ? z1 : center-6.4+i*1.6
    const end = i===0||i===8
    if(!end) b.tube([x,.03,z],[x,t,z],.043,railColor,sides,false)
    b.tube([x,.01,z],[x,.044,z],.089,jointColor,sides)
    if (!detail) continue
    b.tube([x,.044,z],[x,.097,z],.058,jointColor,sides,true,.052)
    b.tube([x,.004,z],[x,.013,z],.094,0x4c3e33,sides)
    if (!end) {
      b.tube([x,t,z-.066],[x,t,z+.066],.058,jointColor,sides)
      b.tube([x,t-.081,z],[x,t-.026,z],.049,jointColor,sides)
      for(const y of [.68,.214]) b.tube([x,y-.054,z],[x,y+.054,z],.048,jointColor,12)
    }
    for(let j=0;j<4;j++) {
      const px = x+(j<2?-.052:.052), pz=z+(j%2?-.052:.052)
      b.tube([px,.044,pz],[px,.055,pz],.0105,0x47392b,6)
    }
  }
}

export function fluorescent(b:MeshWriter,x:number,ceiling:number,z:number,length=1.96) {
  b.use('metal').box(x,ceiling-.041,z,.335,.082,length+.09,0x847e70)
  b.use('plain').box(x,ceiling-.092,z,.343,.07,length+.10,0xe3dfce)
  b.box(x,ceiling-.132,z,.375,.024,length+.1,0x9b9787)
  b.face(x,ceiling-.145,z,.352,length+.075,'-y',0xf0ead5)
  b.box(x,ceiling-.17,z,.025,.056,length+.016,0xdedacd)
  for(const side of [-1,1]) {
    b.box(x,ceiling-.168,z+side*(length/2+.023),.367,.096,.05,0xc1bdaf)
    b.use('light').tube([x+side*.083,ceiling-.179,z-length/2],[x+side*.083,ceiling-.179,z+length/2],.034,0xfff5cf,10,false)
    b.face(x+side*.083,ceiling-.148,z,.135,length-.02,'-y',0xd2c399)
    b.use('plain').box(x+side*.179,ceiling-.147,z,.011,.06,length,0xc2bda8)
  }
  b.use('glow').face(x,ceiling-.22,z,2.22,length*2.25,'-y')
  b.face(x,ceiling-.24,z,1.8,1.03,'+z')
  b.face(x,ceiling-.24,z,1.8,1.03,'-z')
}

function slab(m:Palette) {
  const b=new MeshWriter('carpet')
  const length=358.4
  const edge=WIDTH+.023
  const wall=-.27
  const span=edge-wall
  const center=(edge+wall)/2
  b.face(center,0,0,span,length,'+y',0xffffff,[0,0,span/3.2,112])
  b.use('ceiling').face(center,CEILING,0,span,length,'-y',0xfff9ee,[0,0,span/.8,448])
  b.use('concrete').box(edge-.096,3.278,0,.195,.286,length,0xd2ccc2,.62)
  b.box(edge-.054,.032,0,.11,.064,length,0xc9c1ad,1)
  b.use('metal').box(edge-.12,.008,0,.045,.016,length,0x968374)
  b.use('plain').box(edge-.198,3.151,0,.016,.025,length,0x746558)
  for (let j=0;j<3;j++) {
    const x=.108+j*.079
    for(let i=-14;i<14;i++) b.use('metal').tube([x,3.295,i*12.8],[x,3.295,(i+1)*12.8],j===0?.045:.027,0x9a9485,10,false)
  }
  return b.build(m.list)
}

function unit(m:Palette,detail:boolean) {
  const b=new MeshWriter()
  guardrail(b,0,detail)
  for (const z of [-6.4,0]) {
    fluorescent(b,1.64,CEILING,z)
    b.use('plain').box(.185,3.224,z,.425,.035,.043,0x746e64)
    b.box(.376,3.315,z,.022,.196,.043,0x746e64)
  }
  b.use('metal').box(2.84,3.404,3.2,.62,.028,.82,0x89877d)
  b.use('plain').face(2.84,3.388,3.2,.574,.77,'-y',0x3c3930)
  if(detail) for(let j=0;j<16;j++) b.box(2.84,3.381,2.858+j*.0456,.54,.018,.024,0xb7b0a4)
  return b.build(m.list)
}

export class Corridor extends T.Group {
  private plates:T.Group
  private horizon:Abyss
  private near:Instances
  private far:Instances
  private sector=NaN
  constructor(p:Palette) {
    super()
    this.plates=slab(p)
    this.horizon=new Abyss(p)
    this.near=new Instances(unit(p,true),5)
    this.far=new Instances(unit(p,false),24)
    this.add(this.plates,this.near,this.far,this.horizon)
  }
  update(z:number,dive:Dive) {
    this.horizon.levels.update(dive)
    this.plates.visible=this.near.visible=this.far.visible=!dive.outside
    const sector = Math.round(z/12.8)
    if (this.sector === sector) return
    this.sector=sector
    this.position.z = sector*12.8
    this.near.reset()
    this.far.reset()
    const mat=new T.Matrix4()
    for(let i=-13;i<=13;i++) {
      const target = Math.abs(i)<=2?this.near:this.far
      target.push(mat.makeTranslation(0,0,i*12.8))
    }
  }
}
