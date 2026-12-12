import { type Player } from '../game/player.ts'
import { CATCH_CHANCE } from '../game/dive.ts'
import { GAP, WIDTH, clamp } from '../game/layout.ts'
import { random } from '../world/paint.ts'
import { el, fill, key } from './icons.ts'
import './chasm.css'

export const catchPercent=Math.round(CATCH_CHANCE*100)+'%'
export const chasmHud=`
  <div id="rail-prompt" hidden>
    <button id="jump-rail" data-action="jump" aria-keyshortcuts="Space">${key('Space')}Jump over rail</button>
    <button id="grab" data-action="interact" aria-keyshortcuts="E" hidden>${key('E')}<span id="grab-side"></span></button>
    <small>${catchPercent} chance of catching a rail</small>
  </div>
  <div id="fall-meter" hidden>
    <div class="descent"><span class="caps">Free fall</span><span id="fall-speed"></span><span id="fall-floors"></span></div>
    <div class="span">
      <span id="home-edge"></span><span class="gap"><i id="crossing"></i></span><span id="far-edge"></span>
    </div>
    <div class="steering"><span class="steer-keys">WASD</span><span class="steer-stick">Move the stick</span> to steer toward either rail</div>
  </div>
  <div id="impact" hidden>
    <canvas id="spatter" width="0" height="0" aria-hidden="true"></canvas>
    <span id="died" hidden>You died</span>
  </div>
  <div id="blackout" hidden></div>`

function drawSpatter() {
  const surface=el<HTMLCanvasElement>('spatter')
  surface.width=1440
  surface.height=960
  const c=surface.getContext('2d')!
  const rand=random(811)
  for(let j=0;j<76;j++) {
    const a=rand()*Math.PI*2
    const x=Math.cos(a),y=Math.sin(a)
    const r=(.6+rand()*.52)/Math.max(Math.abs(x),Math.abs(y))
    const cx=720*(1+x*r),cy=480*(1+y*r)
    c.fillStyle=['#370102','#70100b','#901209','#420102'][j%4]
    for(let k=0;k<43;k++) {
      const radius=rand()**4*(k===0?39:8)+.72
      c.globalAlpha=.34+rand()*.57
      c.beginPath()
      c.ellipse(cx+(rand()-.5)*192,cy+(rand()-.5)*135,radius*(1+rand()**3*2.6),radius,a,0,Math.PI*2)
      c.fill()
    }
  }
}

export class ChasmHud {
  private painted=false
  private clock=document.querySelector<HTMLButtonElement>('.time-display')!

  update(root:HTMLElement,p:Player) {
    const d=p.dive
    root.classList.toggle('airborne',d.active)
    root.classList.toggle('injured',d.incapacitated)
    this.clock.disabled=d.active
    el('rail-prompt').hidden=!(d.canJump || d.canGrab)
    el('jump-rail').hidden=!d.canJump
    el('grab').hidden=!d.canGrab
    if(d.canGrab)fill(el('grab-side'),'Grab rail · Side '+d.targetSide)
    el('fall-meter').hidden=!d.flying
    if(d.flying) {
      const other=p.floor.side==='A'?'B':'A'
      const x=clamp(p.x-WIDTH,0,GAP)
      fill(el('fall-speed'),Math.round(d.speed)+' m/s')
      fill(el('fall-floors'),d.floors.toLocaleString('en-US')+(d.floors===1?' floor':' floors'))
      fill(el('home-edge'),p.floor.side+' · '+x.toFixed(1)+' m')
      fill(el('far-edge'),(GAP-x).toFixed(1)+' m · '+other)
      el('crossing').style.left=x/GAP*100+'%'
    }
    const impact=el('impact')
    impact.hidden=!d.blood
    if(d.blood) {
      if(!this.painted) {
        drawSpatter()
        this.painted=true
      }
      const pulse=.8+.2*Math.pow(Math.cos(d.age*4),6)
      impact.style.opacity=String(d.blood*pulse)
      el('died').hidden=d.phase!=='dead'
      el('died').style.opacity=String(clamp((d.age-.28)*2,0,1))
    }
    el('blackout').hidden=!d.fade
    if(d.fade)el('blackout').style.opacity=String(d.fade)
  }
}
