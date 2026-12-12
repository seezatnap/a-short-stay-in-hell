import { Library, same, type Address, type Floor } from '../books/address.ts'
import { type View } from './player.ts'
import { Session, requests, timeLabel } from './session.ts'
import { Input } from './input.ts'
import { CATCH_CHANCE, TERMINAL } from './dive.ts'
import { World } from '../world/scene.ts'
import { Sound } from './audio.ts'
import { readOptions, saveOptions, type Settings } from './options.ts'
import { Hud } from '../ui/hud.ts'
import { Reader } from '../ui/reader.ts'
import { Panels, type Panel } from '../ui/panels.ts'
import { el } from '../ui/icons.ts'
import { station } from './layout.ts'
import { setAnalytics } from '../analytics.ts'

function address(a:Address|null) {
  if(!a)return null
  return {floor:a.floor.label,side:a.floor.side,aisle:a.aisle.offset??a.aisle.label,shelf:a.shelf,slot:a.slot}
}
const pretty=(v:number)=>Math.round(v*1000)/1000
const dialogs: Panel[]=['pause','time','bed','help','settings','catalogue','kiosk','rules']

export class Game {
  session=new Session()
  private library=new Library()
  private sound=new Sound()
  private hud=new Hud()
  private overlay=el('overlay')
  private options=readOptions()
  private reader=new Reader(this.session,this.library,this.overlay,()=>this.sound.page())
  private panels=new Panels(this.session,this.library,this.overlay,this.options)
  private input:Input
  world:World
  private last=0
  private lastFloor:Floor=this.session.player.floor
  private lastLight=true
  private dirty=true
  private still=0
  private manual=false
  private samples:number[]=[]
  private frames=0
  private fps=0
  private fpsStart=0
  private triggered=false

  get mode(){return this.reader.address?'reader':this.panels.view||'playing'}

  constructor(canvas:HTMLCanvasElement) {
    const p=this.session.player
    // Keep both the aisle sign and the void in the opening view on a phone.
    p.yaw*=Math.min(1,Math.max(.26,(innerWidth/innerHeight-.25)/.95))
    this.world=new World(canvas)
    this.input=new Input(canvas,p,this.world.camera,{
      playing:()=>this.mode==='playing', keyboard:e=>this.menuKey(e), dispatch:name=>this.act(name),
      interact:ray=>this.interact(ray), sensitivity:()=>this.options.sensitivity,
      audio:()=>{this.triggered=true;this.sound.unlock()},notify:text=>this.hud.notify(text)
    })
    this.apply()
    this.overlay.addEventListener('input',e=>this.change(e.target as HTMLInputElement))
    window.addEventListener('resize',()=>{
      this.world.resize()
      this.reader.resize()
      this.dirty=true
      this.render(0)
    })
    document.addEventListener('fullscreenchange',()=>{
      if(this.mode==='pause')this.panels.open('pause')
    })
    document.addEventListener('visibilitychange',()=>{
      this.last=0
      this.input.clear()
      this.sound.update(0,false,false,this.session.light,p.x,document.hidden)
    })
    this.render(0)
    requestAnimationFrame(t=>this.frame(t))
    setAnalytics(this.options.analytics)
  }

  private apply() {
    const opt=this.options
    const p=this.session.player
    p.motion=opt.bob?1:0
    p.sprintSpeed=opt.sprintSpeed
    this.session.rate=opt.rate
    if(this.sound.muted!==opt.muted)this.sound.toggle()
    const scale=opt.quality==='low'?.62:opt.quality==='normal'?.8:1
    if(this.world.fov!==opt.fov||this.world.quality!==scale) {
      this.world.fov=opt.fov
      this.world.quality=scale
      this.world.resize()
    }
    this.dirty=true
  }

  private change(node:HTMLInputElement) {
    const k=node.dataset.option as keyof Settings
    if (!k)return
    if(k==='bob')this.options.bob=node.checked
    else if(k==='analytics') {
      this.options.analytics=node.checked
      setAnalytics(node.checked)
    }
    else if(k==='muted')this.options.muted=!node.checked
    else if(k==='quality')this.options.quality=node.value
    else this.options[k]=Number(node.value)
    const output=this.overlay.querySelector(`output[for="${k}"]`)
    if(output)output.textContent=node.value+(node.dataset.unit||'')
    this.apply()
    saveOptions(this.options)
  }

