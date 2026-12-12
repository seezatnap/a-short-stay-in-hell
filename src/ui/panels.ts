import { TextSearch, type CatalogueResult } from '../game/search.ts'
import { distanceTo, exponentLabel, metric, EXTENT } from '../game/distance.ts'
import { Floor, Aisle, CODE_TAIL, addressFrom, addressLabel, locationCode, parseIndex, position, two, same, type Address, type Library } from '../books/address.ts'
import { decodePosition, encodePosition, BASE, N, COLUMNS, PAGE_BYTES, paddedBook } from '../books/format.ts'
import { requests, type Session, timeLabel } from '../game/session.ts'
import { rules } from '../world/signs.ts'
import type { Settings } from '../game/options.ts'
import { bookLink, wasd } from './hud.ts'
import { catchPercent } from './chasm.ts'
import { download, volumeName } from './reader.ts'
import { el, icon, iconButton, key, type Icon } from './icons.ts'
import './panels.css'
import { liveSite } from '../analytics.ts'

export type Panel = 'pause'|'help'|'settings'|'catalogue'|'rules'|'time'|'bed'|'kiosk'|'result'|'searching'
const btn=(name:string,text:string,symbol?:Icon,kind='btn')=>
  `<button type="button" class="${kind}" data-action="${name}">${symbol?icon(symbol,18):''}${text}</button>`
const row=(name:string,text:string,symbol:Icon,desc='')=>
  `<button class="menu-row" data-action="${name}">${icon(symbol,20)}<span>${text}${desc?`<small>${desc}</small>`:''}</span>${icon('next',16)}</button>`
const caps=(s:string)=>`<span class="caps">${s}</span>`
const header=(s:string)=>`<h2>${s}</h2>`
const controls= [
  [wasd, 'Move'],[key('Shift'),'Sprint'],[icon('mouse',22),'Click to look around'],
  [key('←')+key('↑')+key('↓')+key('→'),'Look with keys'],[key('E'),'Read or interact'],[key('Tab')+key('C'),'Catalogue'],
  [key('B'),'Read carried book'],[key('R'),'Return book'],[key('Q'),'Toss over railing'],
  [key('T'),'Take book or wait'],[key('M'),'Sound'],[key('F'),'Full screen'],
  [key('Space'),'Jump at railing'],[key('E'),'Grab a passing rail'],
  [key('H'),'Controls'],[key('Esc'),'Menu or close']
]

function slider(id:string,label:string,min:number,max:number,step:number,value:number,unit:string) {
  return `<label class="slider" for="${id}"><span>${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-option="${id}" data-unit="${unit}"><output for="${id}">${value}${unit}</output></label>`
}

function choice(id:string,label:string,value:string|number,options:[string|number,string][]) {
  return `<label class="setting-row" for="${id}">${label}<select id="${id}" data-option="${id}">${options.map(([v,k])=>`<option value="${v}" ${v===value?'selected':''}>${k}</option>`).join('')}</select></label>`
}

function addressGrid(a:Address) {
  return `<div class="address-grid">${[['Floor',a.floor.label],['Side',a.floor.side],['Aisle',a.aisle.label],['Shelf',locationCode(a.shelf)],['Slot',locationCode(a.slot)]].map(([k,v])=>`<div>${caps(k)}<strong class="${v.length>4 && v!=='PRIME'?'long':''}">${v}</strong></div>`).join('')}</div>`
}

function extent(exponent:number) {
  const power=Math.floor(exponent)
  return `${(10**(exponent-power)).toFixed(3)} × 10<sup>${power.toLocaleString('en-US')}</sup>`
}

function distanceRow(s:Session,a:Address) {
  const d=distanceTo(s.player,a)
  const where=d.sign===0?'Same floor':d.sign>0?'Above you':'Below you'
  const metres=d.metres<1e6?' · '+metric(d.metres):''
  const ly=(n:number)=>Number.isFinite(n)?`10<sup>${exponentLabel(n)}</sup> ly`:'0 ly'
  const axes=d.metres>=1e6?`<div class="axis-distance">
    <div>${caps(d.along<0?'Lower aisles':d.along>0?'Higher aisles':'Along stacks')}<span>${ly(d.horizontalExponent)}</span></div>
    <div>${caps('Vertical')}<span>${ly(d.verticalExponent)}</span></div>
  </div>`:''
  return `<div class="distance-row">
      <strong>10<sup>${exponentLabel(d.exponent)}</sup> <span>light-years</span></strong>
      <small>${where}${metres}</small>${axes}
    </div>`
}

