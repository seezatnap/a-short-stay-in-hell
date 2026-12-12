import * as T from 'three'
import { type Player } from '../game/player.ts'
import { BATH_DOOR, BED_DOOR, CEILING, DIVIDER, DOOR_WIDTH, FOYER, HALF_STATION, LEVEL, PITCH,
  STAIR_BACK, STAIR_END, STAIR_START, STAIR_WIDTH, STEP_COUNT, station } from '../game/layout.ts'
import { type Palette } from './materials.ts'
import { MeshWriter } from './mesh.ts'
import { panel, signs, suspended } from './signs.ts'
import { fluorescent, GalleryLevels } from './architecture.ts'
import { Rooms } from './rooms.ts'
import { Water } from './water.ts'
import { MealTray } from './props.ts'
import { Stairwell } from './stairs.ts'
import { canvas, circle, codeFont, grain, label, line, random, rect, texture } from './paint.ts'

const front = FOYER
const x0 = STAIR_START
const span = -.27-x0
const cx = x0+span/2
const paint = 0x83948a
const edge = 0x575f56
const sill = 0x424039

function lobby(distant=false) {
  const b = new MeshWriter('linoleum')
  b.face(cx,.0002,0,span+.004,16,'+y',0xffffff,[0,0,span/2,8])
  b.use('ceiling').face(cx,CEILING,0,span+.001,16,'-y',0xfffaf4,[0,0,span/.8,20])
  b.use('concrete').box(x0+.103,(CEILING+LEVEL)/2-.006,0,.21,LEVEL-CEILING,16,0x979589,.48)
  b.use('metal').box(-.268,.002,0,.047,.008,15.74,0xc7c5b4)
  for (const dir of [-1,1]) {
    const z=dir*7.945
    b.use('plaster').box(cx,CEILING/2,z,span+.148,CEILING,.17,0xfff9ea,.6)
    b.box(cx,.61,z-dir*.089,span,1.22,.015,paint,1)
    b.use('plain').box(cx,.068,z-dir*.105,span,.137,.04,sill)
    b.box(cx,1.216,z-dir*.116,span,.063,.037,edge)
    b.use('concrete').box(-.135,1.71,dir*7.966,.327,CEILING,.18,0xdfd6c1,.62)
    b.use('plain').box(-.135,.61,dir*7.966,.341,1.22,.192,paint)
    b.box(-.135,1.218,dir*7.966,.351,.057,.204,edge)
    b.box(-.135,.066,dir*7.966,.358,.135,.215,sill)
    b.use('plain').box(-.183,.002,dir*7.52,.19,.004,.039,sill)
  }
  b.use('plaster').box(-.146,3.036,0,.245,.768,15.89,0xe9e1d4,.625)
  b.use('metal').box(-.146,2.65,0,.273,.066,15.93,edge)
  b.use('plain').box(-.009,3,0,.071,.50,2.78,0x232820)
  panel(b,'station',.029,3,0,2.75,.485,'+x',true)

  const w = DOOR_WIDTH/2
  for (const [z0,z1] of [[-4.05,BATH_DOOR-w],[BATH_DOOR+w,BED_DOOR-w],[BED_DOOR+w,7.87]]) {
    const z=(z0+z1)/2, width=z1-z0
    b.use('plaster').box(front-.075,1.71,z,.15,CEILING,width,0xfffaf0,.76)
    b.box(front+.007,.61,z,.017,1.22,width,paint,.76)
    b.use('plain').box(front+.032,1.215,z,.04,.065,width,edge)
    b.box(front+.024,.07,z,.048,.14,width,sill)
  }
  for(const dz of [BATH_DOOR,BED_DOOR]) {
    b.use('plaster').box(front-.075,2.925,dz,.15,.99,DOOR_WIDTH,0xfffaf0,.76)
    b.use('metal').box(front-.07,2.412,dz,.246,.105,DOOR_WIDTH+.14,edge)
    b.box(front-.074,.01,dz,.225,.022,DOOR_WIDTH,0xb8b5a7)
    for(const dir of [-1,1]) {
      b.box(front-.07,1.212,dz+dir*(w+.016),.246,2.42,.086,edge)
      b.box(front-.017,1.216,dz+dir*(w-.026),.052,2.43,.044,0xb2a793)
    }
    b.box(front+.036,2.766,dz,.065,.38,1.42,sill)
    panel(b,dz===BATH_DOOR?'wash':'dorm',front+.071,2.766,dz,1.404,.365,'+x')
  }
  b.use('plaster').box(front-.138,2.993,DIVIDER,.273,.86,3.88,0xffffed,.7)
  b.use('plain').box(front-.14,2.561,DIVIDER,.315,.055,3.898,edge)
  for (const sign of [-1,1]) {
    const z=DIVIDER+sign*STAIR_WIDTH/2
    b.use('metal').box(front+.041,2.944,z,.076,.443,1.312,sill)
    panel(b,sign<0?'up':'down',front+.081,2.944,z,1.29,.425,'+x',true)
  }
  b.use('metal').box(front-.165,.008,DIVIDER,.16,.017,3.8,0xb8b096)
  if(distant)return b
  // The directory face is the front of the housing, not a decal over a
  // second surface. Give the frame a real recess on all four sides.
  b.use('plain').box(-2.38,1.6,7.808,1.98,1.98,.11,0x45382c,0,['-z'])
  for (const side of [-1,1]) {
    b.use('wood').box(-2.38+side*.971,1.6,7.757,.038,1.98,.063,0x9b876d)
    b.box(-2.38,1.6+side*.971,7.757,1.904,.038,.063,0x9b876d)
  }
  b.use('directory').face(-2.38,1.6,7.758,1.906,1.906,'-z')
  // A fixed bench, with open space for the doors and fountains.
  b.use('wood').rounded(-4.54,.48,5.96,.63,.094,2.58,.035,0xcbb798)
  for(let i=0;i<3;i++) b.rounded(-4.833,.65+i*.15,5.96,.108,.132,2.57,.022,0xd1b697)
  for(const z of [4.91,7]) {
    b.use('metal').box(-4.53,.244,z,.422,.46,.082,0x656459)
    b.box(-4.53,.03,z,.55,.06,.22,0x43433d)
  }
  b.use('shadow').face(-4.537,.006,5.96,1.478,3.92,'+y')
  for (const z of [-5.76,-1.87,2.05,6.04]) fluorescent(b,-2.53,CEILING,z,1.38)
  return b
}

