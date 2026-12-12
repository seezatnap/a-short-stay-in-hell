import { FLOOR_BYTES, N } from './format.ts'
import { generate } from './mapping.ts'

// No multi-megabyte books cross the worker boundary during a sweep.
const worker = self as unknown as Worker
const decoder = new TextDecoder()
const position = new Uint8Array(N)
let query=''
let floorBytes=0
worker.onmessage=({data})=>{
  if(typeof data==='string') {
    query=data
    return
  }
  try {
    const {digits,aisle,shelf,slot}=data
    position.fill(0,FLOOR_BYTES-floorBytes,FLOOR_BYTES)
    floorBytes=digits.length
    position.set(digits,FLOOR_BYTES-floorBytes)
    position[FLOOR_BYTES]=aisle
    position[FLOOR_BYTES+1]=shelf
    position[FLOOR_BYTES+2]=slot
    const offset=decoder.decode(generate(position)).indexOf(query)
    worker.postMessage({offset})
  }catch(error) {
    worker.postMessage({error:(error as Error).message})
  }
}
