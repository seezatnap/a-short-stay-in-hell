import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { BACK_WALL, BATH_DOOR, BED_POSITIONS, CEILING, DOOR_WIDTH, FOYER } from '../game/layout.ts'
import { fluorescent } from './architecture.ts'
import type { Palette } from './materials.ts'
import { MeshWriter } from './mesh.ts'
import { grain, line, random, rect, texture } from './paint.ts'
import { panel } from './signs.ts'

const wall=BACK_WALL
const width=FOYER-.15-wall
const mid=wall+width/2
const gray=0x676963

function shell(b:MeshWriter,wash:boolean) {
  const z0=wash?-3.90:2.08
  const z1=wash?1.92:7.86
  const z=(z0+z1)/2
  const length=z1-z0
  b.use('ceiling').face(mid,CEILING,z,width+.004,length+.01,'-y',0xfdf9f1,[0,0,width/.8,length/.8])
  b.use(wash?'tileFloor':'linoleum').face(mid+.072,.0001,z,width+.15,length+.008,'+y',wash?0x929991:0xbebab1,[0,0,width/1.6,length/1.6])
  b.use(wash?'tile':'plaster')
  for(const [a,d] of [[z0,BATH_DOOR-DOOR_WIDTH/2],[BATH_DOOR+DOOR_WIDTH/2,z1]])if(wash) {
    b.face(FOYER-.151,CEILING/2,(a+d)/2,d-a,CEILING,'-x',0xffffff,[0,0,(d-a)/1.6,CEILING/1.6])
  }
  b.face(wall,CEILING/2,z,length,CEILING,'+x',0xffffff,[0,0,length/1.6,CEILING/1.6])
  for(const dir of [-1,1]) {
    b.face(mid,CEILING/2,z+dir*length/2,width+.005,CEILING,dir===1?'-z':'+z',0xffffff,[0,0,width/1.6,CEILING/1.6])
  }
  b.use(wash?'tile':'plaster')
  const color=wash?0x75928e:0x969e92
  const h=wash?1.61:1.19
  const sh=wash?.204:1.19
  b.face(wall+.002,h-sh/2,z,length,sh,'+x',color,[0,0,length/1.6,sh/1.6])
  for (const dir of [-1,1]) b.face(mid,h-sh/2,z+dir*(length/2-.002),width,sh,dir===1?'-z':'+z',color,[0,0,width/1.6,sh/1.6])
  b.use('plain').box(wall+.015,.064,z,.029,.128,length,gray)
  for(let i=0;i<2;i++) b.box(mid,.064,(i?z0+.015:z1-.015),width,.128,.028,gray)
  if(!wash) {
    b.box(wall+.016,h,z,.031,.045,length,0x686c64)
    for(let i=0;i<2;i++) b.box(mid,h,(i?z0+.015:z1-.015),width,.045,.03,0x686c64)
  }
  for(const dz of [-1.48,1.48]) {
    for(const dx of [-1.79,1.79]) fluorescent(b,mid+dx,CEILING,z+dz,1.5)
  }
  b.use('metal').box(wall+.013,2.805,z,.026,.425,1.31,0x66675e)
  panel(b,'vent',wall+.028,2.805,z,1.244,.376,'+x')
}

function bed(b:MeshWriter,x:number,z:number,dir:number) {
  b.use('shadow').face(x,.003,z,1.88,3.45,'+y')
  b.face(x,.004,z,1.53,2.58,'+y')
  b.use('metal').box(x,.405,z,.924,.083,1.986,0x656864)
  for(const side of [-1,1]) {
    const zz=z+side*.98
    const h=side===dir?1.019:.725
    for(const a of [-1,1]) {
      const px=x+a*.445
      b.tube([px,.003,zz],[px,.036,zz],.064,0x45453e,10)
      b.tube([px,.03,zz],[px,.084,zz],.036,0x63635c,10)
      for(const sign of [-1,1]) b.tube([px+sign*.048,.036,zz],[px+sign*.048,.046,zz],.009,0x30332e,6)
      b.use('shadow').face(px,.005,zz,.3,.26,'+y').use('metal')
    }
    b.pipe([[x-.445,.04,zz],[x-.445,h-.084,zz],[x-.427,h-.026,zz],[x-.37,h,zz],
      [x+.37,h,zz],[x+.427,h-.026,zz],[x+.445,h-.084,zz],[x+.445,.04,zz]],.023,0x92938d)
    for(let j=-2;j<=2;j++) b.tube([x+j*.137,.42,zz],[x+j*.137,h,zz],.011,0x7b7d78,8,false)
    b.tube([x-.445,.611,zz],[x+.445,.611,zz],.016,0x82837c,10,false)
    b.tube([x+side*.442,.362,z-.978],[x+side*.442,.362,z+.978],.018,0x666761,10)
  }
  b.use('linen').rounded(x,.508,z,.883,.17,1.908,.053,0xf0e7cd)
  b.rounded(x,.653,z+dir*.663,.61,.16,.421,.075,0xfff8e3,3)
  b.rounded(x,.572,z-dir*.27,.90,.139,1.38,.05,0x7f9187)
  b.rounded(x,.633,z+dir*.334,.923,.073,.19,.024,0xe8decb)
  for(const side of [-1,1]) {
    b.rounded(x+.435*side,.50,z-dir*.27,.043,.209,1.339,.021,0x7a8980)
    b.use('plain').box(x+.457*side,.446,z-dir*.27,.002,.012,1.306,0x545e58).use('linen')
  }
  b.use('plain').face(x,.643,z-.704*dir,.837,.028,'+y',0xabb3a3)
  b.face(x,.643,z-.76*dir,.837,.012,'+y',0xabb3a3)
}