/** The station pitch doesn't follow the camera's moving rail sector. Leave
 * a real opening in the stacks and reuse the walkable hall and its signs.
 * Only the small fixtures and the interiors use simpler geometry here. */
export function galleryWalls(m:Palette) {
  const b=lobby(true)
  const length=PITCH-2*HALF_STATION
  for(const dir of [-1,1]) {
    b.use('farStacks').face(0,CEILING/2,dir*PITCH/2,length,CEILING,'+x',0xfff7ed,[0,0,length/6.4,1])
    // Casings along the stack ends frame the entrances from a grazing angle.
    b.use('wood').box(-.095,1.03,dir*(HALF_STATION+.052),.25,2.06,.105,0xd0b191,1)
  }
  // Door reveals, a short view into each room, and the bench and fountains.
  for(const z of [BED_DOOR,BATH_DOOR]) {
    b.use('plain').face(front-1,1.25,z,3.55,2.62,'+x',0x68695c)
    b.face(front-.55,0,z,1.1,3.55,'+y',0x898678)
    b.face(front-1+.01,.59,z,3.55,1.18,'+x',0x46594f)
  }
  b.use('wood').box(-4.54,.48,5.96,.63,.094,2.58,0xcbb798)
  b.box(-4.833,.8,5.96,.108,.45,2.57,0xd1b697)
  for(const z of [4.91,7])b.use('metal').box(-4.53,.244,z,.422,.46,.082,0x656459)
  for(const dir of [-1,1]) {
    const z=1.02+dir*.348,h=dir>0?.88:1.026
    b.use('metal').box(front+.193,h-.24,z,.413,.49,.58,0x999e97)
    b.box(front+.22,h,z,.48,.105,.62,0xc8c9be)
  }
  panel(b,'water',front+.045,1.632,1.015,1.092,.258,'+x')
  // The real stair cutout sits on the negative-z end of each local lobby.
  const tread=(STAIR_START-STAIR_END)/STEP_COUNT,rise=LEVEL/(2*STEP_COUNT)
  const stairWidth=STAIR_WIDTH*2
  b.use('plaster').face(STAIR_BACK,CEILING/2,DIVIDER,stairWidth,CEILING,'+x',0xaaa89a)
  for(const dir of [-1,1]) {
    const z=DIVIDER+dir*STAIR_WIDTH/2
    const sign=dir<0?'+z':'-z'
    b.use('plain').face((STAIR_BACK+STAIR_START)/2,1.61,DIVIDER+dir*STAIR_WIDTH,
      STAIR_START-STAIR_BACK,3.3,sign,0x959484)
    for(let i=0;i<STEP_COUNT;i++) {
      const x=STAIR_START-i*tread,y=-dir*(i+1)*rise
      b.use('plain').face(x,y+dir*rise/2,z,STAIR_WIDTH,rise,'+x',i%2?0xa9a598:0xa4a196)
      b.face(x-tread/2,y,z,tread,STAIR_WIDTH,'+y',0x56534f)
    }
    for(const hand of [-1,1]) {
      const rz=z+hand*(STAIR_WIDTH/2-.086)
      b.use('rail').tube([STAIR_START,1,rz],[STAIR_END,1-dir*LEVEL/2,rz],.043,0xa64d3a,6,false)
      b.tube([STAIR_START,.09,rz],[STAIR_START,1,rz],.04,0xa64d3a,6,false)
    }
  }
  b.use('plain').face(-7.8,2.8,DIVIDER,stairWidth,2.2,'+x',0x9d998e)
  b.face(-7.8,.77,DIVIDER+STAIR_WIDTH/2,STAIR_WIDTH,2.1,'+x',0x514e43)
  // Match the side-wall fixtures without duplicating their detailed meshes.
  b.use('metal').box(-3.47,1.18,-7.576,1.68,2.36,.581,0x616f67)
  b.use('plain').face(-3.68,1.19,-7.28,1,.96,'+z',0x222b23)
  panel(b,'food',-3.47,2.073,-7.26,1.52,.338,'+z',true)
  b.use('plain').box(-1.795,.781,-7.666,1.02,1.562,.476,0x7a4535)
  b.face(-1.795,1.035,-7.413,.758,.151,'+z',0x0b0a08)
  b.use('metal').tube([-1.795,2.27,-7.85],[-1.795,2.27,-7.72],.407,0xd0cbb7,16)
  panel(b,'rules',-.65,1.43,-7.74,.87,1.21,'+z')
  b.use('directory').face(-2.38,1.6,7.74,1.906,1.906,'-z')
  for(const z of [-5.76,-1.87,2.05,6.04]) {
    b.use('light').box(-2.53,3.24,z,.35,.095,1.39,0xfff3c8)
    b.use('glow').face(-2.33,3.09,z,2.4,1.5,'+x')
  }
  for(const z of [17.53,-17.53,-3.25]) {
    const x=z===-3.25?1.411:.972,y=z===-3.25?2.61:2.56
    for(const dir of [-1,1]) {
      b.use('plain').face(x+dir*.65,2.98,z,.038,.87,dir>0?'+z':'-z',0x4c554e)
      const sign=z===-3.25?(dir>0?'left':'right'):dir*z>0?'ahead':'aisles'
      panel(b,sign,x,y,z+dir*.04,1.84,.46,dir>0?'+z':'-z')
    }
  }
  return new GalleryLevels(b.build(m.list))
}

