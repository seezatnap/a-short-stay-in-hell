import { clamp } from './layout.ts'

/** Quiet synthesized ambience and short material sounds, created after a gesture. */
export class Sound {
  private ctx?:AudioContext
  private master?:GainNode
  private buzz?:GainNode
  private air?:GainNode
  private wind?:BiquadFilterNode
  private noise?:AudioBuffer
  private stepDistance=0
  private lastBuzz=0
  private lastAir=0
  muted=false

  unlock() {
    if(this.muted || !window.AudioContext)return
    if(this.ctx) {
      if(this.ctx.state==='suspended') void this.ctx.resume()
      return
    }
    const ctx=this.ctx=new AudioContext()
    this.master=ctx.createGain()
    this.master.gain.value=.49
    this.master.connect(ctx.destination)
    this.buzz=ctx.createGain()
    this.buzz.gain.value=0
    this.buzz.connect(this.master)
    for(const freq of [60,119.93,120.16,239.88]) {
      const node=ctx.createOscillator()
      const gain=ctx.createGain()
      node.frequency.value=freq
      gain.gain.value=freq>190?.11:freq<80?.36:.25
      node.connect(gain).connect(this.buzz)
      node.start()
    }
    const buffer=this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const channel=buffer.getChannelData(0)
    for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.loop=true
    const filter=this.wind=ctx.createBiquadFilter()
    filter.type='lowpass'
    filter.frequency.value=306
    this.air=ctx.createGain()
    this.air.gain.value=0
    source.connect(filter).connect(this.air).connect(this.master)
    source.start()
  }

  toggle() {
    this.muted=!this.muted
    this.unlock()
    if(this.ctx&&this.master)this.master.gain.setTargetAtTime(this.muted?0:.49,this.ctx.currentTime,.05)
  }

  private tone(hz:number,end:number,duration:number,level:number,delay=0) {
    const ctx=this.ctx
    if(!ctx||this.muted)return
    const t=ctx.currentTime+delay
    const o=ctx.createOscillator(), v=ctx.createGain()
    o.frequency.setValueAtTime(hz,t)
    o.frequency.exponentialRampToValueAtTime(end,t+duration)
    v.gain.setValueAtTime(0,t)
    v.gain.linearRampToValueAtTime(level,t+.012)
    v.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(v).connect(this.master!)
    o.start(t)
    o.stop(t+duration+.01)
  }

  private rustle(hz:number,duration:number,level:number,attack:number,delay=0) {
    const ctx=this.ctx
    if(!ctx||!this.noise||this.muted)return
    const n=ctx.createBufferSource(), f=ctx.createBiquadFilter(),v=ctx.createGain()
    const t=ctx.currentTime+delay
    n.buffer=this.noise
    f.type='bandpass'
    f.Q.value=.68
    f.frequency.setValueAtTime(hz,t)
    f.frequency.exponentialRampToValueAtTime(hz*.39,t+duration)
    v.gain.setValueAtTime(0,t)
    v.gain.linearRampToValueAtTime(level,t+attack)
    v.gain.exponentialRampToValueAtTime(.0001,t+duration)
    n.connect(f).connect(v).connect(this.master!)
    n.start(t,Math.random()*.7)
    n.stop(t+duration+.01)
  }

  page() {
    this.rustle(4300,.216,.067,.049)
    this.rustle(1850,.123,.083,.02,.113)
    this.tone(184,72,.15,.035,.164)
  }
  slide() {this.rustle(1280,.44,.085,.128);this.tone(117,49,.27,.14,.16)}
  drop() {this.rustle(1022,.56,.16,.124)}
  impact(caught:boolean) {
    const delay=caught?.56:0
    this.tone(534,128,.18,.11)
    this.rustle(3200,.22,.24,.01)
    this.tone(142,32,.59,.47,delay)
    this.rustle(640,.5,.51,.008,delay)
    this.rustle(2300,.49,.15,.026,delay+.04)
    for (const t of [.46,1.25,2.18]) {
      this.tone(74,42,.26,.19,delay+t)
      this.tone(68,36,.27,.11,delay+t+.145)
    }
  }
  click() {this.tone(755,377,.073,.045);this.rustle(1400,.084,.048,.005)}
  water() {this.rustle(2723,1.15,.112,.16);this.rustle(774,1.17,.15,.24,.07)}
  chime(ok=true) {
    this.tone(392,392,1,.13)
    this.tone(ok?587:311,ok?587:311,1.24,.104,.23)
    if(ok)this.tone(783.99,783.99,1.84,.062,.47)
  }

  update(distance:number,sprint:boolean,hard:boolean,lit:boolean,x:number,paused:boolean,wind=0) {
    if(!this.ctx||this.muted)return
    const t=this.ctx.currentTime
    const buzz=paused||!lit?0:.043
    const air=paused?0:.063+.087*clamp(x/3.6,0,1)+.46*wind
    if(this.lastBuzz!==buzz)this.buzz!.gain.setTargetAtTime(this.lastBuzz=buzz,t,.095)
    if(Math.abs(this.lastAir-air)>.0001){
      this.air!.gain.setTargetAtTime(this.lastAir=air,t,.15)
      this.wind!.frequency.setTargetAtTime(306+wind*1220,t,.13)
    }
    this.stepDistance+=distance
    if(this.stepDistance>(sprint?2.22:.862)) {
      this.stepDistance=0
      this.tone(hard?136:106,48,.176,hard?.107:.062)
      this.rustle(hard?890:470,.233,hard?.129:.115,.013)
      this.rustle(1768,.139,.021,.034,.044)
    }
  }
}