  private stop() {
    if(this.mode==='playing')this.input.release()
    this.sound.update(0,false,false,this.session.light,this.session.player.x,true)
    this.hud.root.hidden=true
    el('scene').inert=true
    this.session.player.velocity=0
    this.dirty=true
  }

  private show(view:Panel) {
    this.stop()
    this.panels.open(view)
  }

  private read(a:Address) {
    this.stop()
    this.panels.close()
    void this.reader.open(a)
  }

  private resume() {
    if(this.mode==='playing')return
    this.reader.close()
    this.panels.close()
    this.hud.root.hidden=false
    this.overlay.replaceChildren()
    this.overlay.className=''
    el('scene').inert=false
    this.input.resume()
    this.last=0
    this.dirty=true
    this.still=0
  }

  private menuKey(e:KeyboardEvent) {
    if(e.code==='Escape') {
      this.resume()
      return true
    }
    if(this.mode==='reader') {
      if(this.reader.key(e))return true
      if(e.target===el('number'))return false
      if(!e.repeat&&e.code==='KeyE'){this.resume();return true}
      if(e.code==='KeyT'||e.code==='KeyB'){
        if(!e.repeat)this.act(this.reader.holding?'close':'take')
        return true
      }
    }
    if(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)return false
    if(((e.code==='KeyC'||e.code==='Tab') && this.mode==='catalogue')||(e.code==='KeyH'&&this.mode==='help')||
      (e.code==='KeyP'&&this.mode==='pause')||(e.code==='KeyT'&&this.mode==='time')){
      if(!e.repeat)this.resume()
      return true
    }
    if(!e.repeat&&e.code==='KeyF') { this.act('fullscreen');return true }
    return false
  }

  private interact(ray?:View) {
    const s=this.session
    const dive=s.player.dive
    if(dive.active) {
      if(dive.canGrab && dive.grab()) {
        this.input.clear()
        this.sound.impact(dive.phase==='caught')
        this.dirty=true
      }
      return
    }
    const hit=s.hit(ray)
    if(!hit) {
      if(!ray && s.player.pick()?.kind!=='submit')this.hud.notify('Aim at a nearby book or a station fixture.')
      return
    }
    switch(hit.kind) {
      case 'book':this.read(hit.address);break
      case 'clock':this.show('time');break
      case 'kiosk':
        if(s.served>=0) {
          this.hud.notify(`${requests[s.served]} collected.`)
          this.sound.click()
          s.served=-1
          this.dirty=true
        } else this.show('kiosk')
        break
      case 'bed':case 'rules':this.show(hit.kind);break
      case 'mirror':this.hud.notify('The washroom is empty. Even the mirror says so.');break
      case 'drink':case 'sink':case 'shower':{
        const shower=hit.kind==='shower'
        const p=s.player,d=ray??p.facing
        this.world.station.water.start(hit.kind,p.x+d.x*hit.distance,p.z-station(p.z)+d.z*hit.distance)
        this.sound.water()
        s.elapse(shower?10:1)
        this.hud.notify(shower?'You take a shower. Ten minutes pass.':hit.kind==='sink'?'You wash your hands.':'You take a drink of cold water.')
        break
      }
    }
  }