export function waterFountains(b:MeshWriter) {
  const x=front
  for(const side of [-1,1]) {
    const z=1.02+side*.348,h=side>0?.88:1.026
    b.use('metal').rounded(x+.193,h-.30,z,.413,.426,.58,.043,0x999e97)
    b.basin(x+.221,h,z,[
      [.012,-.034,.012,0x6d7975],[.085,-.033,.13,0x9aaba7],[.146,-.023,.211,0xb3bdb9],
      [.162,.01,.233,0xc6cfc7],[.176,.018,.254,0xe4e5dd],[.214,.018,.29,0xdce1db],
      [.231,.002,.312,0xd5d7d1],[.231,-.114,.312,0xbec6bf],[.207,-.14,.29,0x9a9c96],
      [.006,-.148,.008,0x8b8983]
    ],.43)
    b.tube([x+.221,h-.042,z],[x+.221,h-.031,z],.038,0x535f59,18)
    for(let i=-2;i<=2;i++)b.box(x+.221+.011*i,h-.029,z,.005,.003,.049,0xa6aaa2)
    b.pipe([[x+.294,h,z+.174],[x+.294,h+.081,z+.174],[x+.286,h+.106,z+.168],
      [x+.275,h+.086,z+.14],[x+.275,h+.105,z+.129]],.026,0xc9cbbe)
    b.box(x+.458,h-.069,z,.013,.058,.276,0x555c56)
    for (let i=0;i<10;i++) b.box(x+.403,h-.214-.016*i,z,.008,.006,.381,0x444640)
  }
  b.use('plain').box(x+.031,1.632,1.015,.063,.274,1.116,0x333932)
  panel(b,'water',x+.064,1.632,1.015,1.092,.258,'+x')
}

