import * as T from 'three'

export type Pen = CanvasRenderingContext2D
export type Draw = (ctx: Pen, w: number, h: number) => void

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function canvas(w:number,h:number,draw:Draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  draw(ctx,w,h)
  return canvas
}

export function texture(w:number, h:number, draw:Draw, anisotropy=4, tile=true) {
  const tex = new T.CanvasTexture(canvas(w,h,draw))
  tex.anisotropy = anisotropy
  if (tile) tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}

export function rect(ctx: Pen,c:string,x:number,y:number,w:number,h:number) {
  ctx.fillStyle = c
  ctx.fillRect(x,y,w,h)
}

export function line(ctx: Pen, color: string, width: number, x:number,y:number,a:number,b:number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.lineTo(a,b)
  ctx.stroke()
}

export function circle(ctx:Pen, color:string, x:number, y:number, r:number) {
  ctx.beginPath()
  ctx.fillStyle=color
  ctx.arc(x,y,r,0,Math.PI*2)
  ctx.fill()
}

// The same marked zero and barred I as the HUD keep 0O and 1I distinct.
export const codeFont = 'bold @px "IBM Plex Mono", monospace'

export function label(ctx: Pen, text: string, x: number, y: number, size: number, color: string,
  align: CanvasTextAlign = 'center', font = '600 @px "Barlow Condensed", sans-serif') {
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.font = font.replace('@', String(size))
  ctx.fillText(text,x,y)
}

export function gradient(ctx: Pen, x:number, y:number, w:number, h:number, stops:(string | [number,string])[], vertical=false) {
  const g = ctx.createLinearGradient(x,y,vertical?x:x+w,vertical?y+h:y)
  stops.forEach((s,i) => typeof s === 'string' ? g.addColorStop(i/(stops.length-1),s) : g.addColorStop(...s))
  ctx.fillStyle = g
  ctx.fillRect(x,y,w,h)
}

/** A seamless multi-frequency texture. Canvas filtering produces the lower octaves. */
export function grain(ctx: Pen, w:number, h:number, amount:number, size=1, seed=443) {
  const rand = random(seed)
  const layer = document.createElement('canvas')
  layer.width = Math.ceil(w/size)
  layer.height = Math.ceil(h/size)
  const c = layer.getContext('2d')!
  const img = c.createImageData(layer.width,layer.height)
  const data = img.data
  for(let i=0;i<data.length;i+=4) {
    const v = Math.floor((rand()+rand())*128)
    data[i]=data[i+1]=data[i+2]=v
    data[i+3]=255
  }
  c.putImageData(img,0,0)
  ctx.save()
  ctx.globalAlpha = amount
  ctx.globalCompositeOperation = 'overlay'
  ctx.drawImage(layer,0,0,w,h)
  ctx.restore()
}

export const concrete:Draw = (c,w,h) => {
  const rand=random(9953)
  rect(c,'#c6c0ad',0,0,w,h)
  grain(c,w,h,.32,1)
  grain(c,w,h,.22,3)
  grain(c,w,h,.21,18)
  grain(c,w,h,.16,64)
  for(let i=0;i<2100;i++) {
    const x=rand()*w,y=rand()*h
    circle(c,'rgba(54,47,37,'+(rand()*.26)+')',x,y,.2+rand()*1.3)
  }
  for(let i=0;i<100;i++) {
    const x=rand()*w
    gradient(c,x,0,1+rand()*14,h*(.1+rand()*.75),['#402d1d15','#402d1d00'],true)
  }
  for (const x of [40,w-40]) for (const y of [40,h-40]) {
    circle(c,'#eee9d6aa',x,y+1.7,6)
    circle(c,'#554e44a0',x,y,6.3)
    circle(c,'#898475',x,y,4.5)
  }
  rect(c,'#5b534baa',0,0,2.5,h)
  rect(c,'#eee1c5',2.5,0,1.2,h)
}

export const carpet:Draw = (c,w,h) => {
  const rand=random(57280)
  rect(c,'#7e8082',0,0,w,h)
  const tile=w/4
  for(let i=0;i<4;i++) for(let j=0;j<4;j++) {
    c.save()
    c.translate(tile*(i+.5),tile*(j+.5))
    if ((i+j)%2) c.rotate(Math.PI/2)
    c.translate(-tile/2,-tile/2)
    rect(c,'rgba(47,44,37,'+rand()*.095+')',0,0,tile,tile)
    for (let y=0;y<tile;y+=2.25) {
      rect(c,'rgba(45,42,38,'+(.03+rand()*.15)+')',0,y,tile,1.1)
      for(let k=0;k<12;k++) {
        rect(c,rand()<.6?'#3b353327':'#dcd5c322',rand()*(tile-22),y,4+rand()*18,1.3)
      }
    }
    rect(c,'#2523215c',0,0,tile,1.8)
    rect(c,'#25232151',0,0,1.8,tile)
    c.restore()
  }
  grain(c,w,h,.42,1)
  grain(c,w,h,.29,2)
  grain(c,w,h,.09,16)
  grain(c,w,h,.10,64)
}