function lookupDefaults(s:Session) {
  const p=s.player
  const current=p.pick()
  const previous=s.lastBook
  const a=current?.kind==='book'?current.address:
    previous?.floor.equals(p.floor)&&previous.aisle.equals(p.aisle)?previous:null
  const aisle=a?.aisle??(p.zone==='Aisle'?p.aisle:p.anchor)
  return {a,aisle}
}

function catalogue(s:Session) {
  const p=s.player
  const floor=p.floor.long?'':p.floor.label
  const {a,aisle}=lookupDefaults(s)
  return `
    ${s.guide?`<div class="active-route"><button id="show-route">${icon('guide',18)}<span>View route<small>${addressLabel(s.guide.address)}</small></span></button>
      ${btn('stop-guide','Hide guide','close','text-btn')}</div>`:''}
    <form class="book-search" id="by-text">
      <fieldset class="match-type" aria-label="Search type">
        <label><input name="mode" type="radio" value="text" checked><span>Text match</span></label>
        <label><input name="mode" type="radio" value="exact"><span>Exact book match</span></label>
      </fieldset>
      <p id="mode-hint"></p>
      <textarea id="prefix" rows="2" aria-label="Book text" required spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></textarea>
      <div class="actions">
        <button class="btn" type="submit">${icon('search',17)} <span id="find-label"></span></button>
        <label class="btn secondary file-btn">${icon('page',17)} Load file<input type="file" id="load-file" accept=".hell,.txt,.bin" aria-label="Load position or book file"></label>
      </div>
      <p class="small-note">Use printable ASCII, a complete book file or a .hell location. Searches run on this device.</p>
    </form>
    <p id="lookup-message" aria-live="polite"></p>
    <form class="book-search" id="by-coordinates">
      <h3>Find by location</h3>
      <div class="fields">
        <label>Floor<input aria-label="Floor" aria-describedby="floor-hint" name="floor" type="text" autocapitalize="characters" spellcheck="false" autocomplete="off" maxlength="22" value="${floor}" placeholder="${p.floor.label}" ${floor?'required':''}></label>
        <label>Side<select name="side">${['A','B'].map(side=>`<option ${side===p.floor.side?'selected':''}>${side}</option>`).join('')}</select></label>
        <label>Aisle<input name="aisle" type="text" aria-describedby="floor-hint" autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="${aisle.label}" ${aisle.long?'':'required'} value="${aisle.long?'':aisle.label}"></label>
        ${(['shelf','slot'] as const).map(name=>`<label>${name}<input name="${name}" type="text" aria-describedby="floor-hint" autocapitalize="characters" spellcheck="false" autocomplete="off" required value="${locationCode(a?.[name]??0)}"></label>`).join('')}
      </div>
      <p id="floor-hint" class="small-note">Base 36 (0–9, A–Z). Start at PRIME, aisle 00. Enter PRIME+1 for one floor up or -01 for the previous aisle. Shelf and slot run from 00 to ${locationCode(BASE-1)}.</p>
      <div class="actions"><button class="btn secondary" type="submit">${icon('pin',17)} Find book</button></div>
    </form>`
}

function matchLine(r:CatalogueResult) {
  if(!r.match)return ''
  const n=r.match.offset
  return `<div class="match-line">${icon('book',17)} Page ${Math.floor(n/PAGE_BYTES)+1} · Line ${Math.floor(n%PAGE_BYTES/COLUMNS)+1} · Column ${n%COLUMNS+1}</div>`
}

