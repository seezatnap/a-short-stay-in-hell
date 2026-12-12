import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Point = [number, number, number]
export type Side = '+x' | '-x' | '+y' | '-y' | '+z' | '-z'
export type UV = [number, number, number, number]
export type Materials = Record<string, T.Material>
const white = 0xffffff
const full: UV = [0,0,1,1]
const vec = (a:Point) => new T.Vector3(...a)
const basis: Record<Side, [Point,Point,Point]> = {
  '+x': [[0,0,-1],[0,1,0],[1,0,0]],
  '-x': [[0,0,1],[0,1,0],[-1,0,0]],
  '+z': [[1,0,0],[0,1,0],[0,0,1]],
  '-z': [[-1,0,0],[0,1,0],[0,0,-1]],
  '+y': [[1,0,0],[0,0,-1],[0,1,0]],
  '-y': [[1,0,0],[0,0,1],[0,-1,0]]
}

class Buffer {
  positions: number[] = []
  normals: number[] = []
  uv: number[] = []
  color: number[] = []
  indices: number[] = []

  push(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: number) {
    this.positions.push(x,y,z)
    this.normals.push(nx,ny,nz)
    this.uv.push(u,v)
    this.color.push(c >> 16 & 255, c >> 8 & 255, c & 255)
  }

  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals,3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('color', new T.Uint8BufferAttribute(this.color,3,true))
    g.setIndex(this.indices)
    g.computeBoundingSphere()
    return g
  }
}

/** Static mesh writer. A whole furnished room or corridor is one draw per surface. */
export class MeshWriter {
  private batches = new Map<string, Buffer>()
  private b!: Buffer
  constructor(surface = 'plain') { this.use(surface) }

  use(surface: string) {
    let buffer = this.batches.get(surface)
    if (!buffer) {
      buffer = new Buffer()
      this.batches.set(surface, buffer)
    }
    this.b = buffer
    return this
  }

  face(x: number,y: number,z: number,w: number,h: number,side: Side,c=white,uv: UV=full) {
    const [a,b,n] = basis[side]
    return this.plane([x,y,z],[a[0]*w,a[1]*w,a[2]*w],[b[0]*h,b[1]*h,b[2]*h], c,uv,n)
  }

  plane([x,y,z]:Point, a:Point, b:Point, c=white, [u,v,w,h]: UV=full, normal?:Point) {
    const buf = this.b
    const n = normal || vec(a).cross(vec(b)).normalize().toArray()
    const i = buf.positions.length / 3
    const x0 = x - (a[0]+b[0])*.5, y0 = y - (a[1]+b[1])*.5, z0 = z - (a[2]+b[2])*.5
    buf.push(x0,y0,z0,...n,u,v,c)
    buf.push(x0+a[0],y0+a[1],z0+a[2],...n,u+w,v,c)
    buf.push(x0+a[0]+b[0],y0+a[1]+b[1],z0+a[2]+b[2],...n,u+w,v+h,c)
    buf.push(x0+b[0],y0+b[1],z0+b[2],...n,u,v+h,c)
    buf.indices.push(i,i+1,i+2,i,i+2,i+3)
    return this
  }

  box(x: number,y: number,z: number,w: number,h: number,d: number,c=white,scale=0,omit:Side[] = []) {
    const xz: UV = scale ? [0,0,w*scale,d*scale] : full
    const xy: UV = scale ? [0,0,w*scale,h*scale] : full
    const zy: UV = scale ? [0,0,d*scale,h*scale] : full
    if(!omit.includes('+x')) this.face(x+w/2,y,z,d,h,'+x',c,zy)
    if(!omit.includes('-x')) this.face(x-w/2,y,z,d,h,'-x',c,zy)
    if(!omit.includes('+z')) this.face(x,y,z+d/2,w,h,'+z',c,xy)
    if(!omit.includes('-z')) this.face(x,y,z-d/2,w,h,'-z',c,xy)
    if(!omit.includes('+y')) this.face(x,y+h/2,z,w,d,'+y',c,xz)
    if(!omit.includes('-y')) this.face(x,y-h/2,z,w,d,'-y',c,xz)
    return this
  }

  rounded(x:number, y:number,z:number,w:number,h:number,d:number,r:number,c=white,segments=1) {
    const geom = new RoundedBoxGeometry(w,h,d,segments,r)
    const {position,normal,uv} = geom.attributes
    const buf=this.b
    for(let i=0;i<position.count;i++) {
      buf.indices.push(buf.positions.length/3)
      buf.push(x+position.getX(i),y+position.getY(i),z+position.getZ(i),
        normal.getX(i),normal.getY(i),normal.getZ(i),uv.getX(i),uv.getY(i),c)
    }
    return this
  }

