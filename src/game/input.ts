import * as T from 'three'
import { el } from '../ui/icons.ts'
import { clamp } from './layout.ts'
import type { Player, View } from './player.ts'

type Actions={
  playing:()=>boolean, interact:(ray?:View)=>void, dispatch:(s:string)=>void,
  keyboard:(e:KeyboardEvent)=>boolean, sensitivity:()=>number, audio:()=>void, notify:(s:string)=>void
}

/** Keyboard and relative mouse controls. Drag-to-look works in embedded
 * browsers that restrict pointer capture, with independent multitouch movement. */
export class Input {
  private a:Actions
  private canvas:HTMLCanvasElement
  private p:Player
  private camera:T.Camera
  private keys=new Set<string>()
  private stickX=0
  private stickY=0
  private stickId=-1
  private stickSprint=false
  private dragId=-1
  private startX=0
  private startY=0
  private lastX=0
  private lastY=0
  private dragging=false
  private restoreLock=false
  private manualExit=false
  private warned=false
  private stick=el('stick')
  private stickKnob=el('stick').querySelector('i')!
  lastUse=0
  active=false
  compact=false

  get locked(){return document.pointerLockElement===this.canvas}
  get sprinting(){return this.stickSprint||this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')}

  constructor(canvas:HTMLCanvasElement,p:Player,camera:T.Camera,actions:Actions) {
    this.a=actions
    this.p=p
    this.camera=camera
    this.canvas=canvas
    window.addEventListener('blur',()=>this.clear())
    window.addEventListener('keydown',e=>this.down(e))
    window.addEventListener('keyup',e=>this.keys.delete(e.code))
    window.addEventListener('pointerdown',()=>this.a.audio(),true)
    document.addEventListener('pointerlockchange',()=>{
      if(this.locked){
        this.manualExit=false
        this.dragId=-1
        this.active=true
        if(!this.a.playing())this.free()
      } else {
        this.clear()
        if(!this.manualExit && this.a.playing()) {
          this.a.dispatch('pause')
          this.restoreLock=true
        }
        this.manualExit=false
      }
    })
    document.addEventListener('pointerlockerror',()=>this.pointerError())
    document.addEventListener('mousemove',e=>{
      if(this.locked && this.a.playing()) {
        this.p.look(e.movementX*.0021*this.a.sensitivity(),-e.movementY*.0021*this.a.sensitivity())
      }
    })
    canvas.addEventListener('pointerdown',e=>this.start(e))
    canvas.addEventListener('pointermove',e=>this.drag(e))
    canvas.addEventListener('pointerup',e=>this.end(e))
    canvas.addEventListener('pointercancel',()=>{this.dragId=-1})
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    this.stick.addEventListener('pointerdown',e=>{
      if(this.stickId!==-1)return
      this.stick.setPointerCapture(e.pointerId)
      this.stickId=e.pointerId
      this.moveStick(e)
    })
    this.stick.addEventListener('pointermove',e=>this.moveStick(e))
    this.stick.addEventListener('lostpointercapture',()=>this.clearStick())
    document.addEventListener('click',e=>{
      const target=e.target as HTMLElement
      const action=target.closest<HTMLElement>('[data-action]')
      if(action && !action.hasAttribute('disabled')) {
        e.preventDefault()
        this.a.dispatch(action.dataset.action!)
      } else if(target===el('overlay'))this.a.dispatch('close')
    })
  }

  private moveStick(e:PointerEvent) {
    if(this.stickId!==e.pointerId)return
    const box=this.stick.getBoundingClientRect()
    const r=box.width/2
    const x=(e.clientX-box.left-r)/r,y=(e.clientY-box.top-r)/r
    const length=Math.hypot(x,y)
    this.stickX=clamp(x/Math.max(.56,length),-1,1)
    this.stickY=clamp(y/Math.max(.56,length),-1,1)
    this.stickSprint=length>.93
    this.stickKnob.style.transform=`translate(${this.stickX*r*.62}px,${this.stickY*r*.62}px)`
    this.active=true
  }

  private clearStick() {
    this.stickId=-1
    this.stickX=this.stickY=0
    this.stickSprint=false
    this.stickKnob.style.transform=''
  }

  clear() {
    this.keys.clear()
    this.clearStick()
    this.dragId=-1
  }

  private pointerError() {
    if(this.warned || !this.a.playing())return
    this.warned=true
    this.a.notify('Drag to look around, or use the arrow keys.')
  }

  lock() {
    if(this.locked || !this.a.playing())return
    this.active=true
    this.canvas.focus({preventScroll:true})
    try { this.canvas.requestPointerLock()?.catch(()=>this.pointerError()) }
    catch {this.pointerError()}
  }
  private free() {
    if(this.locked) {
      this.manualExit=true
      document.exitPointerLock()
    }
  }

  release() {
    this.restoreLock=this.locked
    this.free()
    this.clear()
  }

  resume() {
    this.clear()
    this.canvas.focus({preventScroll:true})
    if(this.restoreLock)this.lock()
    this.restoreLock=false
  }

  private start(e:PointerEvent) {
    if(!this.a.playing()||this.dragId!==-1||e.button!==0)return
    if(this.locked) {this.a.interact();return}
    this.canvas.setPointerCapture(e.pointerId)
    this.dragId=e.pointerId
    this.startX=this.lastX=e.clientX
    this.startY=this.lastY=e.clientY
    this.dragging=false
    e.preventDefault()
  }
  private drag(e:PointerEvent) {
    if(this.dragId!==e.pointerId||this.locked||!this.a.playing())return
    if(!this.dragging && Math.hypot(e.clientX-this.startX,e.clientY-this.startY)<4)return
    this.dragging=true
    const speed=this.a.sensitivity()*(e.pointerType==='touch'?.0054:.004)
    this.p.look((e.clientX-this.lastX)*speed,(this.lastY-e.clientY)*speed)
    this.lastX=e.clientX
    this.lastY=e.clientY
    this.active=true
  }
  private end(e:PointerEvent) {
    if(this.dragId!==e.pointerId || !this.a.playing())return
    this.dragId=-1
    if(this.dragging || this.locked)return
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),this.camera)
    const d=ray.ray.direction
    if(this.p.pick(d))this.a.interact(d)
    else if(e.pointerType==='mouse')this.lock()
  }

  private down(e:KeyboardEvent) {
    if(e.altKey||e.metaKey||e.ctrlKey)return
    this.a.audio()
    if(!this.a.playing()) {
      if(this.a.keyboard(e))e.preventDefault()
      return
    }
    const code=e.code
    if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(code)){
      e.preventDefault()
      this.keys.add(code)
      this.active=true
      return
    }
    const shortcut:Record<string,string>={
      KeyE:'interact',Space:this.p.dive.active||this.p.dive.canJump?'jump':'interact',KeyB:'held',KeyQ:'toss',KeyR:'return',KeyF:'fullscreen',
      KeyT:'take-or-wait',KeyM:'sound',KeyH:'help',KeyP:'pause',Escape:'pause',Tab:'catalogue',KeyC:'catalogue'
    }
    if(shortcut[code]) {
      e.preventDefault()
      if(!e.repeat)this.a.dispatch(shortcut[code])
    }
  }

  step(dt:number) {
    const k=this.keys
    const yaw=Number(k.has('ArrowRight'))-Number(k.has('ArrowLeft'))
    const pitch=Number(k.has('ArrowUp'))-Number(k.has('ArrowDown'))
    if(yaw||pitch)this.p.look(yaw*dt*1.65,pitch*dt*1.25)
    const f=Number(k.has('KeyW'))-Number(k.has('KeyS'))-this.stickY
    const r=Number(k.has('KeyD'))-Number(k.has('KeyA'))+this.stickX
    if(this.active){
      this.lastUse+=dt
      this.compact=this.lastUse>7.5
    }
    return {forward:f,right:r}
  }
}
