// Runs against the production bundle. The game skill's input format cannot
// express Shift+W, form editing, file uploads, or reader DOM verification.
import { strict as assert } from 'node:assert'
import { mkdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { N, decodePosition } from '../src/books/format.ts'
import { generate } from '../src/books/mapping.ts'

const isWebKit=process.argv.includes('--webkit')
const output='output/browser/'+(isWebKit?'webkit':'chromium')
await mkdir(output,{recursive:true})
const server=process.env.GAME_URL ? null : await preview({preview:{host:'127.0.0.1',port:4174},logLevel:'error'})
const url=process.env.GAME_URL || 'http://127.0.0.1:'+server.httpServer.address().port
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const failures=[]
let browser,page
const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()))
const key=k=>page.keyboard.press(k)
const press=async action=>page.locator('#overlay [data-action="'+action+'"]').first().click()
const tick=ms=>page.evaluate(dt=>window.advanceTime(dt),ms)
const snap=async name=>{
  await page.waitForTimeout(170)
  await page.screenshot({path:output+'/'+name+'.png'})
}
const visit=async (manual=true)=>{
  await page.goto(url)
  await page.waitForFunction(()=>!!window.render_game_to_text)
  if(manual)await tick(0)
  assert.equal(await page.evaluate(()=>typeof window.player),'undefined')
  const s=await state()
  assert.equal(s.mode,'playing')
  if(!s.muted)await key('m')
}
const hold=async (k,ms,sprint=false)=>{
  if(sprint)await page.keyboard.down('Shift')
  await page.keyboard.down(k)
  await tick(ms)
  await page.keyboard.up(k)
  if(sprint)await page.keyboard.up('Shift')
  await tick(100)
}
const move=(k,metres)=>hold(k,metres/14*1000,true)
const aim=async (yaw,pitch)=>{
  const p=(await state()).player
  const dy=yaw-p.yaw,dp=pitch-p.pitch
  if(Math.abs(dy)>.0001)await hold(dy>0?'ArrowRight':'ArrowLeft',Math.abs(dy)*1000/1.65)
  if(Math.abs(dp)>.0001)await hold(dp>0?'ArrowUp':'ArrowDown',Math.abs(dp)*1000/1.25)
}
const ready=async()=>page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).reader?.loaded)
const download=async name=>{
  await press('save-book')
  const [event]=await Promise.all([page.waitForEvent('download'),press(name)])
  return readFile(await event.path())
}
async function setup(context) {
  // Repeated visits during an integration run should not count as real traffic.
  await context.addInitScript(()=>{
    if (!localStorage.getItem('library-options')) {
      localStorage.setItem('library-options', JSON.stringify({analytics:false}))
    }
  })
  page=await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('console',message=>{
    if(message.type()==='error')failures.push(message.text())
  })
  page.on('pageerror',e=>failures.push(e.message))
  page.on('requestfailed',r=>{
    if(!r.failure()?.errorText.match(/abort|cancel/i))failures.push(r.url()+' '+r.failure()?.errorText)
  })
}

async function bookLink() {
  const link=page.locator('header').getByRole('link',{name:'The Book',exact:true})
  assert.equal(await link.getAttribute('href'),'https://www.amazon.com/dp/B007LQ81HK')
  assert.equal(await link.getAttribute('target'),'_blank')
  assert.match(await link.getAttribute('rel'),/noopener/)
  assert(await link.evaluate(a=>{
    const r=a.getBoundingClientRect()
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    return a.contains(hit) && r.left>=0 && r.right<=innerWidth
  }))
}

