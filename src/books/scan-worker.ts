import { N } from './format.ts'
import { writePosition } from './address.ts'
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
    writePosition(position,data)
    const offset=decoder.decode(generate(position)).indexOf(query)
    worker.postMessage({offset})
  }catch(error) {
    worker.postMessage({error:(error as Error).message})
  }
}