  /** Join rounded rectangular rings, from the drain out across the lip
   * and down the outside. Smooth the glaze while keeping the bowl hollow. */
  basin(x:number,y:number,z:number, profile:[number,number,number,number][], power=.6) {
    const sides=56,buf=this.b
    const shape=(v:number)=>Math.sign(v)*Math.abs(v)**power
    const rings=profile.map(([rx,h,rz])=>Array.from({length:sides},(_,i)=>{
      const a=i*Math.PI*2/sides
      return new T.Vector3(rx*shape(Math.cos(a)),h,rz*shape(Math.sin(a)))
    }))
    for(let j=0;j<rings.length;j++) {
      const ring=rings[j]
      const offset=buf.positions.length/3
      for(let i=0;i<sides;i++) {
        const a=(i+sides-1)%sides,b=(i+1)%sides,v=ring[i]
        const tangent=ring[b].clone().sub(ring[a])
        const across=rings[Math.min(j+1,rings.length-1)][i].clone().sub(rings[Math.max(0,j-1)][i])
        const n=tangent.cross(across).normalize()
        buf.push(x+v.x,y+v.y,z+v.z,n.x,n.y,n.z,i/sides,j/rings.length,profile[j][3])
        if(j)buf.indices.push(offset+i-sides,offset+b-sides,offset+b,offset+i-sides,offset+b,offset+i)
      }
    }
    return this
  }

  /** Join two vertical edges with smooth normals (book shoulders, curved trim). */
  strip(a: Point,b: Point,h: number,na: Point,nb: Point,u0: number,u1: number,c=white) {
    const buf = this.b
    const i = buf.positions.length / 3
    buf.push(...a,...na,u0,0,c)
    buf.push(...b,...nb,u1,0,c)
    buf.push(b[0],b[1]+h,b[2],...nb,u1,1,c)
    buf.push(a[0],a[1]+h,a[2],...na,u0,1,c)
    buf.indices.push(i,i+1,i+2,i,i+2,i+3)
    return this
  }

  tube(a:Point,b:Point,r:number,c=white,sides=12,cap=true, r2=r) {
    return this.pipe([a,b],r,c,sides,cap,r2)
  }

  /** Parallel-transported profile for seamless elbows, bends and collars. */
  pipe(points:Point[],r:number,c=white,sides=12,cap=true,r2=r) {
    const buf = this.b
    const p = points.map(vec)
    const dir = p[1].clone().sub(p[0]).normalize()
    const axis = Math.abs(dir.x)<.8 ? new T.Vector3(1,0,0) : new T.Vector3(0,0,1)
    const right = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3()
    for (let k=0;k<p.length;k++) {
      dir.subVectors(p[Math.min(k+1,p.length-1)],p[Math.max(k-1,0)]).normalize()
      right.crossVectors(dir,axis).normalize()
      axis.crossVectors(right,dir).normalize()
      const t = k/(p.length-1)
      const offset = buf.positions.length/3
      for (let s=0;s<sides;s++) {
        const a = Math.PI*2*s/sides
        n.copy(axis).multiplyScalar(Math.cos(a)).addScaledVector(right,Math.sin(a))
        q.copy(p[k]).addScaledVector(n,r+(r2-r)*t)
        buf.push(q.x,q.y,q.z,n.x,n.y,n.z,s/sides,t,c)
        if (k) {
          const i = offset+s, j = offset+(s+1)%sides
          buf.indices.push(i-sides,j-sides,j,i-sides,j,i)
        }
      }
    }
    if (cap) {
      for (const end of [0,1]) {
        const k = end ? p.length-1 : 0
        const start = buf.positions.length/3
        const ring = start - (end ? sides*2 : sides*p.length)
        dir.subVectors(p[k],p[end?k-1:1]).normalize()
        for (let i=0; i<sides; i++) {
          const j = 3*(ring+i)
          buf.push(buf.positions[j],buf.positions[j+1],buf.positions[j+2],dir.x,dir.y,dir.z,
            .5 + Math.cos(i*2*Math.PI/sides)*.5,.5+Math.sin(i*2*Math.PI/sides)*.5,c)
          if (i>=2) {
            if (end) buf.indices.push(start,start+i-1,start+i)
            else buf.indices.push(start,start+i,start+i-1)
          }
        }
      }
    }
    return this
  }

  geometry(name: string) { return this.batches.get(name)!.finish() }

  build(materials: Materials) {
    const root = new T.Group()
    for (const [name, buf] of this.batches) {
      if (!buf.indices.length) continue
      if (!materials[name]) throw new Error('Unknown material ' + name)
      const mesh = new T.Mesh(buf.finish(),materials[name])
      mesh.name = name
      root.add(mesh)
    }
    return root
  }
}
