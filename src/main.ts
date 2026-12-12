import './style.css'
import { Game } from './game/game.ts'

async function start() {
  await Promise.allSettled([
    document.fonts.load('600 20px "Barlow Condensed"'),
    document.fonts.load('500 25px Newsreader'),
    document.fonts.load('500 14px Inter'),
    document.fonts.load('400 14px "IBM Plex Mono"')
  ])
  const canvas=document.querySelector<HTMLCanvasElement>('#scene')!
  const game=new Game(canvas)
  Object.assign(window,{
    advanceTime:(ms:number)=>game.advance(ms),
    render_game_to_text:()=>game.text()
  })
}

start().catch(error=>{
  console.error(error)
  document.getElementById('overlay')!.innerHTML='<section class="panel"><h2>Unable to open the library</h2><p>Enable WebGL 2 and hardware acceleration in your browser, then reload this page.</p><p id="failure"></p></section>'
  document.getElementById('failure')!.textContent=error.message
})
