import * as T from 'three'
import { type Player } from '../game/player.ts'
import { type Address } from '../books/address.ts'
import { Corridor } from './architecture.ts'
import { Stacks } from './stacks.ts'
import { Palette } from './materials.ts'
import { ThrownBooks } from './props.ts'
import { galleryWalls, Station } from './station.ts'
import { SPAN, station } from '../game/layout.ts'
import { MeshWriter } from './mesh.ts'
import { LandingPool } from './impact.ts'

export class World {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(68,1,.08,202)
  palette: Palette
  stacks: Stacks
  corridor: Corridor
  station: Station
  private galleries: ReturnType<typeof galleryWalls>
  thrown: ThrownBooks
  private pool=new LandingPool()
  private wall?: T.Group
  dayColor = new T.Color()
  quality = 1
  fov = 68

  constructor(canvas:HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
    this.palette = new Palette()
    this.corridor = new Corridor(this.palette)
    this.stacks = new Stacks(this.palette)
    this.station = new Station(this.palette)
    this.galleries=galleryWalls(this.palette)
    this.thrown=new ThrownBooks(this.palette)
    this.scene.add(this.corridor,this.stacks,this.station,this.thrown,this.pool,this.galleries)
    this.camera.rotation.order='YXZ'
    this.resize()
  }

  resize() {
    const w=window.innerWidth,h=window.innerHeight
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65,Math.sqrt(3100000/(w*h)))*this.quality)
    this.renderer.setSize(w,h,false)
    this.camera.aspect=w/h
    this.camera.fov=this.fov + Math.max(0,1.3-w/h)*19
    this.camera.updateProjectionMatrix()
  }

  render(player:Player, dt:number, aim:Address|null, missing:Address[], revision:number, light:number, minutes:number, served:number) {
    const {x,eye,z,pitch,yaw,floor} = player
    this.camera.position.set(x,eye,z)
    this.camera.rotation.set(pitch,-yaw,player.dive.roll,'YXZ')
    this.palette.daylight.value=light
    const f=this.palette.fogTint.value
    this.dayColor.setRGB(f.x,f.y,f.z,T.SRGBColorSpace).multiplyScalar(.01+.99*light)
    this.renderer.setClearColor(this.dayColor)
    this.corridor.update(z,player.dive)
    const end=player.wallZ
    if(end!==null) {
      if(!this.wall) {
        this.wall=new MeshWriter('concrete').face(0,0,0,SPAN+2,416,'+z',0xd2cabb,[0,0,10,416]).build(this.palette.list)
        this.scene.add(this.wall)
      }
      this.wall.visible=true
      this.wall.position.set(SPAN/2,0,end)
      this.wall.rotation.y=end>0?Math.PI:0
    } else if(this.wall)this.wall.visible=false
    this.galleries.position.z=station(z)
    this.galleries.update(player.dive)
    this.pool.update(player,light)
    this.stacks.visible=this.thrown.visible=!player.dive.outside
    if(player.dive.outside)this.station.visible=false
    else {
      this.stacks.update(z,floor,player.anchor,aim,missing,revision,dt)
      this.station.update(player,minutes)
      this.thrown.update(player,dt)
      this.station.tray.update(served,dt)
      this.station.water.step(dt,light>0)
    }
    this.renderer.render(this.scene,this.camera)
  }
}
