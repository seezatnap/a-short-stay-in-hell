import * as T from 'three'
import { same, two, locationCode } from '../books/address.ts'
import { aisleAt, mod, PITCH, station } from '../game/layout.ts'
import { type Session, timeLabel } from '../game/session.ts'
import { type Hit } from '../game/player.ts'
import { el, fill, icon, iconButton, key } from './icons.ts'
import { ChasmHud, chasmHud } from './chasm.ts'

const mark = `<div class="brand-mark">${icon('mark',41)}</div>`
export const title = 'A Short Stay <i>in</i> Hell'
export const bookLink = `<a class="book-link" href="https://www.amazon.com/dp/B007LQ81HK" target="_blank" rel="noopener noreferrer" title="View the book on Amazon in a new tab">The Book${icon('external',15)}</a>`
export const wasd = `<span class="keys">${['W','A','S','D'].map(key).join('')}</span>`
const control = (action:string,keys:string,label:string) => `<button type="button" tabindex="-1" data-action="${action}" class="hint">${keys}<span>${label}</span></button>`

export class Hud {
  root=el('hud')
  private chasm:ChasmHud
  private lastLight:boolean|null=null
  private lastMute:boolean|null=null
  private timer=0
  private lastInteract=''
  private anchor=new T.Vector3()
  constructor() {
    this.root.innerHTML=`
      <div class="shade"></div>
      <header>
        <div class="identity">${mark}
          <div><h1>${title}</h1>
            <div class="location caps"><span id="location-floor"></span><em></em><span id="location-zone"></span></div>
          </div>
          ${bookLink}
        </div>
        <div class="time-strip">
          <button class="time-display" data-action="time" title="Wait or rest">
            <span id="sun"></span><span id="time"></span><span class="time-divider"></span><span id="day" class="caps"></span>
          </button>
          <div class="toolbar">
            ${iconButton('sound','sound','Sound (M)')}
            ${iconButton('pause','pause','Pause and controls (Esc)')}
          </div>
        </div>
      </header>
      <div class="reticle"></div>
      <div id="prompt" hidden>
        <div class="prompt-actions">
          <button data-action="interact"><span class="prompt-key">${key('E')}</span><span id="verb"></span></button>
          <button id="take-target" data-action="take" aria-keyshortcuts="T" hidden><span class="prompt-key">${key('T')}</span><span id="take-verb"></span></button>
        </div>
        <div id="coordinates"></div>
      </div>
      <div id="waypoint" hidden><i></i><span id="wp-label"></span></div>
      <div id="toast" role="status" aria-live="polite" hidden></div>
      <div id="night" hidden>Lights out <button data-action="dawn">${key('T')} Wait until 6 AM</button></div>
      <div id="inventory" hidden></div>
      <nav class="control-strip" aria-label="Game controls">
        ${control('help',wasd,'Move')}
        ${control('look',icon('mouse',23),'Look')}
        ${control('help',key('Shift'),'Sprint')}
        ${control('interact',key('E'),'Interact')}
        ${control('catalogue',key('Tab'),'Catalogue')}
        ${control('pause',key('Esc'),'Menu')}
      </nav>
      <div class="small-hints">
        ${control('catalogue',key('Tab'),'Catalogue')}
        ${control('help',key('H'),'Controls')}
      </div>
      <div class="touch-only">
        <div id="stick"><i></i></div>
        <button class="touch-use" data-action="interact" aria-label="Interact">${icon('hand',26)}</button>
        <button class="touch-catalogue" data-action="catalogue" aria-label="Catalogue">${icon('search',24)}</button>
      </div>
      ${chasmHud}`
    this.chasm=new ChasmHud()
  }

  notify(message:string,duration=3100) {
    window.clearTimeout(this.timer)
    const toast=el('toast')
    fill(toast,message)
    toast.hidden=false
    this.timer=window.setTimeout(()=>toast.hidden=true,duration)
  }

