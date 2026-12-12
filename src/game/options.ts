export const defaults = {
  sensitivity:1, fov:68, sprintSpeed:14, quality:'auto', bob:true, muted:false, rate:1,
  analytics:true
}
export type Settings = typeof defaults
export function readOptions():Settings {
  try {return {...defaults,...JSON.parse(localStorage.getItem('library-options')||'{}')}}
  catch {return {...defaults}}
}
export function saveOptions(options:Settings) {
  try { localStorage.setItem('library-options',JSON.stringify(options)) } catch { /* private storage */ }
}
