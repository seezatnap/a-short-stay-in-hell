import { circle, grain, gradient, label, line, rect, texture, type Pen, type Draw } from './paint.ts'
import type { MeshWriter, Side, UV } from './mesh.ts'
import type { Palette } from './materials.ts'

const dark = '#223430'
const bone = '#fcf3d7'
const ink = '#322f24'
const red = '#893c29'
const condensed = '600 @px "Barlow Condensed",sans-serif'
const regular = '500 @px Inter,sans-serif'
const serif = '500 @px Newsreader,Georgia,serif'

function arrow(c:Pen,x:number,y:number,size:number,angle=0,color=bone) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.lineJoin='miter'
  c.lineCap='square'
  line(c,color,size*.135,0,-size*.4,0,size*.45)
  line(c,color,size*.135,0,-size*.43,-size*.36,-size*.06)
  line(c,color,size*.135,0,-size*.43,size*.36,-size*.06)
  c.restore()
}

function stairs(c:Pen,x:number,y:number,size:number,color=bone) {
  c.save()
  c.translate(x-size*.5,y+size*.41)
  c.strokeStyle=color
  c.lineWidth=.095*size
  c.beginPath()
  for (let i=0;i<4;i++) {
    c.lineTo(size*(i+1)*.245, -size*i*.20)
    c.lineTo(size*(i+1)*.245, -size*(i+1)*.20)
  }
  c.stroke()
  line(c,color,.095*size,0,0,.26*size,0)
  circle(c,color,size*.33,-size*.71,size*.085)
  line(c,color,.117*size,.36*size,-.61*size,.31*size,-.4*size)
  line(c,color,.077*size,.31*size,-.4*size,.21*size,-.08*size)
  line(c,color,.08*size,.31*size,-.4*size,.49*size,-.385*size)
  line(c,color,.08*size,.49*size,-.385*size,.48*size,-.25*size)
  c.restore()
}

function enamel(c:Pen,w:number,h:number,base=dark) {
  rect(c,base,0,0,w,h)
  gradient(c,0,0,w,h,['#fff6e040','#fff6e00c','#06090419'],true)
  c.strokeStyle='#ead9b586'
  c.lineWidth=2.8
  c.strokeRect(7,7,w-14,h-14)
  for(const x of [16,w-16])for(const y of [16,h-16]) {
    circle(c,'#181b19',x,y,4.6)
    circle(c,'#bfb498',x,y-.85,3.5)
    line(c,'#433e30',1.7,x-2,y+1,x+2,y-1)
  }
}

function facility(text:string, base?:string):Draw {
  return (c,w,h)=>{
    enamel(c,w,h,base)
    label(c,text,w/2,h/2,h*.59,bone)
  }
}

function directionSign(angle:number):Draw {
  return (c,w,h)=>{
    enamel(c,w,h)
    arrow(c,116,h/2,112,angle)
    line(c,'#a79d81',3,200,41,200,h-41)
    stairs(c,302,h/2,105)
    label(c,'STAIRS',390,h*.51,119,bone,'left')
    line(c,'#a79d81',3,715,41,715,h-41)
    label(c,'REST',833,87,66,bone)
    label(c,'AREA',833,155,66,bone)
  }
}

const ruleLines=[
  ['01','Use the catalogue.','Search by text or enter a shelf location.'],
  ['02','Travel on foot.','Stairs connect floors at every rest area.'],
  ['03','Carry one volume at a time.','Return unwanted books to the stacks.'],
  ['04','Observe the hours.','Lights turn on at 6 AM and off at 10 PM.'],
  ['05','The shelves are restored at dawn.','All discarded books return at 6 AM.']
]