function vending(b:MeshWriter) {
  const x=-3.47
  b.use('gloss').rounded(x,1.18,-7.576,1.68,2.36,.581,.054,0x616f67,2)
  b.use('metal').box(x,.092,-7.549,1.707,.18,.64,0x3e413a)
  b.rounded(x,2.073,-7.28,1.595,.417,.069,.026,0xc3b89a)
  panel(b,'food',x,2.073,-7.244,1.52,.338,'+z',true)
  for(const s of [-1,1]) b.box(x+s*.794,1.036,-7.276,.042,1.695,.025,0xceccc4)
  const tray=x-.216
  b.use('metal').rounded(tray,1.19,-7.28,1.028,1.063,.06,.028,0xb8b7a9)
  b.use('plain').box(tray,1.2,-7.238,.963,.974,.035,0x1e231f)
  b.use('metal').box(tray,1.583,-7.198,.951,.164,.126,0x444840)
  b.box(tray,.787,-7.144,.966,.066,.239,0xaba596)
  b.box(tray,.743,-7.038,.957,.095,.037,0x818277)
  b.use('light').face(tray,1.494,-7.173,.808,.06,'-y',0xfaf5c5)
  b.use('glow').face(tray,1.467,-7.113,1.1,.42,'+z')
  for (const i of [-1,0,1]) {
    const tx=tray+.227*i
    b.use('metal').tube([tx,1.507,-7.166],[tx,1.43,-7.166],.044,0xc6c2ae,12,true,.03)
  }
  for(let i=0;i<17;i++) b.box(tray-.416+i*.052,.823,-7.129,.026,.007,.146,0x53534a)
  panel(b,'menu',x+.544,1.197,-7.243,.298,1.15,'+z',true)
  b.use('metal')
  for (let i=0;i<6;i++) b.tube([x+.329,1.683-.194*i,-7.278],[x+.329,1.683-.194*i,-7.241],.034,0xdbc299,12)
  panel(b,'vent',tray,.404,-7.272,.917,.319,'+z')
  b.use('shadow').face(x,.008,-7.535,2.966,1.65,'+y')

  const s=-1.795
  b.use('gloss').rounded(s,.781,-7.666,1.02,1.562,.476,.042,0x7a4535)
  b.use('metal').box(s,.075,-7.65,1.05,.15,.497,0x4c4436)
  b.rounded(s,1.534,-7.653,1.077,.09,.553,.028,0xb2ab91)
  panel(b,'submit',s,1.31,-7.422,.943,.198,'+z')
  b.use('metal').rounded(s,1.028,-7.407,.848,.245,.071,.027,0xb6a789)
  b.use('plain').box(s,1.035,-7.362,.758,.151,.032,0x0b0a08)
  b.use('metal').box(s,.956,-7.325,.781,.046,.14,0x837562)
  b.box(s,.469,-7.413,.82,.58,.056,0x6b3e32)
  b.box(s,.471,-7.381,.756,.514,.012,0x874d3d)
  b.tube([s+.313,.625,-7.375],[s+.313,.625,-7.356],.03,0xb1ab99)
  b.use('light').box(s,1.144,-7.366,.118,.016,.017,0x85cf8b)
  b.use('shadow').face(s,.006,-7.553,1.87,1.256,'+y')
  b.use('wood').box(-.65,1.43,-7.804,.932,1.278,.094,0xa89274)
  panel(b,'rules',-.65,1.43,-7.754,.87,1.21,'+z')
}

