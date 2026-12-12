import { PAGES, PAGE_BYTES, encodePosition, pageText, visibleMatch } from '../books/format.ts'
import { position, same, locationCode, type Address, type Library } from '../books/address.ts'
import type { Session } from '../game/session.ts'
import { el, fill, icon, iconButton } from './icons.ts'
import './reader.css'

export function download(name:string, data:Uint8Array) {
  const url=URL.createObjectURL(new Blob([new Uint8Array(data)],{type:'application/octet-stream'}))
  const anchor=document.createElement('a')
  anchor.href=url
  anchor.download=name
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function volumeName(a:Address) {
  return ['volume',a.floor.label,a.floor.side,locationCode(a.aisle),locationCode(a.shelf),locationCode(a.slot)].join('-')
}

export class Reader {
  address:Address|null=null
  bytes:Uint8Array|null=null
  page=1
  zoom=false
  single=false
  private match?:{offset:number,length:number}
  private generation=0
  private flips:Animation[]=[]
  private lastWheel=0
  private s:Session
  private books:Library
  private rustle:()=>void
  private root:HTMLElement

  constructor(s:Session, books:Library, overlay:HTMLElement, rustle:()=>void) {
    this.s=s
    this.books=books
    this.root=overlay
    this.rustle=rustle
  }

  get spread() {return !this.single && !this.zoom && innerWidth>=810 && innerHeight>410}
  get start() {return this.spread?this.page-(this.page-1)%2:this.page}
  get holding() {return !!(this.address && this.s.held && same(this.address,this.s.held))}

  async open(a:Address) {
    const version=++this.generation
    this.address=a
    this.s.lastBook=a
    this.bytes=null
    this.zoom=false
    const guide=this.s.guide
    this.match=guide && same(guide.address,a)?guide.match:undefined
    this.page=this.match?Math.floor(this.match.offset/PAGE_BYTES)+1:this.s.pageFor(a)
    this.root.className='reading'
    this.root.innerHTML=`
      <section class="reader" role="dialog" aria-modal="true" aria-label="Book reader">
        <div class="reader-bar">
          <div class="read-address">
            ${icon('book',29)}
            <div><span class="caps">Floor ${a.floor.label} · Side ${a.floor.side} · Aisle ${locationCode(a.aisle)}</span>
            <h2>Shelf <span>${locationCode(a.shelf)}</span> <i>·</i> Slot <span>${locationCode(a.slot)}</span></h2></div>
          </div>
          <div class="reader-actions">
            <button class="btn take" data-action="${this.holding?'return':'take'}" ${this.holding?'':'aria-keyshortcuts="T"'}>
              ${icon(this.holding?'back':this.s.held?'swap':'volume',17)} ${this.holding?'Return book':this.s.held?'Swap book':'Take book'}
              ${this.holding?'':'<kbd aria-hidden="true">T</kbd>'}</button>
            ${iconButton('save-book','download','Download book or location',19)}
            ${iconButton('close','close','Close book (Esc)')}
          </div>
          <div id="downloads" hidden>
            <button data-action="book-file">${icon('page',18)} Book text &nbsp; .txt</button>
            <button data-action="address-file">${icon('pin',18)} Shelf location &nbsp; .hell</button>
          </div>
        </div>
        <div class="book-stage">
          <div id="book-scroll">
            <div id="volume"><div id="pages"></div></div>
          </div>
          <button type="button" class="turn left" data-action="prev" aria-label="Previous page" title="Previous page (←)">${icon('prev',28)}</button>
          <button type="button" class="turn right" data-action="next" aria-label="Next page" title="Next page (→)">${icon('next',28)}</button>
        </div>
        <div class="reader-bottom">
          <div class="read-tools">
            ${iconButton('spread','page','Switch page layout (V)')}
            ${iconButton('zoom','zoom','Enlarge page (Z)')}
            ${this.match?iconButton('match','search','Return to matching text (C)'):''}
          </div>
          <div class="page-nav">
            <button type="button" data-action="prev" aria-label="Back" title="Back (←)">${icon('left',20)}</button>
            <form id="jump"><label for="number">Page</label>
              <input id="number" type="number" inputmode="numeric" min="1" max="${PAGES}" value="${this.page}" required aria-label="Page number">
              <span>/&nbsp; ${PAGES}</span></form>
            <button type="button" data-action="next" aria-label="Forward" title="Forward (→)">${icon('right',20)}</button>
          </div>
          <input id="scrub" type="range" min="1" max="${PAGES}" value="${this.page}" aria-label="Scrub through pages">
        </div>
        <div id="read-status" role="status"></div>
      </section>`
    const input=el<HTMLInputElement>('number')
    input.onfocus=()=>input.select()
    el<HTMLFormElement>('jump').onsubmit=e=>{
      e.preventDefault()
      this.go(input.valueAsNumber)
      input.blur()
    }
    input.onblur=()=>{
      if(input.validity.valid)this.go(input.valueAsNumber)
      else input.value=String(this.page)
    }
    const range=el<HTMLInputElement>('scrub')
    range.oninput=()=>this.go(range.valueAsNumber)
    const scroll=el('book-scroll')
    scroll.onwheel=e=>{
      if (this.zoom || e.ctrlKey || !e.deltaY)return
      e.preventDefault()
      const time=performance.now()
      if(time-this.lastWheel>175) {
        this.turn(e.deltaY>0?1:-1)
        this.lastWheel=time
      }
    }
    let touchX=0,touchY=0
    scroll.ontouchstart=e=>{
      touchX=e.touches[0].clientX
      touchY=e.touches[0].clientY
    }
    scroll.ontouchend=e=>{
      const dx=e.changedTouches[0].clientX-touchX
      const dy=e.changedTouches[0].clientY-touchY
      if(!this.zoom && Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy))this.turn(dx<0?1:-1)
    }
    scroll.ondblclick=()=>this.act('zoom')
    this.resize()
    this.rustle()
    try {
      const book=await this.books.read(a)
      if(this.generation!==version)return
      this.bytes=book
      this.paint()
    } catch(error) {
      if(this.generation===version)fill(el('read-status'),(error as Error).message)
    }
  }

  close() {
    if (this.address)this.s.mark(this.address,this.page)
    this.flips.forEach(anim=>anim.cancel())
    this.flips.length=0
    this.generation++
    this.address=null
    this.bytes=null
  }

  act(action:string) {
    if(!this.address)return false
    if(action!=='save-book')el('downloads').hidden=true
    switch(action) {
      case 'prev':this.turn(-1);break
      case 'next':this.turn(1);break
      case 'match':
        if(this.match) {
          this.go(Math.floor(this.match.offset/PAGE_BYTES)+1)
          this.centerMatch()
        }
        break
      case 'zoom':
        this.zoom=!this.zoom
        this.resize()
        break
      case 'spread':
        if(this.zoom) {this.zoom=false;this.single=false}
        else this.single=!this.single
        this.resize()
        break
      case 'save-book':el('downloads').hidden=!el('downloads').hidden;break
      case 'book-file':
        if(this.bytes)download(volumeName(this.address)+'.txt',this.bytes)
        break
      case 'address-file':
        download(volumeName(this.address)+'.hell',encodePosition(position(this.address)))
        break
      default:return false
    }
    return true
  }

  key(e:KeyboardEvent) {
    // An invalid character can erase a selected page number before the browser
    // rejects it. Keep reader shortcuts inert while editing this field.
    if(e.target===el('number'))return e.key.length===1 && !/[0-9]/.test(e.key)
    switch(e.code) {
      case 'ArrowRight':case 'PageDown':case 'KeyD':case 'Space':this.turn(1);break
      case 'ArrowLeft':case 'PageUp':case 'KeyA':this.turn(-1);break
      case 'Home':this.go(1);break
      case 'End':this.go(PAGES);break
      case 'KeyZ':if(!e.repeat)this.act('zoom');break
      case 'KeyV':if(!e.repeat)this.act('spread');break
      case 'KeyC':if(!e.repeat && this.match)this.act('match');break
      case 'KeyG':el('number').focus();break
      default:return false
    }
    return true
  }

  turn(dir:1|-1) {
    const n=this.start+dir*(this.spread?2:1)
    if(n>=1&&n<=PAGES)this.go(n,true)
  }

  go(n:number,animate=false) {
    if(!Number.isInteger(n)||n<1||n>PAGES||!this.address)return
    const start=this.start
    this.page=n
    if(animate&&start!==this.start)this.rustle()
    this.paint(animate ? Math.sign(this.start-start) : 0)
  }

  resize() {
    if(!this.address)return
    const stage=el('book-scroll')
    const width=stage.clientWidth
    const height=stage.clientHeight
    const margin=innerWidth<810?40:154
    const fit=Math.min((width-margin)/(this.spread?2:1),(height-29)/1.156)
    const w = Math.max(140,this.zoom?Math.max(810,fit*1.54):fit)
    const volume=el('volume')
    volume.style.setProperty('--pw',w+'px')
    volume.style.setProperty('--ph',w*1.156+'px')
    volume.classList.toggle('spread',this.spread)
    stage.classList.toggle('zoomed',this.zoom)
    const spreadButton=this.root.querySelector<HTMLButtonElement>('[data-action="spread"]')!
    spreadButton.hidden=innerWidth<810||innerHeight<=410
    spreadButton.innerHTML=icon(this.spread?'page':'book',20)
    const zoomButton=this.root.querySelector<HTMLButtonElement>('[data-action="zoom"]')!
    zoomButton.innerHTML=icon(this.zoom?'zoomOut':'zoom')
    zoomButton.setAttribute('aria-label',this.zoom?'Fit page':'Enlarge page')
    this.paint()
  }

  private paper(n:number,side:'left'|'right') {
    const a=this.address!
    const leaf=document.createElement('section')
    leaf.className='paper '+side
    leaf.setAttribute('aria-label','Page '+n)
    const odd=side==='left'
    leaf.innerHTML=`
      <div class="paper-head"><em></em>${odd?'Floor '+a.floor.label+' · Side '+a.floor.side+' · Aisle '+locationCode(a.aisle):'Shelf '+locationCode(a.shelf)+' &nbsp; / &nbsp; Slot '+locationCode(a.slot)}<em></em></div>
      <pre></pre><div class="folio">${n}</div>`
    if(this.bytes) {
      const body=leaf.querySelector('pre')!
      const text=pageText(this.bytes,n-1)
      const range=this.match && visibleMatch(this.match.offset,this.match.length,n-1)
      if(range) {
        const mark=document.createElement('mark')
        mark.textContent=text.slice(range.start,range.end)
        body.append(text.slice(0,range.start),mark,text.slice(range.end))
      } else body.textContent=text
    } else leaf.classList.add('empty')
    return leaf
  }

  private centerMatch() {
    if(this.zoom && this.match) {
      el('pages').querySelector('mark')?.scrollIntoView({block:'center',inline:'center'})
    }
  }

  private paint(direction=0) {
    if(!this.address)return
    this.flips.forEach(anim=>anim.cancel())
    this.flips.length=0
    const pages=el('pages')
    pages.querySelector('.leaf')?.remove()
    const outgoing=direction>0?pages.lastElementChild:pages.firstElementChild
    const still=direction>0?pages.firstElementChild:pages.lastElementChild
    const next=this.paper(this.start,'left')
    pages.replaceChildren(next)
    if(this.spread)pages.append(this.paper(this.start+1,'right'))
    if (outgoing && still && this.bytes && direction && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if(this.spread) {
        // The old receiving page stays put until the reverse of the sheet
        // covers it. Animate the faces independently so neither gets mirrored
        // when a browser flattens filtered 3D layers.
        const leaf=document.createElement('div')
        leaf.className='leaf'
        leaf.setAttribute('aria-hidden','true')
        const incoming=(direction>0?pages.firstElementChild:pages.lastElementChild)!.cloneNode(true) as HTMLElement
        leaf.append(still,outgoing,incoming)
        pages.append(leaf)
        const settings={duration:284,easing:'cubic-bezier(.36,.05,.58,.97)',fill:'both'} as const
        const front=outgoing.animate([
          {transform:'rotateY(0deg)',filter:'brightness(1)'},
          {transform:`rotateY(${-direction*90}deg)`,filter:'brightness(.8)',offset:.5},
          {transform:`rotateY(${-direction*90}deg)`,visibility:'hidden',offset:.50001},
          {transform:`rotateY(${-direction*90}deg)`,visibility:'hidden'}
        ],settings)
        const back=incoming.animate([
          {transform:`rotateY(${direction*90}deg)`,visibility:'hidden'},
          {transform:`rotateY(${direction*90}deg)`,visibility:'hidden',offset:.49999},
          {transform:`rotateY(${direction*90}deg)`,filter:'brightness(.82)',offset:.5},
          {transform:'rotateY(0deg)',filter:'brightness(1)'}
        ],settings)
        this.flips=[front,back]
        back.onfinish=()=>leaf.remove()
      } else {
        this.flips=[next.animate([{opacity:.65,transform:`translateX(${direction*5}px)`},{opacity:1,transform:'none'}],{duration:139})]
      }
    }
    el<HTMLInputElement>('number').value=String(this.page)
    const range=el<HTMLInputElement>('scrub')
    range.value=String(this.page)
    range.style.setProperty('--fraction',((this.page-1)/(PAGES-1)*100)+'%')
    for(const b of this.root.querySelectorAll<HTMLButtonElement>('[data-action="prev"]'))b.disabled=this.start===1
    for(const b of this.root.querySelectorAll<HTMLButtonElement>('[data-action="next"]'))b.disabled=this.start+(this.spread?1:0)===PAGES
    this.root.querySelector<HTMLButtonElement>('[data-action="book-file"]')!.disabled=!this.bytes
    el('read-status').textContent=this.bytes?'':'Opening book…'
    el('book-scroll').scrollTo(0,0)
    this.centerMatch()
  }
}