export const rules = ruleLines
const rulesPoster: Draw = (c,w,h) => {
  rect(c,'#eee4c9',0,0,w,h)
  c.strokeStyle=red
  c.lineWidth=3
  c.strokeRect(14,14,w-28,h-28)
  label(c,'T H E    L I B R A R Y',w/2,58,24,red)
  label(c,'House Rules',w/2,136,85,ink,'center',serif)
  line(c,ink,1.8,50,184,w-50,184)
  for(const [i,[num,title,sub]] of ruleLines.entries()) {
    const y=238+103*i
    label(c,num,68,y,29,red)
    label(c,title,110,y,28,ink,'left',condensed)
    label(c,sub,110,y+34,15.5,ink,'left',regular)
    line(c,'#947b54',1,50,y+64,w-50,y+64)
  }
  label(c,'D E P A R T M E N T    O F    C I R C U L A T I O N',w/2,h-50,15,red)
  grain(c,w,h,.29)
}
const dial:Draw = (c,w,h) => {
  rect(c,'#f6eecf',0,0,w,h)
  c.save()
  c.translate(w/2,h/2)
  for(let i=0;i<60;i++) {
    line(c,ink,i%5===0?6:2.25,0,-w*.466,0,-w*(i%5===0?.411:.443))
    c.rotate(Math.PI/30)
  }
  for(let i=1;i<=12;i++) {
    const theta=Math.PI*i/6
    label(c,String(i),Math.sin(theta)*w*.352,-Math.cos(theta)*h*.352,49,ink)
  }
  label(c,'STANDARD',0,-79,13,ink,'center',regular)
  label(c,'E L E C T R I C',0,85,10,red,'center',regular)
  circle(c,ink,0,0,11)
  c.restore()
  const g=c.createRadialGradient(w/2,h/2,w*.25,w/2,h/2,w*.5)
  g.addColorStop(0,'#10080000')
  g.addColorStop(.8,'#29140010')
  g.addColorStop(1,'#29140087')
  c.fillStyle=g
  c.fillRect(0,0,w,h)
  grain(c,w,h,.24)
}

const menu:Draw = (c,w,h) => {
  rect(c,'#272d26',0,0,w,h)
  for(let i=0;i<6;i++) {
    const y = i*h/6
    rect(c,'#0d130f',8,y+4,w-16,h/6-8)
    gradient(c,15,y+10,w-30,h/6-20,i<3?['#fff6db','#c5ac7f']:['#d6f1e6','#a9bbb2'],true)
    label(c,['COFFEE','TEA','WATER','SOUP','BREAD','APPLE'][i],w/2,y+h/12,34,ink)
  }
}

const vent:Draw=(c,w,h)=>{
  rect(c,'#777469',0,0,w,h)
  for(let i=0;i<9;i++) {
    const y=i*h/9
    rect(c,'#26251e',2,y+2,w-4,h/9-6)
    rect(c,'#b4b0a2',2,y,w-4,2)
  }
}

const bedSign:Draw=(c,w,h)=>{
  enamel(c,w,h)
  label(c,'DORMITORY',w/2+55,h/2,66,bone)
  line(c,bone,9,39,35,39,95)
  line(c,bone,9,40,78,113,78)
  line(c,bone,9,110,78,110,95)
  circle(c,bone,57,60,10)
  rect(c,bone,72,52,39,19)
}
const washSign:Draw=(c,w,h)=>{
  enamel(c,w,h)
  label(c,'WASHROOM',w/2+55,h/2,66,bone)
  line(c,bone,8,50,88,50,45)
  line(c,bone,8,48,45,86,45)
  c.fillStyle=bone
  c.beginPath()
  c.arc(87,60,18,Math.PI,0)
  c.fill()
  for (let i=-1;i<=1;i++) line(c,bone,5,87+i*11,66,87+i*15,88)
}