  update(s:Session,hit:Hit|null,camera:T.PerspectiveCamera,compact:boolean,muted:boolean) {
    const p=s.player
    this.chasm.update(this.root,p)
    this.root.classList.toggle('compact',compact)
    this.root.classList.toggle('targeting',!!hit)
    this.root.classList.toggle('carrying',!!s.held)
    this.root.classList.toggle('collecting',hit?.kind==='kiosk' && s.served>=0)
    if(this.lastLight!==s.light) {
      this.lastLight=s.light
      el('sun').innerHTML=icon(s.light?'sun':'moon',21)
      el('night').hidden=s.light
      this.root.classList.toggle('dark',!s.light)
    }
    if(this.lastMute!==muted) {
      this.lastMute=muted
      const sound=this.root.querySelector<HTMLButtonElement>('[data-action="sound"]')!
      sound.innerHTML=icon(muted?'mute':'sound')
      sound.setAttribute('aria-label',muted?'Enable sound':'Mute sound')
      sound.title=muted?'Enable sound (M)':'Mute sound (M)'
    }
    fill(el('time'),timeLabel(s.minutes))
    fill(el('day'),'Day '+two(s.day))
    fill(el('location-floor'),'Floor '+p.floor.label+(p.dive.flying?'':' · '+p.floor.side))
    const zone=p.zone
    const loc=zone==='Aisle'?'Aisle '+locationCode(aisleAt(p.z)):zone==='Station'?'Station '+locationCode(mod(station(p.z)/PITCH,19)):zone
    fill(el('location-zone'),loc)
    const coords=hit?.kind==='book'?`Aisle ${locationCode(hit.address.aisle)} · Shelf ${locationCode(hit.address.shelf)} · Slot ${locationCode(hit.address.slot)}`:''
    const verb=s.action(hit)
    const take=hit?.kind==='book'?(s.held?'Swap':'Take'):''
    const signature=verb+coords+take
    if(signature!==this.lastInteract) {
      this.lastInteract=signature
      fill(el('verb'),verb)
      fill(el('take-verb'),take)
      el('take-target').hidden=!take
      fill(el('coordinates'),coords)
      el('prompt').hidden=!hit
    }
    const inventory=el('inventory')
    const code=s.held?[s.held.floor.label,s.held.floor.side,s.held.aisle,s.held.shelf,s.held.slot,s.canToss].join('/'):''
    if(inventory.dataset.held!==code) {
      inventory.dataset.held=code
      inventory.hidden=!s.held
      if(s.held) inventory.innerHTML=`
        <div class="inventory-label">${icon('volume',24)} <span>Carrying <strong>${s.held.floor.side} · ${locationCode(s.held.aisle)} · ${locationCode(s.held.shelf)} · ${locationCode(s.held.slot)}</strong></span></div>
        ${control('held',key('B'),'Read')}${control('return',key('R'),'Return')}${s.canToss?control('toss',key('Q'),'Toss'):''}`
    }
    const wp=s.waypoint()
    const node=el('waypoint')
    if(!wp || (p.dive.canJump && s.destination?.floor.side!==p.floor.side)) {
      if(!node.hidden)node.hidden=true
      return
    }
    const a=this.anchor.set(wp.x,wp.y,wp.z)
    const distance=a.distanceTo(camera.position)
    a.project(camera)
    const edge=Math.max(.49,Math.min(.86,1-164/innerWidth))
    const vertical=a.z<=1 && Math.abs(a.x)<edge && Math.abs(a.y)>.72
    const off=a.z>1||Math.abs(a.x)>edge||vertical
    if(vertical) {
      a.y=a.y>0?.68:-.56
    } else if(off) {
      const angle=Math.atan2(wp.x-p.x,p.z-wp.z)-p.yaw
      a.x=Math.sin(angle)<0?-edge:edge
      a.y=.18
    }
    node.classList.toggle('up',vertical && a.y>0)
    node.classList.toggle('down',vertical && a.y<0)
    const target=s.destination
    const near=distance<3.65 && hit?.kind==='book' && !off
    node.hidden=!!(near && target && same(hit.address,target))
    node.classList.toggle('near',near)
    node.classList.toggle('off',off)
    node.classList.toggle('right',a.x>0)
    node.style.left=(50+a.x*50)+'%'
    node.style.top=(50-a.y*50)+'%'
    fill(el('wp-label'),wp.description+' · '+(distance<3?distance.toFixed(1):Math.ceil(distance))+' m')
  }
}