function resultPanel(s:Session,r:CatalogueResult) {
  const a=r.address
  const following=s.guide && same(s.guide.address,a) && s.guide.match?.offset===r.match?.offset && s.guide.match?.length===r.match?.length
  const title=r.kind==='nearest'?'Nearest text match':r.kind==='known'?'Text match':r.kind==='exact'?'Exact book match':'Volume located'
  const note=r.kind==='nearest' && r.checked?
    `Checked ${r.checked.toLocaleString('en-US')} ${r.checked===1?'book':'books'} in order of distance from the search position.`:
    r.kind==='known'?'This volume contains the text. A closer match may exist.':''
  return `
    ${caps('Catalogue · HELL/1')}${header(title)}
    ${matchLine(r)}
    ${addressGrid(a)}
    ${distanceRow(s,a)}
    ${a.floor.side!==s.player.floor.side?`<p class="small-note">Across the chasm. Jump at the rail and steer to the far balcony. A grab has a ${catchPercent} chance of success. You’ll need the stairs to regain lost height.</p>`:''}
    ${note?`<p class="small-note">${note}</p>`:''}
    ${a.floor.long||a.aisle.long?`<p class="small-note">An ellipsis marks the last ${CODE_TAIL} base-36 digits. Save the location for the full address.</p>`:''}
    <div class="actions">${following?btn('stop-guide','Hide guide','close'):btn('guide-result','Guide me','guide')}${btn('save-result','Save location','download','btn secondary')}</div>
    ${btn('catalogue','Back to catalogue','left','text-btn')}`
}

export class Panels {
  private s:Session
  private books:Library
  private root:HTMLElement
  private options:Settings
  private lookupId=0
  private result:CatalogueResult|null=null
  private search:TextSearch|null=null
  private matchMode='text'
  private query=''
  view:Panel|null=null
  constructor(s:Session,books:Library,root:HTMLElement,settings:Settings) {
    this.s=s
    this.books=books
    this.root=root
    this.options=settings
  }
  close() {
    this.lookupId++
    this.search?.close()
    this.search=null
    this.view=null
  }
  get found() {return this.result}