async function catalogue() {
  await visit()
  await bookLink()
  await snap('entry')
  const start=(await state()).player
  await key('c')
  const find=async text=>{
    await page.locator('#prefix').fill(text)
    await page.locator('#by-text [type=submit]').click()
  }
  await find('HEL')
  await page.locator('.result').waitFor()
  assert.match(await page.locator('.result').innerText(),/Nearest text match[\s\S]*Page 93[\s\S]*1.37 m/)
  await snap('nearby')
  await press('guide-result')
  await tick(10)
  const guided=await state()
  assert.deepEqual(guided.player,start)
  assert.deepEqual(guided.guide.destination,{floor:'01',aisle:0,shelf:29,slot:6})
  await aim(-1.5736,.1135)
  assert.equal((await state()).hit.action,'Read located book')
  await key('e')
  await ready()
  assert.equal((await state()).reader.page,93)
  assert.equal(await page.locator('#pages > .paper mark').textContent(),'HEL')
  await key('z')
  await snap('highlight')
  await key('End')
  await key('c')
  assert.equal((await state()).reader.page,93)
  await key('Escape')
  await key('c')
  await page.locator('#show-route').click()
  await press('stop-guide')
  assert.equal((await state()).guide,null)
  await key('c')
  await find('An extremely long phrase for a local search')
  await page.locator('#use-known').waitFor()
  await page.waitForFunction(()=>Number(document.querySelector('#checked-count')?.textContent)>4)
  await page.locator('#scan-toggle').click()
  await page.getByText('Continue search',{exact:true}).waitFor()
  const n=Number(await page.locator('#checked-count').innerText())
  await page.locator('#scan-toggle').click()
  await page.waitForFunction(count=>Number(document.querySelector('#checked-count')?.textContent)>count,n)
  await page.locator('#use-known').click()
  assert.match(await page.locator('.result').innerText(),/closer match may exist/)
  const [file]=await Promise.all([page.waitForEvent('download'),press('save-result')])
  const candidate=generate(decodePosition(new Uint8Array(await readFile(await file.path()))))
  assert(new TextDecoder().decode(candidate).includes('An extremely long phrase for a local search'))
  await press('catalogue')
  await page.getByText('Exact book match').click()
  await find(' ')
  await page.locator('.result').waitFor()
  const fields=await page.locator('.address-grid strong').allTextContents()
  assert.deepEqual(fields.slice(1),['54','35','24'])
  assert.match(await page.locator('.distance-row sup').textContent(),/^2,594,75/)
  await snap('exact')
  await press('guide-result')
  assert.equal((await state()).player.floor,start.floor)
  assert.equal((await state()).guide.waypoint.description,'Rest area')
  await key('c')
  await page.locator('#load-file').setInputFiles({name:'bad.hell',mimeType:'application/octet-stream',buffer:Buffer.from('bad')})
  await page.getByText('Choose a full book or a HELL/1 position file.').waitFor()
  await press('stop-guide')
  await key('c')
  await page.locator('#prefix').fill('non-ascii –')
  await page.locator('#by-text button[type=submit]').click()
  assert.match(await page.locator('#lookup-message').textContent(),/printable ASCII/)
  await key('Escape')
  console.log('OK catalogue modes, ordered search, pause, continue, match coordinates, highlight and exact lookup')
}