function dormitory(m:Palette) {
  const b=new MeshWriter()
  shell(b,false)
  for(const [i,x] of BED_POSITIONS.entries()) {
    bed(b,x,6.805,1)
    if(i>0)bed(b,x,3.125,-1)
  }
  for (const dir of [1,-1]) {
    const z=dir===1?7.831:2.108
    for(let i=0;i<4;i++) {
      if(!i&&dir===-1)continue
      const x=BED_POSITIONS[i]
      b.use('metal').box(x,1.6,z,.56,.11,.072,0x666961)
      b.use('plain').box(x,1.591,z-dir*.039,.518,.049,.014,0xc8c2b1)
      b.box(x+.192,1.591,z-dir*.053,.028,.04,.018,0x3e433e)
    }
  }
  return b.build(m.list)
}

function sink(b:MeshWriter,x:number) {
  const z=-3.594
  b.use('metal').pipe([[x,.72,z],[x,.46,z],[x,.391,z-.042],[x,.39,z-.109],
    [x,.456,z-.144],[x,.54,z-.144],[x,.575,z-.167],[x,.575,z-.312]],.033,0x919797)
  for(const d of [-1,1]) {
    b.tube([x+d*.18,.727,z],[x+d*.18,.56,z-.266],.019,0xa4a39b,8,false)
  }
  b.use('gloss').basin(x,0,z,[
    [.014,.764,.014,0x999f94],[.066,.764,.058,0xc1c4b7],[.147,.774,.105,0xd5d8ca],
    [.213,.797,.132,0xe0e2d3],[.246,.836,.154,0xe9eadd],[.26,.899,.17,0xedeee2],
    [.269,.92,.179,0xf0f0e4],[.286,.925,.194,0xfdfcf2],[.345,.925,.249,0xf4f3e6],
    [.366,.91,.27,0xf4f2e4],[.37,.884,.275,0xedece1],[.363,.849,.267,0xe7e5d4],
    [.317,.825,.222,0xd3d0c2],[.259,.719,.186,0xe4e1d2],[.168,.691,.118,0xd3d1c2],
    [.005,.69,.005,0xd2d1c3]
  ],.57)
  b.rounded(x,.933,z-.248,.718,.185,.061,.028,0xe4e0d7)
  b.use('metal').tube([x,.757,z],[x,.767,z],.037,0x77796f,24)
  b.tube([x,.766,z],[x,.769,z],.026,0x30332e,20)
  b.tube([x,.769,z],[x,.773,z],.018,0x9a9c8d,20)
  b.tube([x,.92,z-.202],[x,.95,z-.202],.046,0xc1c2bf,20)
  b.pipe([[x,.925,z-.202],[x,1.052,z-.202],[x,1.12,z-.17],[x,1.145,z-.126],
    [x,1.14,z-.066],[x,1.105,z-.038],[x,1.065,z-.038]],.022,0xbebeb8)
  for (const d of [-1,1]) {
    const k=x+d*.133
    b.tube([k,.921,z-.184],[k,.936,z-.184],.042,0x92968c,16)
    b.tube([k,.921,z-.184],[k,.987,z-.184],.03,0xc1c2bf)
    b.rounded(k,1,z-.183,.115,.025,.04,.011,0xbfc1be)
    b.use('plain').tube([k,1.009,z-.183],[k,1.018,z-.183],.014,d===1?0x456b8c:0xb04938,10).use('metal')
  }
  b.use('shadow').face(x,.004,z,.999,1.21,'+y')
  b.use('shadow').face(x,.897,-3.894,1.22,.962,'+z')
}