  private act(name:string) {
    const s=this.session
    const touch=matchMedia('(pointer:coarse)').matches
    this.dirty=true
    const dive=s.player.dive
    if(dive.active) {
      if(dive.incapacitated && name!=='sound' && name!=='fullscreen')return
      if(!['pause','close','sound','help','look','fullscreen','settings','interact'].includes(name))return
    }
    if(this.mode==='reader'&&this.reader.act(name))return
    if(dialogs.includes(name as Panel)) {this.show(name as Panel);return}
    switch(name) {
      case 'jump':
        if(this.mode==='playing' && dive.jump()) {
          el('toast').hidden=true
          this.sound.drop()
          this.triggered=true
        }
        break
      case 'look':this.input.lock();break
      case 'interact':this.interact();break
      case 'close':this.resume();break
      case 'take-or-wait':
      case 'take':{
        const hit=this.reader.address ? null : s.hit()
        const book=this.reader.address ?? (hit?.kind==='book'?hit.address:null)
        if(!book) {
          if(name==='take-or-wait')this.show('time')
          break
        }
        const message=s.held?'Book swapped.':'Book taken.'
        if(!s.take(book))break
        this.resume()
        this.sound.slide()
        this.hud.notify(message+(touch?' Face the chasm at the rail to toss it.':' Press B to read or Q at the rail to toss it.'))
        break
      }
      case 'held':
        if(s.held)this.read(s.held)
        else this.hud.notify(touch?'Open a volume and choose Take book to carry it.':'Aim at a book and press T to take it.')
        break
      case 'return':
        if(!s.held){this.hud.notify('You aren’t carrying a book.');break}
        s.returnBook()
        this.resume()
        this.sound.slide()
        this.hud.notify('Book returned to its shelf.')
        break
      case 'toss':
        if(!s.held)this.hud.notify('Take a book from a shelf first.')
        else if(s.toss()) {
          this.world.thrown.toss(s.player)
          this.sound.drop()
          this.hud.notify('The book will return to its shelf at 6 AM.')
        } else this.hud.notify('Stand near the railing and face the chasm.')
        break
      case 'fullscreen':
        if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
        else if(document.fullscreenEnabled)void document.documentElement.requestFullscreen().catch(()=>this.hud.notify('Full screen is unavailable in this browser.'))
        else {this.resume();this.hud.notify('Full screen is unavailable in this browser.')}
        break
      case 'sound':
        this.sound.toggle()
        this.options.muted=this.sound.muted
        saveOptions(this.options)
        this.sound.click()
        break
      case 'guide-result':{
        const result=this.panels.found
        if(!result)break
        s.guideTo(result)
        this.resume()
        if(s.gone(result.address))this.hud.notify('This volume will return at 6 AM.')
        else if(s.held && same(s.held,result.address))this.hud.notify(touch?'You’re carrying this book. Tap Read to open it.':'You are carrying this book. Press B to read it.')
        else this.hud.notify(touch?'Follow the gold marker. Tap the catalogue to view the route.':'Follow the gold marker. Press C to view the route.')
        break
      }
      case 'stop-guide':
        s.guideTo(null)
        this.resume()
        break
      case 'save-result':this.panels.save();break
      case 'dawn':case 'hour':case 'night':{
        const restored=s.wait(name)
        if(restored)this.world.thrown.reset()
        this.resume()
        this.hud.notify(restored?'6 AM. The lights are on and the shelves are restored.':timeLabel(s.minutes)+' · Day '+s.day)
        this.sound.chime(s.light)
        break
      }
      default:
        if(name.startsWith('order-')) {
          s.served=Number(name.slice(6))
          this.resume()
          this.hud.notify('Your '+requests[s.served].toLowerCase()+' is ready. '+(touch?'Tap the hand to collect it.':'Press E to collect it.'))
          this.sound.chime()
        }
    }
  }

  private update(dt:number) {
    const s=this.session,p=s.player
    if(this.mode!=='playing')return
    const {forward,right}=this.input.step(dt)
    const dive=p.dive
    const inAir=dive.active
    const distance=inAir?0:p.move(dt,forward,right,this.input.sprinting)
    if(s.served>=0 && Math.abs(p.z-station(p.z))>8)s.served=-1
    if(this.triggered || this.manual || inAir) {
      let restored=false
      if(inAir) {
        const revision=s.revision,day=s.day
        const hurt=dive.incapacitated
        dive.update(s,dt,forward,right)
        restored=revision!==s.revision
        if(!hurt && dive.incapacitated)this.sound.impact(false)
        if(hurt && day!==s.day)this.sound.chime()
        if(hurt && !dive.incapacitated) {
          this.input.clear()
          this.dirty=true
        }
        if(!dive.active) {
          const floors=dive.floors.toLocaleString('en-US')
          this.hud.notify('6 AM · Fully healed · '+floors+(dive.floors===1?' floor':' floors')+' fallen',4200)
        }
      } else restored=s.elapse(dt*s.rate)
      if(restored)this.world.thrown.reset()
      if(this.lastLight!==s.light||restored) {
        this.lastLight=s.light
        this.dirty=true
        if(!inAir&&!this.manual)this.hud.notify(s.light?'6 AM. All discarded books have returned.':'10 PM. The lights go out.')
      }
      this.sound.update(distance,this.input.sprinting,p.zone!=='Aisle',s.light,p.x,dive.incapacitated && dive.phase!=='waking',dive.speed/TERMINAL)
    }
    if(this.lastFloor!==p.floor) {
      this.lastFloor=p.floor
      this.world.thrown.reset()
      s.revision++
      s.served=-1
      this.dirty=true
    }
  }