  private content(view:Panel) {
    const s=this.s
    const o=this.options
    const p=s.player
    switch(view) {
      case 'pause':return `
        ${caps('Day '+two(s.day)+' &nbsp; / &nbsp; '+timeLabel(s.minutes))}
        <div class="pause-heading">${header('Paused')}${bookLink}</div>
        <div class="menu-rows">
          ${p.dive.active?'':row('catalogue','Catalogue','search','Locate a volume and follow directions')}
          ${s.held&&!p.dive.active?row('held','Read carried book','volume',addressLabel(s.held)):''}
          ${p.dive.active?'':row('time','Wait','clock')}
          ${row('help','Controls','keyboard')}${row('settings','Settings','tune')}
        </div>
        <div class="actions">${btn('close','Resume','play')}${btn('fullscreen',document.fullscreenElement?'Exit full screen':'Full screen',document.fullscreenElement?'minimize':'full','btn secondary')}</div>`
      case 'help':return `
        ${caps('Field guide')}${header('Controls')}
        <div class="control-grid">${controls.map(([binding,caption])=>`<div><span class="keys">${binding}</span>${caption}</div>`).join('')}</div>
        <div class="axis-distance extent">
          <div>${caps('Along the stacks')}<span>${extent(EXTENT.width)} ly</span></div>
          <div>${caps('Bottom to top')}<span>${extent(EXTENT.height)} ly</span></div>
        </div>
        <p class="help-text">Floor PRIME and aisle 00 mark the center. Aisle numbers increase in the same direction on both sides of the chasm. Each station is five aisles from the next.</p>
        <p class="help-text">Face the chasm at the railing and press Space to jump. Steer with WASD or the stick. Get close to either side and press E or tap Grab rail. Each grab has a ${catchPercent} chance of landing. If you miss, you wake at 6 AM still falling and can try again.</p>
        <p class="help-text">Aim at a book and press E to read it. Press T to take a highlighted or open book. When no book is selected, T opens the clock.</p>
        <p class="help-text">Click the scene to capture the mouse, or drag to look. Use ← and → to turn pages, G to jump, Z to zoom, and Home or End to reach either end.</p>
        <p class="help-text touch-note">On touchscreens, drag the left stick to walk, push it to its edge to sprint, swipe elsewhere to look, and tap the hand to interact.</p>
        <div class="actions">${btn('close','Resume','play')}${btn('settings','Settings','tune','btn secondary')}</div>`
      case 'settings':return `
        ${caps('Preferences')}${header('Settings')}
        ${slider('sensitivity','Mouse sensitivity',.2,3,.1,o.sensitivity,'×')}
        ${slider('sprintSpeed','Sprint speed',6,36,1,o.sprintSpeed,' m/s')}
        ${slider('fov','Field of view',55,90,1,o.fov,'°')}
        ${choice('quality','Resolution',o.quality,[['auto','Automatic'],['low','Performance'],['normal','Balanced'],['high','High']])}
        ${choice('rate','Clock speed',o.rate,[[1,'1 min / sec'],[.1,'1 min / 10 sec'],[10,'10 min / sec']])}
        <label class="setting-row" for="bob">Head motion<input id="bob" type="checkbox" data-option="bob" ${o.bob?'checked':''}></label>
        <label class="setting-row" for="sound-enabled">Sound<input id="sound-enabled" type="checkbox" data-option="muted" ${!o.muted?'checked':''}></label>
        ${liveSite?`<label class="setting-row" for="analytics">Google Analytics<input id="analytics" type="checkbox" data-option="analytics" ${o.analytics?'checked':''}></label>
        <p class="small-note">Measure site visits without analytics cookies. Book contents and catalogue searches stay in your browser.</p>`:''}
        <div class="actions">${btn('close','Resume','play')}${btn('pause','Menu','back','btn secondary')}</div>`
      case 'catalogue':return `${header('Catalogue')}${catalogue(s)}`
      case 'result':return resultPanel(s,this.result!)
      case 'searching':return `
        ${caps('Catalogue · Text match')}
        <h2 id="search-title">Searching nearby</h2>
        <p class="search-query" id="query-preview"></p>
        <div class="scan-info">
          <div>${caps('Books checked')}<strong id="checked-count">0</strong></div>
          <div>${caps('Distance reached')}<strong id="checked-distance">0 m</strong></div>
        </div>
        <p id="search-status" role="status"></p>
        <div id="known-match" hidden>
          ${caps('One verified match')}
          <div id="known-distance"></div>
          <p class="small-note">This book contains your text. A closer match may exist.</p>
        </div>
        <div class="actions">
          <button id="scan-toggle" class="btn" type="button">Pause search</button>
          <button id="use-known" class="btn secondary" type="button" hidden>View match</button>
        </div>
        ${btn('catalogue','Back to catalogue','left','text-btn')}`
      case 'time':case 'bed':return `
        ${caps(view==='bed'?'Dormitory':'Library clock')}${header(view==='bed'?'Rest here':'Wait')}
        <div class="hours">${icon(s.light?'sun':'moon',24)} ${timeLabel(s.minutes)} <span>Day ${two(s.day)}</span></div>
        <p>Lights go out at 10 PM. At 6 AM they come back on and all discarded books return to their shelves.</p>
        <div class="menu-rows">
          ${row('dawn',view==='bed'?'Sleep until 6 AM':'Wait until 6 AM','sun')}
          ${row('night','Wait until 10 PM','moon')}
          ${row('hour','Pass one hour','clock')}
        </div>`
      case 'rules':return `
        ${caps('Department of circulation')}${header('House Rules')}
        <ol class="house-rules">${rules.map(([n,t,d])=>`<li><b>${n}</b><div><strong>${t}</strong><p>${d}</p></div></li>`).join('')}</ol>
        <div class="actions">${btn('catalogue','Catalogue','search')}${btn('close','Close',undefined,'btn secondary')}</div>`
      case 'kiosk':return `
        ${caps('Rest area · Floor '+p.floor.label)}${header('Food & drink')}
        <p>Choose an item, then collect it from the tray.</p>
        <div class="orders">${requests.map((name,i)=>btn('order-'+i,name,i<3?'cup':'burger','btn secondary')).join('')}</div>`
    }
  }

  open(view: Panel) {
    this.close()
    this.view=view
    this.root.className='panels'
    this.root.innerHTML=`
      <section class="panel ${view}" role="dialog" aria-modal="true" aria-label="${view}">
        ${iconButton('close','close','Close (Esc)')}
        ${this.content(view)}
      </section>`
    if(view==='catalogue')this.initLookup()
    this.root.scrollTop=0
  }