async function stairsAndBook() {
  await visit()
  await key('Tab')
  assert.equal((await state()).mode,'catalogue')
  for(const [key,value] of Object.entries({floor:2,aisle:0,shelf:8,slot:47})) {
    await page.locator('#by-coordinates input[name='+key+']').fill(String(value))
  }
  await page.locator('#by-coordinates [type=submit]').click()
  await press('guide-result')
  await aim(0,-.08)
  await move('w',31.12)
  await aim(-Math.PI/2,0)
  await snap('foyer')
  await aim(0,0)
  await move('a',10.86)
  let s=await state()
  assert.equal(s.player.stairs,1)
  assert.equal(s.player.y,1.92)
  assert.equal(s.guide.waypoint.description,'Turn on landing')
  await move('s',1.91)
  assert.equal((await state()).guide.waypoint.description,'Finish flight')
  await aim(Math.PI/2,.22)
  await snap('landing')
  await aim(0,0)
  await move('d',10.86)
  assert.equal((await state()).player.floor,'02')
  await move('s',17.75)
  await aim(-Math.PI/2,-.161)
  s=await state()
  assert.deepEqual(s.hit?.address,s.guide.destination)
  await snap('located-book')
  await key('e')
  await ready()
  const first=await state()
  assert(first.reader.spread)
  assert.equal(first.reader.page,1)
  const volume=await download('book-file')
  const location=await download('address-file')
  assert.equal(volume.length,N)
  assert.equal(hash(generate(decodePosition(new Uint8Array(location)))),hash(volume))
  await key('ArrowRight')
  await page.waitForTimeout(340)
  assert.equal((await state()).reader.page,3)
  await key('ArrowLeft')
  await page.waitForTimeout(340)
  assert.equal((await state()).reader.page,1)
  const reconstructed=await page.evaluate(async()=>{
    const output=[]
    for(let start=1;start<=409;start+=2) {
      const pages=document.querySelectorAll('#pages > .paper')
      if(pages.length!==2)throw new Error('Incomplete spread.')
      for(let j=0;j<2;j++) {
        const page=pages[j],number=Number(page.querySelector('.folio').textContent)
        if(number!==start+j)throw new Error('Skipped page '+(start+j))
        const lines=page.querySelector('pre').textContent.split('\n')
        if(lines.length!==40||lines.some(line=>line.length!==80))throw new Error('Damaged page '+number)
        output.push(...lines)
      }
      document.querySelector('.turn.right').click()
    }
    const bytes=new TextEncoder().encode(output.join(''))
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    return [...new Uint8Array(hash)].map(c=>c.toString(16).padStart(2,'0')).join('')
  })
  assert.equal(reconstructed,hash(volume))
  await key('End')
  await snap('last-spread')
  assert.equal((await state()).reader.page,410)
  assert(await page.locator('.turn.right').isDisabled())
  await key('v')
  await key('ArrowLeft')
  assert.equal((await state()).reader.page,409)
  await key('g')
  await page.locator('#number').fill('87')
  await key('Enter')
  assert.equal((await state()).reader.page,87)
  await key('b')
  await tick(40)
  assert.equal((await state()).hit,null)
  await key('b')
  await ready()
  assert.equal((await state()).reader.page,87)
  await key('Escape')
  await key('c')
  for(const [name,buffer] of [['place.hell',location],['book.txt',volume]]) {
    await page.locator('#load-file').setInputFiles({name,mimeType:'application/octet-stream',buffer})
    await page.locator('.result').waitFor()
    assert.deepEqual(await page.locator('.address-grid strong').allTextContents(),['02','00','08','47'])
    await press('catalogue')
  }
  await key('Escape')
  await aim(0,0)
  await move('w',17.75)
  await move('a',3.155)
  await aim(0,-.22)
  const before=await state()
  assert.equal(before.hit,null)
  assert(before.held)
  await key('e')
  await page.mouse.click(640,370)
  const after=await state()
  assert.equal(after.mode,'playing')
  assert.deepEqual(after.held,before.held)
  assert.deepEqual(after.guide,before.guide)
  assert.equal(after.message,before.message)
  await snap('submission-box')
  await key('r')
  assert(!(await state()).held)
  await key('e')
  assert.equal((await state()).mode,'playing')
  await aim(0,0)
  await move('a',7.705)
  assert.equal((await state()).player.y,-1.92)
  await move('w',1.91)
  await move('d',10.86)
  assert.equal((await state()).player.floor,'01')
  console.log('OK stairs up and down, all 410 pages byte-for-byte, saves and imports, carrying and inert submission box')
}

async function cycle() {
  await visit()
  await aim(-Math.PI/2,-.14)
  const address=(await state()).hit.address
  await key('e')
  await ready()
  await key('b')
  await key('q')
  assert((await state()).held)
  await aim(Math.PI/2,-.16)
  await move('w',1.62)
  await key('q')
  await tick(180)
  assert((await state()).fallingBook)
  assert.deepEqual((await state()).discarded,[address])
  await snap('toss')
  await tick(5000)
  assert.equal((await state()).fallingBook,false)
  await aim(-Math.PI/2,-.14)
  await move('w',1.62)
  assert.equal((await state()).hit,null)
  await key('t')
  await press('night')
  await tick(0)
  assert.equal((await state()).environment.light,false)
  await snap('night')
  await key('t')
  await press('dawn')
  await tick(0)
  const s=await state()
  assert(s.environment.light)
  assert.equal(s.environment.day,2)
  assert.deepEqual(s.hit?.address,address)
  assert.equal(s.discarded.length,0)
  console.log('OK toss, shelf removal, lights out and morning reset')
}