function shower(b:MeshWriter,z:number) {
  b.use('metal').tube([wall+.149,.48,z],[wall+.149,2.041,z],.02,0x9f9f98)
  b.pipe([[wall+.149,2.03,z],[wall+.149,2.11,z],[wall+.18,2.155,z],[wall+.263,2.17,z],
    [wall+.373,2.17,z],[wall+.435,2.135,z],[wall+.46,2.087,z]],.023,0xb5b1ac)
  b.tube([wall+.46,2.09,z],[wall+.532,2.014,z],.04,0x939790,18,true,.116)
  b.tube([wall+.532,2.014,z],[wall+.54,2.006,z],.108,0x4a4d46,18)
  for(let r=1;r<=3;r++)for(let i=0;i<r*6;i++) {
    const angle=i*Math.PI/(r*3),dx=Math.cos(angle)*r*.02,dz=Math.sin(angle)*r*.028
    b.tube([wall+.54+dx,2.006+dx,z+dz],[wall+.544+dx,2.002+dx,z+dz],.004,0xb7b5ab,6)
  }
  b.rounded(wall+.124,1.05,z,.097,.134,.417,.035,0xadb1aa)
  for(const d of [-1,1]) {
    b.tube([wall+.147,1.05,z+d*.129],[wall+.246,1.05,z+d*.129],.046,0x91948c)
    b.tube([wall+.245,1.05,z+d*.129],[wall+.252,1.05,z+d*.129],.025,d>0?0x4a5b6e:0xa14f3e)
  }
  b.box(wall+1.04,.013,z,.231,.022,.231,0xa7a99f)
  panel(b,'vent',wall+1.04,.026,z,.187,.185,'+y')
  const px=wall+1.845
  b.use('metal').tube([px,2.163,z-.97],[px,2.163,z+.97],.021,0xa3a59f,10)
  b.box(px,.022,z,.118,.044,1.935,0xb5b4ad)
  for(let i=0;i<8;i++) {
    const pz=z-.89+i*.065
    b.use('metal').pipe([[px-.042,2.043,pz],[px-.042,2.196,pz],[px,2.223,pz],
      [px+.042,2.196,pz],[px+.042,2.043,pz]],.009,0x686962,6)
    b.use('linen').rounded(px,1.076,pz,.147,1.955,.073,.033,0xb4c9c1)
  }
}

function mirror(width:number,height:number,x:number,y:number,z:number,dir:number) {
  const pane = new Reflector(new T.PlaneGeometry(width,height),{
    textureWidth:768,textureHeight:512,clipBias:.0004,multisample:0
  })
  pane.position.set(x,y,z)
  pane.rotation.y=dir<0?Math.PI:0
  // The rest of the scene already writes display-space colours.
  const mat=pane.material as T.ShaderMaterial
  mat.fragmentShader=`
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    void main() {
      vec3 reflection=texture2DProj(tDiffuse,vUv).rgb;
      gl_FragColor=vec4(reflection*vec3(.79,.88,.855)+vec3(.011,.02,.019),1.);
    }`
  return pane
}

function washroom(m:Palette) {
  const b=new MeshWriter()
  shell(b,true)
  for(let i=0;i<4;i++)sink(b,-6.07-i*1.035)
  for(let i=0;i<3;i++) {
    const z=-3.9+i*1.94
    if(i) {
      b.use('tile').box(wall+.985,1.112,z,1.97,2.222,.087,0xdcdccc,.625)
      b.use('metal').box(wall+1.97,1.112,z,.033,2.226,.099,0x84867e)
    }
    shower(b,z+.97)
  }
  b.use('metal').box(-6.94,1.18,1.88,2.944,2.246,.093,0x585b53)
  b.box(-7.62,1.668,-3.873,4.16,1.135,.092,0x6e7269)
  for(let i=0;i<3;i++) {
    b.box(-7.62-1.035+i*1.035,1.667,-3.805,.027,1.085,.019,0x999d93)
    if(i!==2)b.box(-7.42+i*.955,1.18,1.811,.032,2.211,.047,0x575d54)
  }
  b.box(-7.62,2.334,-3.786,4.18,.15,.206,0x787b72)
  b.use('light').box(-7.62,2.326,-3.684,4.079,.109,.078,0xfff6dc)
  const room=b.build(m.list)
  const washing=mirror(4.087,1.059,-7.62,1.668,-3.821,1)
  const dressing=mirror(2.865,2.173,-6.94,1.18,1.826,-1)
  // Restrict secondary views to their own room. Never recurse between mirrors.
  for(const obj of room.children) obj.layers.enable(1)
  for(const pane of [washing,dressing]) {
    const render=pane.onBeforeRender
    pane.onBeforeRender = function(renderer,scene,camera,...rest) {
      this.getReflectionCamera(camera).layers.set(1)
      render.call(this,renderer,scene,camera,...rest)
    }
    room.add(pane)
  }
  return room
}

export class Rooms extends T.Group {
  dorm:T.Group
  bath:T.Group
  constructor(m:Palette) {
    super()
    m.material('linen',{tex:texture(256,256,(c,w,h)=>{
      rect(c,'#edece4',0,0,w,h)
      const rand=random(1819)
      for(let i=0;i<256;i++) {
        line(c,'rgba(65,64,55,'+rand()*.09+')',.7,i,0,i,h)
        line(c,'rgba(65,64,55,'+rand()*.09+')',.7,0,i,w,i)
      }
      grain(c,w,h,.32)
      grain(c,w,h,.31,28)
    })})
    const tiles=m.list.tile as T.ShaderMaterial
    m.material('tileFloor',{tex:tiles.uniforms.surfaceMap.value,floor:true,polish:.36})
    this.dorm=dormitory(m)
    this.bath=washroom(m)
    this.add(this.dorm,this.bath)
  }
}