class WallClock extends T.Group {
  minute:T.Group
  hour:T.Group
  second:T.Group
  constructor(m:Palette) {
    super()
    const b=new MeshWriter('metal')
    b.tube([0,0,-.141],[0,0,0],.414,0x272a25,48)
    b.tube([0,0,0],[0,0,.018],.392,0x9b9078,48)
    b.tube([0,0,.018],[0,0,.023],.381,0x262521,48)
    // The dial sits in a circular bezel. A triangle fan uses the clock's atlas tile.
    const dial=new T.CircleGeometry(.375,64)
    const uv=dial.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*.25,1-(726+512)/2048+uv.getY(i)*.25)
    dial.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(uv.count*3).fill(1),3))
    const dialMesh = new T.Mesh(dial,m.list.signs)
    dialMesh.position.z=.024
    this.add(dialMesh,b.build(m.list))
    const hand=(d:number,w:number,h:number,color:number)=>{
      const g=new MeshWriter()
      g.box(0,h*.42,d,w,h,.007,color)
      g.tube([0,0,d],[0,0,d+.005],w*.88,color,16)
      return g.build(m.list)
    }
    this.hour=hand(.031,.026,.239,0x231c15)
    this.minute=hand(.04,.016,.339,0x241f16)
    this.second=hand(.05,.005,.352,0xaa2316)
    this.add(this.hour,this.minute,this.second)
    this.position.set(-1.795,2.27,-7.72)
  }
  set(minutes:number) {
    this.hour.rotation.z= -Math.PI*2*(minutes/720)
    this.minute.rotation.z= -Math.PI*2*(minutes/60)
    this.second.rotation.z= -Math.PI*2*minutes
  }
}

function floorsign(m:Palette) {
  const board=canvas(512,256,()=>{})
  const ctx=board.getContext('2d')!
  const tex=new T.CanvasTexture(board)
  tex.anisotropy=4
  m.material('floorLabel',{tex,emissive:.12})
  const b=new MeshWriter('metal')
  b.box(front+.032,1.702,-2.885,.072,.656,1.296,0x423b30)
  b.use('floorLabel').face(front+.069,1.702,-2.885,1.272,.636,'+x')
  let cached=''
  return {
    mesh:b.build(m.list),
    update(floor:string,location:string) {
      const code=floor+'/'+location
      if(code===cached)return
      cached=code
      rect(ctx,'#d5c4a4',0,0,512,256)
      label(ctx,'F L O O R',256,37,38,'#8a3927')
      line(ctx,'#5f3823',2,30,65,482,65)
      label(ctx,floor,256,128,Math.min(108,734/floor.length),'#2c3027','center',codeFont)
      line(ctx,'#5f3823',2,30,192,482,192)
      label(ctx,'STATION '+location,256,222,30,'#56412b','center',codeFont)
      for(const x of [18,494])for(const y of [18,238]) circle(ctx,'#635b47',x,y,6)
      grain(ctx,512,256,.28)
      tex.needsUpdate=true
    }
  }
}