async function station() {
  await visit()
  await aim(0,0)
  await move('w',30.24)
  await move('a',5.04)
  await aim(0,-.45)
  for(let i=0;i<6;i++) {
    assert.equal((await state()).hit?.kind,'kiosk')
    await key('e')
    await press('order-'+i)
    await tick(220)
    assert((await state()).order)
    if(i===5)await snap('tray')
    await key('e')
    assert.equal((await state()).order,null)
  }
  await aim(0,0)
  await move('d',3.03)
  await aim(0,-.05)
  await key('e')
  assert.equal((await state()).mode,'rules')
  await key('Escape')
  await move('s',6.9)
  await move('a',2.73)
  await aim(-Math.PI/2,-.47)
  assert.equal((await state()).hit?.kind,'drink')
  await key('e')
  await aim(0,0)
  await move('w',1.84)
  await move('a',3.75)
  assert.equal((await state()).player.zone,'Washroom')
  await aim(0,-.34)
  assert.equal((await state()).hit?.kind,'sink')
  await key('e')
  await snap('sinks')
  await aim(Math.PI,0)
  assert.equal((await state()).hit?.kind,'mirror')
  await snap('mirrors')
  await aim(0,0)
  await move('a',3.9)
  await aim(-Math.PI/2,-.1)
  assert.equal((await state()).hit?.kind,'shower')
  const minute=(await state()).environment.minutes
  await key('e')
  assert.equal((await state()).environment.minutes,minute+10)
  await snap('showers')
  await aim(0,0)
  await move('d',7.65)
  await move('s',4.1)
  await move('a',3.6)
  assert.equal((await state()).player.zone,'Dormitory')
  await aim(0,-.04)
  await move('s',1.78)
  await aim(-Math.PI/2,-.23)
  await snap('dorm')
  await aim(Math.PI,-.58)
  assert.equal((await state()).hit?.kind,'bed')
  await key('e')
  await press('dawn')
  assert.equal((await state()).environment.day,2)
  console.log('OK all kiosk orders, house rules, fountain, washroom, mirrors, shower and sleep')
}

async function mobile() {
  await page.setViewportSize({width:390,height:780})
  await visit()
  await bookLink()
  await snap('narrow')
  const {yaw}= (await state()).player
  await page.mouse.move(85,390)
  await page.mouse.down()
  await page.mouse.move(315,390,{steps:10})
  await page.mouse.up()
  await tick(60)
  assert((await state()).player.yaw>yaw+.6)
  await aim(-Math.PI/2,-.1)
  await page.mouse.click(195,390)
  await ready()
  assert(!(await state()).reader.spread)
  await key('End')
  await snap('mobile-book')
  assert.equal(await page.locator('.folio').textContent(),'410')
  await key('Escape')
  await key('c')
  await snap('mobile-catalogue')
  assert(await page.locator('.catalogue').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  await key('Escape')
  console.log('OK mouse drag, direct spine click and portrait layout')
}


async function touch() {
  const ctx=await browser.newContext({viewport:{width:390,height:780},isMobile:true,hasTouch:true})
  await setup(ctx)
  await visit()
  assert(await page.locator('#stick').isVisible())
  await bookLink()
  await snap('touch')
  await page.locator('.touch-catalogue').tap()
  assert.equal((await state()).mode,'catalogue')
  await page.locator('#overlay [data-action="close"]').first().tap()
  if(!isWebKit) {
    const client=await ctx.newCDPSession(page)
    const dispatch=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y,id:0}]})
    const swipe=async(x1,y1,x2,y2)=>{
      await dispatch('touchStart',x1,y1)
      for(let i=1;i<=8;i++)await dispatch('touchMove',x1+(x2-x1)*i/8,y1+(y2-y1)*i/8)
      await dispatch('touchEnd')
      await tick(110)
    }
    const stick=await page.locator('#stick').boundingBox()
    const x=stick.x+stick.width/2,y=stick.y+stick.height/2
    await dispatch('touchStart',x,y)
    await dispatch('touchMove',x,y-56)
    await tick(360)
    await dispatch('touchEnd')
    await tick(100)
    const p=(await state()).player
    assert(p.z>18 && p.z<20)
    assert.equal(p.speed,0)
    await swipe(355,310,51,309)
    assert((await state()).player.yaw< -1.4)
    assert.equal((await state()).hit?.kind,'book')
    await page.locator('.touch-use').tap()
    await ready()
    await swipe(318,390,65,390)
    assert.equal((await state()).reader.page,2)
    await swipe(48,400,302,400)
    assert.equal((await state()).reader.page,1)
    await page.locator('[data-action=take]').tap()
    await tick(200)
    await snap('touch-holding')
    await page.locator('[data-action=return]').tap()
    assert(!(await state()).held)
  } else {
    await aim(-Math.PI/2,-.1)
    await page.locator('.touch-use').tap()
    await ready()
    await page.locator('.page-nav [data-action=next]').tap()
    assert.equal((await state()).reader.page,2)
  }
  await ctx.close()
  console.log('OK touch HUD, interaction and mobile reading')
}