  private render(dt:number) {
    const s=this.session,p=s.player,c=this.world.camera
    const hit=s.hit()
    const change=this.dirty || (this.mode==='playing' && p.dive.active) || p.x!==c.position.x || p.z!==c.position.z || Math.abs(p.eye-c.position.y)>.0001 ||
      p.pitch!==c.rotation.x || p.yaw!==-c.rotation.y
    this.still=change?0:this.still+dt
    if(change || this.still<.37 || this.manual || (this.mode==='playing' && (this.world.thrown.active || Math.abs(p.z-station(p.z))<15))) {
      this.world.render(p,this.mode==='playing'?dt:0,hit?.kind==='book'?hit.address:null,s.missing,s.revision,s.light?1:0,s.minutes,s.served)
      this.dirty=false
    }
    if(this.mode==='playing')this.hud.update(s,hit,c,this.input.compact,this.sound.muted)
  }

  private frame(t:number) {
    const seconds=this.last?Math.max(0,(t-this.last)/1000):0
    this.last=t
    if(!this.manual&&!document.hidden) {
      const dt=Math.min(.1,seconds)
      this.update(dt)
      this.render(dt)
      if(!this.fpsStart)this.fpsStart=t
      this.frames++
      if(t-this.fpsStart>=1000) {
        this.fps=Math.round(this.frames*1000/(t-this.fpsStart))
        this.frames=0
        this.fpsStart=t
      }
      if (this.mode==='playing'&&this.still<.1 && this.options.quality==='auto'&&dt) {
        this.samples.push(dt)
        if(this.samples.length===56) {
          const mean=this.samples.reduce((a,b)=>a+b)/this.samples.length
          this.samples=[]
          let scale=this.world.quality
          if(mean>.024)scale=Math.max(.55,scale-.15)
          else if(mean<.0178)scale=Math.min(1,scale+.05)
          if(scale!==this.world.quality) {
            this.world.quality=scale
            this.world.resize()
            this.dirty=true
          }
        }
      }
    }
    requestAnimationFrame(time=>this.frame(time))
  }

  advance(ms:number) {
    if(!Number.isFinite(ms)||ms<0)return
    this.manual=true
    const dt=ms/1000
    this.update(dt)
    this.render(dt)
  }
  text() {
    const s=this.session,p=s.player,hit=s.hit()
    return JSON.stringify({
      mode:this.mode, coordinates:'Local metres rebased every 320 m. Signed aisle and station codes increase along +z on A and -z on B. +x toward railing, -x toward rooms, -z along initial corridor, y up. yaw in radians from -z toward +x.',
      player:{x:pretty(p.x),z:pretty(p.z),y:pretty(p.y),yaw:p.yaw,pitch:p.pitch,speed:pretty(p.velocity),
        floor:p.floor.label,side:p.floor.side,aisle:p.aisle.offset??p.aisle.label,station:p.stationLabel,zone:p.zone,stairs:p.flight,locked:this.input.locked},
      canJump:p.dive.canJump,
      dive:{phase:p.dive.phase,metres:pretty(p.dive.metres),floors:p.dive.floors,speed:pretty(p.dive.speed),
        edge:p.dive.flying?pretty(p.dive.edge):null,canGrab:p.dive.canGrab,catchChance:CATCH_CHANCE,
        roll:pretty(p.dive.roll),eye:pretty(p.eye),fade:pretty(p.dive.fade),blood:pretty(p.dive.blood),pool:pretty(p.dive.pool)},
      environment:{day:s.day,time:timeLabel(s.minutes),minutes:pretty(s.minutes),light:s.light,stationZ:station(p.z),railX:3.583,spinesX:0,station:'z ±8 m. Stairs at x=-5.25, z=-6.86 up and -4.95 down, turn at x=-9.5. Clock and submission on z=-7.86 wall.'},
      hit:hit?{kind:hit.kind,action:s.action(hit),distance:pretty(hit.distance),address:hit.kind==='book'?address(hit.address):undefined}:null,
      reader:this.reader.address?{address:address(this.reader.address),loaded:!!this.reader.bytes,page:this.reader.page,
        start:this.reader.start,spread:this.reader.spread,total:410,zoom:this.reader.zoom}:null,
      held:address(s.held),discarded:s.discarded.map(address),canToss:s.canToss,fallingBook:this.world.thrown.active,order:requests[s.served]||null,
      guide:s.guide?{destination:address(s.guide.address),match:s.guide.match,waypoint:s.waypoint()}:null,
      message:el('toast').hidden?'':el('toast').textContent,muted:this.sound.muted,
      render:{fps:this.fps,scale:this.world.quality,calls:this.world.renderer.info.render.calls,triangles:this.world.renderer.info.render.triangles}
    })
  }
}
