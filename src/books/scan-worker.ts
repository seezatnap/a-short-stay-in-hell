import { FLOOR_BYTES, N } from './format.ts'
import { generate } from './mapping.ts'

// No multi-megabyte books cross the worker boundary during a sweep.
const worker = self as unknown as Worker
const decoder = new TextDecoder()
const position = new Uint8Array(N)
let query=''
worker.onmessage=({data})=>{
  if(typeof data==='string') {
    query=data
    return
  }
  try {
    const {padding,digits,aisle,shelf,slot}=data
    const start=FLOOR_BYTES-digits.length
    position.fill(padding,0,start)
    position.set(digits,start)
    position[FLOOR_BYTES]=aisle
    position[FLOOR_BYTES+1]=shelf
    position[FLOOR_BYTES+2]=slot
    const offset=decoder.decode(generate(position)).indexOf(query)
    worker.postMessage({offset})
  }catch(error) {
    worker.postMessage({error:(error as Error).message})
  }
}