const atlas = {
  ahead:[0,0,960,240,directionSign(0)],
  left:[0,242,960,240,directionSign(-Math.PI/2)],
  right:[0,484,960,240,directionSign(Math.PI/2)],
  clock:[0,726,512,512,dial],
  rules:[0,1240,576,800,rulesPoster],
  menu:[580,1260,192,768,menu],
  food:[980,0,768,170,facility('FOOD  &  DRINK','#784735')],
  submit:[980,172,620,128,facility('BOOK  SUBMISSION','#78392c')],
  dorm:[980,302,490,128,bedSign],
  wash:[980,432,490,128,washSign],
  up:[980,562,384,128,(c,w,h)=>{
    enamel(c,w,h)
    stairs(c,82,64,70)
    label(c,'UP',186,64,70,bone)
    arrow(c,297,64,59,0)
  }],
  down:[980,692,384,128,(c,w,h)=>{
    enamel(c,w,h)
    stairs(c,70,64,70)
    label(c,'DOWN',192,64,62,bone)
    arrow(c,317,64,59,Math.PI)
  }],
  vent:[1380,565,384,184,vent],
  water:[980,824,384,96,facility('DRINKING WATER')],
  station:[980,922,896,160,facility('R E S T    A R E A')],
  end:[980,1084,384,110,facility('END OF STACKS',red)],
  next:[772,1264,202,43,facility('HALF  LANDING')],
  aisles:[980,1196,576,120,facility('B O O K   S T A C K S')],
  guide:[980,1320,704,704,(c,w,h)=>{
    rect(c,'#e3dcca',0,0,w,h)
    label(c,'REST AREA',w/2,62,72,dark)
    line(c,dark,4,48,114,w-48,114)
    for(const [i,text] of ['STAIRS','BOOK SUBMISSION','FOOD & DRINK','WASHROOM','DORMITORY'].entries()) {
      label(c,text,56,174+i*106,51,ink,'left')
      line(c,'#7d7867',1,52,226+i*106,w-52,226+i*106)
      arrow(c,w-100,174+i*106,48,i<3?Math.PI:Math.PI/2,red)
    }
    grain(c,w,h,.28)
  }],
} satisfies Record<string,[number,number,number,number,Draw]>

type Sign = keyof typeof atlas

export function signs(m:Palette) {
  const tex = texture(2048,2048,(c)=>{
    for(const [x,y,w,h,draw] of Object.values(atlas)) {
      c.save()
      c.translate(x,y)
      c.beginPath()
      c.rect(0,0,w,h)
      c.clip()
      draw(c,w,h)
      c.restore()
    }
  },4,false)
  m.material('signs',{tex,emissive:.16})
  m.material('directory',{tex:texture(1408,1408,(c)=>{
    c.scale(2,2)
    atlas.guide[4](c,704,704)
  },12,false),emissive:.17})
  m.material('signLight',{tex,emissive:.64})
}

export function panel(b:MeshWriter,name:Sign,x:number,y:number,z:number,w:number,h:number,side:Side,lit=false) {
  const [u,v,s,t]=atlas[name]
  const uv:UV=[(u+1)/2048,1-(v+t-1)/2048,(s-2)/2048,(t-2)/2048]
  b.use(lit?'signLight':'signs').face(x,y,z,w,h,side,0xffffff,uv)
}

export function suspended(b:MeshWriter,x:number,y:number,z:number,width:number,front:Sign,back:Sign) {
  const h=width/4
  b.use('metal').box(x,y,z,width+.026,h+.026,.064,0x3f4036,0,['+z','-z'])
  for(const sign of [-1,1]) {
    b.box(x+sign*(width/2+.006),y,z,.014,h+.025,.068,0x454535)
    b.box(x,y+sign*(h/2+.006),z,width,.014,.068,0x48483a)
  }
  b.box(x,y-h/2-.012,z,width+.034,.014,.076,0xb7aa87)
  for(const side of [-1,1]) {
    const sx=x+side*width*.365
    b.tube([sx,y+h/2,z],[sx,3.41,z],.014,0x69685c,8,false)
    b.box(sx,3.4,z,.104,.04,.096,0x363e36)
    b.box(sx,y+h/2+.025,z,.058,.041,.052,0x555744)
  }
  panel(b,front,x,y,z+.033,width,h,'+z')
  panel(b,back,x,y,z-.033,width,h,'-z')
}