  private initLookup() {
    const form=el<HTMLFormElement>('by-coordinates')
    const message=el('lookup-message')
    form.onsubmit=e=>{
      e.preventDefault()
      try {
        const fields=new FormData(form)
        const f=String(fields.get('floor'))
        const side=fields.get('side')==='B'?'B':'A'
        const here=this.s.player.floor
        const floor=f===''&&here.long ? (here.side===side?here:here.opposite()) : Floor.parse(f,side)
        if(!floor)throw new Error('Only side B exists on the highest floor.')
        const get=(name:string)=>parseIndex(String(fields.get(name)))
        const code=String(fields.get('aisle'))
        const aisle=code===''?lookupDefaults(this.s).aisle:Aisle.parse(code)
        this.result={kind:'location',address:{floor,aisle,shelf:get('shelf'),slot:get('slot')}}
        this.open('result')
      }catch(error) {message.textContent=(error as Error).message}
    }
    const route=el('show-route')
    if(route)route.onclick=()=>{
      this.result={kind:'location',...this.s.guide!}
      this.open('result')
    }
    const input=el<HTMLTextAreaElement>('prefix')
    input.value=this.query
    input.oninput=()=>{this.query=input.value; message.textContent=''}
    const changeMode=()=>{
      const exact=this.matchMode==='exact'
      el('mode-hint').textContent=exact?
        'Locate one 410-page book. Shorter text starts on page 1 and the rest of the book is filled with spaces.':
        'Find the nearest book containing this text anywhere. Case and spaces matter. Long phrases may take many searches.'
      input.placeholder=exact?'Enter the complete book or its opening…':'Enter a word or phrase…'
      el('find-label').textContent=exact?'Locate book':'Find nearest'
      message.textContent=''
    }
    for(const radio of this.root.querySelectorAll<HTMLInputElement>('[name=mode]')) {
      radio.checked=radio.value===this.matchMode
      radio.onchange=()=>{this.matchMode=radio.value;changeMode()}
    }
    changeMode()
    const lookup=async(file?:File)=>{
      const id=++this.lookupId
      message.textContent='Locating volume…'
      try {
        let a:Address
        if(file) {
          if(file.size!==N+7 && file.size!==N) throw new Error('Choose a full book or a HELL/1 position file.')
          const bytes=new Uint8Array(await file.arrayBuffer())
          a=bytes.length===N ? await this.books.locate(bytes) : addressFrom(decodePosition(bytes))
        } else if(this.matchMode==='text') {
          const search=new TextSearch(this.s.player,input.value,this.books,()=>this.refreshSearch())
          this.open('searching')
          this.search=search
          const q=this.query
          el('query-preview').textContent='“'+q.slice(0,100)+(q.length>100?'…':'')+'”'
          el('scan-toggle').onclick=()=>search.running?search.pause():void search.run()
          el('use-known').onclick=()=>{
            if(!search.known)return
            this.result={...search.known,checked:search.checked}
            this.open('result')
          }
          void search.run()
          return
        } else {
          a=await this.books.locate(paddedBook(input.value))
        }
        if(id!==this.lookupId)return
        this.result={kind:file && file.size!==N?'location':'exact',address:a}
        this.open('result')
      } catch(error) {if(id===this.lookupId)message.textContent=(error as Error).message}
    }
    el<HTMLFormElement>('by-text').onsubmit=e=>{e.preventDefault();void lookup()}
    const upload=el<HTMLInputElement>('load-file')
    upload.onchange=()=>{if(upload.files?.length)void lookup(upload.files[0]);upload.value=''}
  }

  private refreshSearch() {
    const search=this.search
    if(!search || this.view!=='searching')return
    if(search.nearest) {
      this.result=search.nearest
      this.open('result')
      return
    }
    el('checked-count').textContent=search.checked.toLocaleString('en-US')
    el('checked-distance').textContent=metric(search.radius)
    el('search-title').textContent=search.error?'Search interrupted':search.running?'Searching nearby':'Search paused'
    el('search-status').textContent=search.error || (search.running?'Checking all 410 pages in each book, starting with the closest spine.':'No match in the books checked so far. Continue to search farther out.')
    const toggle=el('scan-toggle')
    toggle.hidden=!!search.error
    toggle.textContent=search.running?'Pause search':'Continue search'
    if(search.known && el('known-match').hidden){
      el('known-distance').innerHTML=distanceRow(this.s,search.known.address)
      el('known-match').hidden=el('use-known').hidden=false
    }
  }

  save() {
    if(this.result)download(volumeName(this.result.address)+'.hell',encodePosition(position(this.result.address)))
  }
}
