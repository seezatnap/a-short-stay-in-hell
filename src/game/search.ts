import type { Address, Library } from '../books/address.ts'
import { N, paddedBook } from '../books/format.ts'
import { distanceTo, type Destination, type Eye } from './distance.ts'
import { nearestBooks, type Nearby } from './nearby.ts'

export type CatalogueResult = Destination & {
  kind:'nearest'|'known'|'exact'|'location'
  checked?:number
}

const decoder = new TextDecoder()

class Scanner {
  private worker=new Worker(new URL('../books/scan-worker.ts',import.meta.url),{type:'module'})
  private abort?:()=>void
  constructor(query:string) {
    this.worker.postMessage(query)
  }
  scan(a:Address) {
    return new Promise<number>((resolve,reject)=>{
      this.abort=()=>reject(new Error('Search closed.'))
      this.worker.onerror=()=>reject(new Error('Unable to search these shelves. Please retry.'))
      this.worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.offset)
      const {floor,aisle,shelf,slot}=a
      this.worker.postMessage({floor:{padding:floor.padding,digits:floor.digits},
        aisle:{padding:aisle.padding,digits:aisle.digits},shelf,slot})
    })
  }
  close() {
    this.worker.terminate()
    this.abort?.()
  }
}

export function validateQuery(query:string) {
  if(!query.length)throw new Error('Enter the text to find, including any spaces.')
  if(query.length>N||/[^ -~]/.test(query))throw new Error('Use up to 1,312,000 printable ASCII characters without line breaks.')
}

/** Search in strict order of distance to the original eye position. A known
 * completion is a separate, verified result, never a nearest-match claim. */
export class TextSearch {
  checked=0
  radius=0
  running=false
  known:CatalogueResult|null=null
  nearest:CatalogueResult|null=null
  error=''
  private query:string
  private origin:Eye
  private books:Library
  private candidates:Generator<Nearby,void>
  private workers:Scanner[]=[]
  private closed=false
  private stopping=false
  private batch=128
  private notify:()=>void

  constructor(p:Eye,query:string,books:Library,notify:()=>void) {
    validateQuery(query)
    this.query=query
    this.origin={x:p.x,z:p.z,floor:p.floor,eye:p.eye,anchor:p.anchor}
    this.books=books
    this.candidates=nearestBooks(this.origin)
    this.notify=notify
  }

  private hit(address:Address,offset:number,kind:'nearest'|'known'):CatalogueResult {
    return {address,match:{offset,length:this.query.length},kind,checked:this.checked}
  }

  private async start() {
    const q=this.query
    if(q.length===N) {
      // A full-length substring can occur in precisely one volume.
      const a=await this.books.locate(paddedBook(q))
      this.nearest=this.hit(a,0,'nearest')
      return
    }
    // Recently read books may already contain a particularly long phrase.
    let best=Infinity
    for(const {address,book} of this.books.recent) {
      const offset=decoder.decode(book).indexOf(q)
      if(offset<0)continue
      const d=distanceTo(this.origin,address).exponent
      if(d<best) {
        best=d
        this.known=this.hit(address,offset,'known')
      }
    }
    const first=this.candidates.next().value!
    const bytes=await this.books.read(first.address)
    if(this.closed)return
    this.checked=1
    this.radius=first.metres
    const offset=decoder.decode(bytes).indexOf(q)
    if(offset>=0) {
      this.nearest=this.hit(first.address,offset,'nearest')
      return
    }
    this.notify()
    if(!this.known) {
      // Invert one chosen completion as a fallback for very rare strings.
      // Its surrounding text comes from the closest volume. Only the copy
      // is edited. The canonical mapping and the actual shelves never change.
      const completion=bytes.slice()
      const start=Math.floor((N-q.length)/2)
      completion.set(new TextEncoder().encode(q),start)
      const a=await this.books.locate(completion)
      if(this.closed)return
      this.known=this.hit(a,start,'known')
      this.notify()
    }
  }

  async run() {
    if(this.running||this.closed||this.nearest||this.error)return
    this.running=true
    this.stopping=false
    this.notify()
    const limit=this.checked+this.batch
    try {
      if(!this.checked)await this.start()
      if(this.closed||this.nearest)return
      const count=Math.min(4,Math.max(1,(navigator.hardwareConcurrency||4)-2))
      this.workers=Array.from({length:count},()=>new Scanner(this.query))
      while(!this.stopping && this.checked<limit) {
        const group=this.workers.slice(0,limit-this.checked).map(()=>this.candidates.next().value!)
        // Consume results in distance order even if a further worker finishes first.
        const matches=await Promise.all(group.map(({address},i)=>this.workers[i].scan(address)))
        if(this.closed)return
        for(let i=0;i<group.length;i++) {
          this.checked++
          this.radius=group[i].metres
          if(matches[i]>=0) {
            this.nearest=this.hit(group[i].address,matches[i],'nearest')
            return
          }
        }
        this.notify()
      }
      if(!this.stopping)this.batch=Math.min(8192,this.batch*4)
    }catch(error) {
      if(!this.closed)this.error=(error as Error).message
    }finally{
      this.running=false
      this.dispose()
      if(!this.closed)this.notify()
    }
  }

  pause(){this.stopping=true}
  private dispose() {
    this.workers.forEach(w=>w.close())
    this.workers=[]
  }
  close() {
    this.closed=true
    this.stopping=true
    this.dispose()
  }
}