export const wood:Draw = (c,w,h) => {
  const rand=random(28345)
  rect(c,'#936240',0,0,w,h)
  for (let y=0;y<h;y++) {
    const light = Math.cos(.22*y)+1.1*Math.sin(.053*y)
    c.strokeStyle=light+rand()*2>1?'rgba(227,181,118,'+(.08+rand()*.14)+')':'rgba(30,12,4,'+(.10+rand()*.20)+')'
    c.lineWidth=rand()*2.2
    c.beginPath()
    const x0=rand()<.65 ? 0 : rand()*w*.8
    for (let x=x0;x<=w+2;x+=4) {
      const offset = Math.cos(x*.009+Math.sin(y*.021))*(1+Math.sin(y*.08)*.5)+
        Math.sin(x*.005+y*.015)*3+Math.sin(x*.028+y*.086)*.6
      c.lineTo(x, y+offset+rand()*.45)
    }
    c.stroke()
  }
  grain(c,w,h,.28)
  grain(c,w,h,.18,10)
}

export const ceiling:Draw = (c,w,h) => {
  const rand=random(12786)
  rect(c,'#d0cbb9',0,0,w,h)
  grain(c,w,h,.3)
  grain(c,w,h,.17,6)
  for(let i=0;i<5700;i++) {
    const x=rand()*w, y=rand()*h
    line(c,'rgba(80,69,52,'+rand()*.62+')',rand()*2+.4,x,y,x+rand()*6-3,y+rand()*3)
  }
  for(let j=0;j<2;j++) {
    rect(c,'#5a5347',0,0,9,h)
    rect(c,'#b5afa1',0,0,6,h)
    rect(c,'#eee5d3',0,0,1.4,h)
    rect(c,'#756f63',w-6,0,6,h)
    rect(c,'#b9b4a8',w-4,0,4,h)
    c.translate(w,0)
    c.rotate(Math.PI/2)
  }
}

export const spine:Draw = (c,w,h) => {
  rect(c,'#563b2d',0,0,w,h)
  for(let y=2;y<h;y+=3) rect(c,'#1e120f2e',0,y,w,1.25)
  for(let x=2;x<w;x+=3) rect(c,'#b7997217',x,0,1.1,h)
  const stamp='#d5a459'
  for(const y of [h*.115,h*.864]) {
    rect(c,'#190e079a',0,y-2,w,19)
    rect(c,stamp,0,y,w,8)
    rect(c,stamp,0,y+13,w,3)
    rect(c,'#b4946630',0,y+18,w,3)
  }
  // A small, identical blind-stamped diamond and open leaves.
  c.save()
  c.translate(w/2,h*.355)
  c.scale(w/128,w/128)
  for(let i=0;i<4;i++) {
    c.rotate(Math.PI/2)
    line(c,stamp,2.7,0,-26,26,0)
    line(c,stamp,2,0,-14,14,0)
    circle(c,stamp,0,-32,2)
  }
  circle(c,stamp,0,0,4)
  c.restore()
  for (const y of [.03,.965]) {
    rect(c,'#21140c',0,y*h,w,8)
    rect(c,'#805d39',0,y*h+8,w,3)
  }
  grain(c,w,h,.5,1)
  grain(c,w,h,.23,6)
  gradient(c,0,0,w,h,['#080403ed',[.09,'#08040355'],[.32,'#fff9d916'],[.8,'#7d4f2227'],'#080403de'])
  gradient(c,0,0,w,h,['#080300aa',[.14,'#08030038'],[.5,'#10080000'],[.92,'#10080022'],'#100800b5'],true)
}

export const rowBooks:Draw = (c,w,h) => {
  const img=canvas(128,1024,spine)
  const count=19
  rect(c,'#100c09',0,0,w,h)
  for (let i=0;i<count;i++) c.drawImage(img,i*w/count,0,w/count,h)
}

export const plaster:Draw = (c,w,h) => {
  rect(c,'#e1dccc',0,0,w,h)
  grain(c,w,h,.25,1)
  grain(c,w,h,.11,6)
  grain(c,w,h,.16,64)
}

export const tiles:Draw = (c,w,h) => {
  const rand = random(223)
  rect(c,'#7e7d71',0,0,w,h)
  for(let i=0;i<8;i++) for(let j=0;j<8;j++) {
    const a=w/8,b=h/8
    rect(c,'#e1dfd3',a*i+1,b*j+1,a-2,b-2)
    rect(c,'rgba(111,99,89,'+rand()*.15+')',a*i+1,b*j+1,a-2,b-2)
    line(c,'#f0eeea',1,a*i+1,b*j+2,a*(i+1)-1,b*j+2)
    line(c,'#66635477',1,a*i+1,b*(j+1)-2,a*(i+1)-1,b*(j+1)-2)
  }
  grain(c,w,h,.15)
}