export class Station extends T.Group {
  water=new Water()
  tray:MealTray
  hall:T.Group
  details:T.Group
  stairs:Stairwell
  rooms:Rooms
  above:T.Group
  below:T.Group
  clock:WallClock
  plate:ReturnType<typeof floorsign>
  constructor(m:Palette) {
    super()
    signs(m)
    this.tray=new MealTray(m)
    this.add(this.tray,this.water)
    m.material('linoleum',{tex:texture(512,512,(c,w,h)=>{
      rect(c,'#afaa98',0,0,w,h)
      const r=random(8458)
      grain(c,w,h,.15,23)
      grain(c,w,h,.28,2)
      for(let i=0;i<12050;i++) {
        const v=r()
        circle(c,v>.5?'#5c584231':'#fdfae761',r()*w,r()*h,r()*1.5)
      }
      for(let i=0;i<4;i++) {
        line(c,'#22201671',1.6,0,i*h/4,w,i*h/4)
        line(c,'#22201671',1.6,i*w/4,0,i*w/4,h)
      }
    },8),polish:.22,floor:true})
    const signage=new MeshWriter()
    // Directional boards on both approaches and at the stair entrance.
    suspended(signage,.972,2.56,17.53,1.818,'ahead','aisles')
    suspended(signage,.972,2.56,-17.53,1.818,'aisles','ahead')
    suspended(signage,1.411,2.61,-3.25,1.955,'left','right')
    this.add(signage.build(m.list))
    this.hall=lobby().build(m.list)
    this.stairs=new Stairwell(m)
    this.rooms=new Rooms(m)
    this.add(this.rooms)
    for(const obj of this.hall.children) obj.layers.enable(1)
    const fixtures=new MeshWriter()
    waterFountains(fixtures)
    fixtures.use('metal').box(front+.025,.253,-2.57,.053,.135,.094,0xc7baa0)
    for(const y of [.226,.28]) fixtures.use('plain').face(front+.054,y,-2.57,.044,.023,'+x',0x302e26)
    fixtures.use('shadow').face(front+.054,1.03,1,2.174,1.93,'+x',0xffffff)
    vending(fixtures)
    this.details=fixtures.build(m.list)
    this.clock=new WallClock(m)
    this.plate=floorsign(m)
    this.add(this.hall,this.details,this.clock,this.plate.mesh,this.stairs)
    const landing=new T.Group()
    const ext = new MeshWriter('carpet')
    ext.face(1.756,0,0,4.052,45,'+y',0xffffff,[0,0,1.265,14])
    ext.use('ceiling').face(1.756,CEILING,0,4.052,45,'-y',0xffffff,[0,0,5.06,56])
    ext.use('rail')
    for(const y of [1.165,.68,.214]) ext.tube([3.583,y,-21],[3.583,y,21],.043,0x994b3e,10,false)
    for(let i=-13;i<14;i++) ext.tube([3.583,0,i*1.6],[3.583,1.165,i*1.6],.043,0x994b3e,8,false)
    ext.use('farStacks')
    for(const dir of [1,-1]) ext.face(0,1.71,dir*17.6,19.2,CEILING,'+x',0xffffff,[0,0,3,1])
    landing.add(this.hall.clone(),this.details.clone(),ext.build(m.list))
    this.above=landing
    this.below=landing.clone()
    this.above.position.y=LEVEL
    this.below.position.y=-LEVEL
    this.add(this.above,this.below)
  }

  update(p:Player,minutes:number) {
    this.position.z=station(p.z)
    const d=Math.abs(p.z-this.position.z)
    this.visible=d<152
    this.details.visible=this.clock.visible=this.plate.mesh.visible=d<33
    this.stairs.visible=d<18
    this.rooms.visible=d<16 && p.flight===0
    this.rooms.bath.visible=p.x>FOYER || p.z-this.position.z<2
    this.rooms.dorm.visible=p.x>FOYER || p.z-this.position.z>2
    for (const mesh of this.rooms.bath.children) {
      if ('isReflector' in mesh) mesh.visible=p.x<-3.15
    }
    this.above.visible=p.flight===1 || (p.x<-2 && d<9)
    this.below.visible=p.flight===-1 || (p.x<-2 && d<9)
    if (d<33) {
      this.clock.set(minutes)
      this.plate.update(p.floor.label+' · '+p.floor.side,p.stationLabel)
      this.stairs.update(p.floor,p.flight)
    }
  }
}
