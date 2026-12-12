const paths = {
  mark:'<path d="M2 7.3c3.6 0 7 .9 10 3.2 3-2.3 6.4-3.2 10-3.2v11c-3.7 0-6.8.8-10 2.8-3.2-2-6.3-2.8-10-2.8zM12 10.5V21M4.4 4.6c2.7.4 5.2 1.4 7.6 3.1a17.4 17.4 0 0 1 7.6-3.1M5 10.7v5M19 10.7v5"/>',
  book:'<path d="M2 4.5c3.6-1 7-.5 10 1.5 3-2 6.4-2.5 10-1.5v15c-3.2-1-6.7-.7-10 1.3-3.3-2-6.8-2.3-10-1.3zM12 6v14.8"/>',
  volume:'<path d="M6 2.5h13v19H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2ZM19 17.5H6a2 2 0 0 0-2 2M8 2.5v15M12 7h4"/>',
  moon:'<path d="M20.8 14.6A9.35 9.35 0 0 1 9.4 3.2a9.22 9.22 0 1 0 11.4 11.4Z"/>',
  sun:'<circle cx="12" cy="12" r="4.1"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.2 2.2m11.2 11.2 2.2 2.2m0-15.6-2.2 2.2M6.4 17.6l-2.2 2.2"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  pause:'<path d="M8.5 5v14M15.5 5v14" stroke-width="3.4" stroke-linecap="butt"/>',
  play:'<path d="M6 4v16l13-8Z"/>',
  close:'<path d="M5 5l14 14M19 5 5 19"/>',
  left:'<path d="M20 12H4m7 7-7-7 7-7"/>',
  right:'<path d="M4 12h16m-7 7 7-7-7-7"/>',
  external:'<path d="M5 19 19 5M6 5h13v13"/>',
  up:'<path d="M12 21V3m-7 7 7-7 7 7"/>',
  prev:'<path d="m15 5-7 7 7 7"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  mouse:'<rect x="5" y="1.5" width="14" height="21" rx="7"/><path d="M12 6v4"/>',
  full:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  minimize:'<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  download:'<path d="M12 2v13m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  zoom:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M10 7v6m-3-3h6"/>',
  zoomOut:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6"/>',
  page:'<path d="M5 2h10l4 4v16H5zM14 2v5h5M8 11h8m-8 4h8m-8 4h6"/>',
  pin:'<path d="m12 22-6-9a7 7 0 1 1 12 0z"/><circle cx="12" cy="9" r="2.5"/>',
  hand:'<path d="M7 12V6a1.6 1.6 0 0 1 3.2 0v4-7a1.6 1.6 0 0 1 3.2 0v7-5a1.6 1.6 0 0 1 3.2 0v6-3a1.6 1.6 0 0 1 3.2 0v7a7 7 0 0 1-7 7c-4 0-6-3-9.9-9a1.7 1.7 0 1 1 2.7-2Z"/>',
  guide:'<path d="M21 3 3 10l8 3 3 8Z"/>',
  target:'<circle cx="12" cy="12" r="8"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="1.6"/>',
  cup:'<path d="M3 9h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Zm14 0h2a3.5 3.5 0 0 1 0 7h-2M7 2v3m4-3v3m4-3v3"/>',
  burger:'<path d="M3 10a9 7 0 0 1 18 0zM3 14h18M3 17a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4ZM9 7h.1m3-1h.1m3 1h.1"/>',
  back:'<path d="m9 4-6 6 6 6M3 10h12a6 6 0 0 1 0 12h-3"/>',
  swap:'<path d="m15 3 5 5-5 5M4 8h16M9 11l-5 5 5 5m-5-5h16"/>',
  tune:'<path d="M3 6h7m5 0h6M3 12h12m5 0h1M3 18h2m5 0h11"/><circle cx="12.5" cy="6" r="2.5"/><circle cx="17.5" cy="12" r="2.5"/><circle cx="7.5" cy="18" r="2.5"/>',
  keyboard:'<rect x="1.5" y="5" width="21" height="14" rx="2"/><path d="M5 9h.1m3.5 0h.1m3.3 0h.1m3.3 0h.1M19 9h.1M5 12.2h.1m3.5 0h.1m3.3 0h.1m3.3 0h.1m3.4 0h.1M8 15.5h8"/>'
}
export type Icon = keyof typeof paths
export const icon = (name:Icon,size=20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${name==='mark'?1.15:1.65}" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
export const key = (label:string)=>`<kbd>${label}</kbd>`
export const iconButton = (id:string,name:Icon,label:string,size=20) =>
  `<button class="icon-button" type="button" data-action="${id}" aria-label="${label}" title="${label}">${icon(name,size)}</button>`
export function el<T extends HTMLElement=HTMLElement>(id:string) {return document.getElementById(id) as T}
export function fill(node:HTMLElement,value:string) {if(node.textContent!==value)node.textContent=value}