async function pointerLock() {
  await page.setViewportSize({width:1180,height:680})
  await visit()
  await aim(0,-.08)
  await page.mouse.click(590,340)
  await page.waitForTimeout(190)
  if(!(await state()).player.locked) {
    assert.match((await state()).message,/Drag/)
    console.log('OK browser denies pointer lock and drag is offered')
    return
  }
  await aim(-Math.PI/2,-.122)
  await page.mouse.click(590,340)
  await ready()
  assert(!(await state()).player.locked)
  await key('e')
  await tick(100)
  await page.waitForTimeout(200)
  assert.equal((await state()).mode,'playing')
  assert((await state()).player.locked)
  await key('p')
  assert.equal((await state()).mode,'pause')
  await page.locator('#overlay [data-action=close]').first().click()
  await tick(80)
  assert.equal((await state()).mode,'playing')
  console.log('OK pointer-lock capture and release around reader and pause')
}

async function performanceCheck(){
  await page.setViewportSize({width:1920,height:1080})
  await visit(false)
  await key('p')
  await press('settings')
  await page.locator('#sprintSpeed').focus()
  await key('End')
  assert.equal(await page.locator('#sprintSpeed').inputValue(),'36')
  await press('close')
  await page.waitForTimeout(600)
  const info=await page.evaluate(async()=>{
    const report=()=>JSON.parse(window.render_game_to_text())
    const canvas=document.querySelector('canvas')
    const gl=canvas.getContext('webgl2')
    const debug=gl.getExtension('WEBGL_debug_renderer_info')
    const gpu=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
    const pretend=(code,on)=>window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}))
    const t0=performance.now()
    const start=report().player.z
    const times=[]
    pretend('ShiftLeft',true)
    pretend('KeyW',true)
    for(let i=0;i<250;i++) {
      const t=await new Promise(requestAnimationFrame)
      times.push(t)
      if(t-t0>9000)break
    }
    pretend('KeyW',false)
    pretend('ShiftLeft',false)
    const final=report(), elapsed=(times.at(-1)-times[0])/1000
    const intervals=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
    return {gpu,frames:intervals.length,fps:+(intervals.length/elapsed).toFixed(1),
      p95ms:+intervals[Math.floor(intervals.length*.95)].toFixed(1),metres:+(start-final.player.z).toFixed(2),
      speed:final.player.speed,x:final.player.x,scale:final.render.scale,width:canvas.width,height:canvas.height}
  })
  assert(info.x<3.35)
  assert(info.metres>1)
  console.log('Sprint',JSON.stringify(info))
  await snap('sprint')
}

try {
  browser=isWebKit?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
    await chromium.launch({channel:'chromium',headless:true})
  const ctx=await browser.newContext({viewport:{width:1280,height:740}})
  await setup(ctx)
  if(!process.argv.includes('--inputs-only')) {
    await catalogue()
    await stairsAndBook()
    await cycle()
    await station()
    await mobile()
  }
  if(!isWebKit)await pointerLock()
  if(!process.argv.includes('--no-bench'))await performanceCheck()
  await touch()
  assert.deepEqual(failures,[])
  console.log('All browser checks passed')
} catch(error) {
  console.error(error,failures)
  if(page && !page.isClosed()){
    console.error(await state().catch(()=>null))
    await snap('failure').catch(()=>{})
  }
  process.exitCode=1
} finally {
  await browser?.close()
  await server?.close()
}
