import * as T from 'three'
import { LANDING_X } from '../game/dive.ts'
import type { Player } from '../game/player.ts'
import { random, texture, type Draw } from './paint.ts'

// Carpet soaks up the edge first. Larger drops leave dark rims and a
// smaller glint where the fluorescent tubes reflect in the wet surface.
const stain:Draw=(c,w,h)=>{
  const rand=random(6913)
  c.translate(w/2,h/2)
  const drop=(x:number,y:number,r:number,length:number,theta:number)=>{
    c.beginPath()
    c.ellipse(x,y,r*length,r,theta,0,Math.PI*2)
    c.fillStyle=rand()>.4?'#500609f5':'#80100cee'
    c.fill()
    if(r<3)return
    c.beginPath()
    c.ellipse(x,y-r*.5,r*.52,r*.11,theta*.12,0,Math.PI*2)
    c.fillStyle='#ffa38988'
    c.fill()
  }
  for(let i=0;i<100;i++) {
    const a=rand()*Math.PI*2
    const rad=112+rand()*300
    const x=Math.cos(a)*rad, y=Math.sin(a)*rad
    for(let k=0;k<9;k++) {
      const r=k===0?4+rand()**3*17:1+rand()**3*6
      drop(x+(rand()-.5)*132,y+(rand()-.5)*106,r,1+rand()**5*1.65,a)
    }
  }
  const outline=new Path2D()
  for(let j=0;j<=600;j++) {
    const a=j*Math.PI/300
    const r=1+.081*Math.sin(a*5)+.097*Math.sin(a*3)+.041*Math.cos(a*11)+
      .038*Math.sin(a*19)+.028*Math.sin(a*39)+rand()*.031
    const x=224*r*Math.cos(a),y=204*r*Math.sin(a)
    outline.lineTo(x,y)
    if(rand()>.85)drop(x,y,rand()**2*16,1+rand()*3,a)
  }
  outline.closePath()
  c.strokeStyle='#450508be'
  c.lineWidth=10
  c.stroke(outline)
  const grad=c.createRadialGradient(0,40,16,0,20,248)
  grad.addColorStop(0,'#200104')
  grad.addColorStop(.68,'#520007')
  grad.addColorStop(.85,'#830a0c')
  grad.addColorStop(1,'#600409ed')
  c.fillStyle=grad
  c.fill(outline)
  c.save()
  c.clip(outline)
  for(let i=0;i<4900;i++) {
    const x=(rand()-.5)*520,y=(rand()-.5)*520
    const shimmer=Math.abs(x-75-14*Math.cos(y*.037)) < rand()*35+9
    c.fillStyle=shimmer?'#ffc0a539':'#c324251f'
    c.fillRect(x,y,rand()*8,rand()*2.4)
  }
  c.restore()
}

export class LandingPool extends T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial> {
  constructor() {
    const map=texture(1024,1024,stain,8,false)
    map.colorSpace=T.SRGBColorSpace
    super(new T.PlaneGeometry(2.46,2.46),new T.MeshBasicMaterial({
      map,transparent:true,depthWrite:false
    }))
    this.rotation.x=-Math.PI/2
    this.visible=false
  }

  update(p:Player,light:number) {
    const t=p.dive.pool
    this.visible=t>0
    if(!this.visible)return
    const size=.65+.35*t
    const forward=Math.cos(p.yaw)>0?-1:1
    this.position.set(LANDING_X+.042,.003,p.z+forward*.47)
    this.material.color.setScalar(light?1:.11)
    this.material.opacity=Math.min(1,t*6)
    this.scale.set(size,size,1)
  }
}
