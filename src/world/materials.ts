import * as T from 'three'
import { SPAN } from '../game/layout.ts'
import { carpet, ceiling, concrete, grain, plaster, rect, rowBooks, spine, texture, tiles, wood } from './paint.ts'

// The custom shader uses authored display-space swatches. Avoid dynamic point
// lights and shadow maps for the repeating fluorescent fixtures. Evaluate a
// periodic light field with analytic contact shadows, then aerial perspective.
const vertexShader = /* glsl */`
  attribute vec3 color;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying vec3 vPos;
  void main(){
    vUv = uv;
    vColor = color;
    vec4 pos = vec4(position,1.);
    vec3 n = normal;
    #ifdef USE_INSTANCING
      pos = instanceMatrix * pos;
      n = mat3(instanceMatrix) * n;
    #endif
    vec4 p = modelMatrix * pos;
    vPos = p.xyz;
    vNormal = mat3(modelMatrix) * n;
    // Three composes model-view in double precision on the CPU. Project in
    // camera space to retain millimetre separations kilometres from station 0.
    vec4 cameraSpace = modelViewMatrix * pos;
    gl_Position = projectionMatrix * cameraSpace;
  }`

const fragmentShader = /* glsl */`
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying vec3 vPos;
  uniform sampler2D surfaceMap;
  uniform float daylight;
  uniform float lamp;
  uniform vec3 fogTint;
  uniform float fogScale;
  uniform float mapWeight;
  uniform float emissive;
  uniform float polish;
  uniform float floorMat;
  uniform float walls;
  uniform float opacity;
  uniform float shelf;
  uniform float pipePaint;

  float repeatDistance(float x, float pitch) {
    return abs(mod(x+pitch*.5,pitch)-pitch*.5);
  }
  void main(){
    vec2 uv = vUv;
    if (pipePaint>.5) {
      // Exactly 470 texture repeats per 320 m camera rebase.
      uv = vec2((vPos.z+vPos.x)*1.46875,(vPos.y+vPos.x*.73)*2.94);
    }
    vec4 tex = texture2D(surfaceMap,uv);
    vec3 c = vColor * mix(vec3(1.),tex.rgb,mapWeight);
    vec3 n = normalize(vNormal);
    vec3 eye = vPos-cameraPosition;
    float dist = length(eye);
    vec3 ray = eye/max(.0001,dist);
    float haze = 1.-exp2(-dist*dist*fogScale*fogScale);
    haze = mix(haze,1.,smoothstep(108.,155.,dist));
    float depth = pow(abs(ray.y),1.5);
    vec3 fog = fogTint * (1.-.48*depth-.125*max(0.,-ray.y))
        + vec3(.165,.139,.094)*pow(abs(ray.z),7.);
    #ifdef FAR
      vec3 lit = (c - .055)*.965;
      lit *= vec3(.945,.975,1.);
    #else
      float x = vPos.x;
      float z = vPos.z;
      // Instanced galleries on the other wall face the opposite direction.
      // Light them in the same local frame as their walkable counterparts.
      if(x > ${SPAN/2}) {
        x=${SPAN}-x;
        z=-z;
        n.xz=-n.xz;
        ray.xz=-ray.xz;
      }
      float y = mod(vPos.y+.07,3.84)-.07;
      float localZ = mod(z+160.,320.)-160.;
      float station = 1.-smoothstep(7.95,8.05,abs(localZ));
      float inRoom = 1.-smoothstep(-1.,.8,x);
      float hall = 1.-smoothstep(-1.32,.17,x);
      float behind = 1.-smoothstep(-5.55,-4.7,x);
      float line = mix(1.64,mix(-2.53,-8.51,behind),hall);
      float dz = mod(z+3.2,6.4)-3.2;
      dz = mix(dz,mod(z,4.)-2.,hall);
      float lz = sign(dz)*max(0.,abs(dz)-.86);
      vec3 L = vec3(line-x,3.23-y,-lz);
      float d2 = dot(L,L);
      vec3 dir = L * inversesqrt(max(d2,.01));
      float incidence = max(dot(n,dir),0.);
      float beam = 1./(1.+.082*d2+.18*lz*lz);
      float d = (.093+incidence*.93)*beam;
      float skylight = smoothstep(.1,3.72,x)*(.21+.14*max(n.x,0.));
      float ambient = .48 + n.y*.086 + max(0.,n.x)*.038;
      vec3 diffuse = vec3(.74,.86,.93)*ambient + vec3(1.15,1.046,.831)*d
        + vec3(.66,.79,.87)*skylight + vec3(.12,.115,.1)*inRoom;
      // Soft bounce around the cove and the tubes.
      float topPool = exp(-(.41*(x-line)*(x-line)+.65*lz*lz));
      diffuse += smoothstep(2.22,3.4,y)*(.10+.435*topPool)*vec3(1.,.96,.81);
      float ao = 1.;
      if (floorMat>.5) {
        float r = abs(x-3.583);
        float wallEdge = mix(abs(x),min(abs(x+4.96),length(vec2(max(x,0.),abs(localZ)-7.86))),station);
        float post = repeatDistance(z,1.6);
        ao *= .495 + .38*smoothstep(0.,.69,wallEdge)+.125*smoothstep(0.,1.62,wallEdge);
        ao *= 1.-.43*exp(-7.*r)-.46*exp(-44.*(r*r+post*post));
        ao *= 1.-.105*exp(-14.*abs(r-.19))-.105*exp(-8.*abs(r-.53));
        float shadowZ = repeatDistance(z-dz*min(r*.47,.4),1.6);
        ao *= 1.-.32*exp(-42.*shadowZ*shadowZ-2.*r*r);
        ao *= 1.-.21*exp(-6.*abs(r-.8));
        ao *= 1.-.19*smoothstep(3.23,3.66,x);
        if (x< -4.9) {
          float edge = min(abs(x+12.4),min(abs(abs(localZ)-7.86),min(abs(localZ-2.),abs(localZ+3.94))));
          ao *= .64+.36*smoothstep(0.,.42,edge);
        }
      }
      if (walls>.5) {
        ao *= (.63+.37*smoothstep(0.,.45,y))*(1.-.27*smoothstep(3.08,3.44,y));
        if (x<.06 && station<.5) ao *= .64+.36*smoothstep(2.07,2.44,y);
        if (n.y<-.5) {
          ao *= .71+.29*smoothstep(0.,.56,abs(x));
          ao *= .62+.38*smoothstep(0.,.44,abs(x-3.52));
          ao *= 1.-.37*exp(-5.*abs(x-.185));
        }
        ao *= 1.-.25*smoothstep(3.,3.42,y)*exp(-2.*abs(x-.14));
      }
      if (shelf>.5) {
        float height = mod(y-.122,.376);
        float edge = repeatDistance(z-1.6,3.2);
        ao *= (.57+.43*smoothstep(.04,.157,edge))*(.74+.26*smoothstep(0.,.5,y));
        ao *= 1.-.31*smoothstep(.21,.31,height);
        ao *= 1.-.23*(1.-smoothstep(0.,.05,height));
        ao *= .78+.22*smoothstep(0.,.85,y);
      }
      // The lights beside the stairs follow the change in height. Fade
      // through the vertical wrap instead of making a seam across the walls.
      if (x< -5.12 && localZ < -4. && localZ > -8.) {
        float h=repeatDistance(vPos.y-1.92,3.84);
        float blend=smoothstep(5.12,5.6,-x);
        vec3 landing=vec3(.72,.753,.72)*(.86+.27*n.y+.20*n.x)
              +vec3(.44,.392,.309)*exp(-.32*(x+10.24)*(x+10.24)-.99*(h-1.46)*(h-1.46));
        diffuse=mix(diffuse,landing,blend);
        ao=mix(ao,.83+.17*smoothstep(0.,.66,abs(x+10.42)),blend);
      }
      vec3 lit = c * diffuse * max(ao,.06);
      if (polish>.001) {
        vec3 reflected = reflect(ray,n);
        float rim = pow(1.-max(dot(n,-ray),0.),4.);
        float highlight = pow(max(dot(reflected,dir),0.),28.);
        float strip = pow(max(0.,dot(normalize(reflected.xy+vec2(0.00001)),normalize(dir.xy+vec2(0.00001)))),67.);
        float edgeLight = smoothstep(.0,.48,reflected.y)*(1.-smoothstep(.48,1.,reflected.y));
        lit += polish * (vec3(1.,.88,.64)*(.41*highlight+.24*strip*beam)
           + vec3(.79,.85,.91)*(.22*rim+.13*edgeLight))*ao;
      }
      lit = max(vec3(.012), (lit-.033)*1.045);
      vec3 hot = max(vec3(0.),lit-.62);
      lit = min(vec3(.62),lit)+.335*(1.-exp(-hot*3.0));
      lit = mix(lit, c*lamp, emissive);
    #endif
    vec3 night = c * vec3(.115,.15,.205) + vec3(.006,.01,.019);
    vec3 result = mix(mix(night,lit,daylight),fog*mix(.092,1.,daylight),haze);
    #ifdef TRANSLUCENT
      gl_FragColor = vec4(result,tex.a*opacity*(1.-haze)*daylight);
    #else
      gl_FragColor = vec4(result,1.);
    #endif
  }`

interface Options {
  tex?: T.Texture
  emissive?: number
  polish?: number
  floor?: boolean
  walls?: boolean
  shelf?: boolean
  far?: boolean
  blend?: 'add'|'normal'
  opacity?: number
}

export class Palette {
  list: Record<string, T.Material> = {}
  daylight = {value:1}
  lamp = {value:1.22}
  fogTint = {value:new T.Vector3(.53,.595,.607)}
  fogScale = {value:.0143}
  blank = texture(1,1,c=>rect(c,'#fff',0,0,1,1),1)

  material(name:string, opts:Options={}) {
    const mat = new T.ShaderMaterial({
      name,
      uniforms: {
        surfaceMap: {value:opts.tex || this.blank},
        daylight: this.daylight, lamp: this.lamp, fogTint:this.fogTint, fogScale:this.fogScale,
        mapWeight: {value:opts.tex?1:0}, emissive:{value:opts.emissive || 0},
        pipePaint:{value:name==='rail'?1:0}, polish: {value:opts.polish || 0}, floorMat: {value:opts.floor ? 1 : 0},
        walls: {value:opts.walls ? 1 : 0}, shelf: {value:opts.shelf ? 1 : 0},
        opacity: {value:opts.opacity ?? 1},
      },
      vertexShader, fragmentShader,
      defines: {...(opts.far ? { FAR: 1 } : {}),...(opts.blend ? {TRANSLUCENT:1} : {})},
      transparent:Boolean(opts.blend),
      depthWrite:!opts.blend, blending:opts.blend==='add'?T.AdditiveBlending:T.NormalBlending,
    })
    this.list[name]=mat
    return mat
  }

  constructor() {
    this.material('plain')
    this.material('metal',{polish:.87})
    this.material('gloss',{polish:.32})
    this.material('light',{emissive:1})
    this.material('concrete',{tex:texture(1024,256,concrete),walls:true})
    this.material('carpet',{tex:texture(1024,1024,carpet,8),floor:true})
    this.material('ceiling',{tex:texture(256,256,ceiling,8),walls:true})
    this.material('plaster',{tex:texture(512,512,plaster),walls:true})
    this.material('wood',{tex:texture(2048,512,wood,16)})
    this.material('spine',{tex:texture(128,1024,spine,8,false),polish:.24,shelf:true})
    this.material('rows',{tex:texture(1024,512,rowBooks,8),polish:.15,shelf:true})
    this.material('tile',{tex:texture(512,512,tiles,8),walls:true,polish:.23})
    this.material('far',{far:true})
    this.material('farConcrete',{far:true,tex:texture(512,128,concrete)})
    this.material('rail',{polish:.86,tex:texture(512,256,(c,w,h)=>{
      rect(c,'#e8ddd2',0,0,w,h)
      grain(c,w,h,.7,1)
      grain(c,w,h,.61,12)
      for (let i=0;i<59;i++) {
        const x=(i*i*17.37)%w,y=(i*57.35)%h
        rect(c,'#63554892',x,y,1+(i%5),1.5)
        rect(c,'#fff2ceaf',x,y+1.5,1+(i%4),.6)
      }
    })})
    const shadow = texture(128,128,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
      g.addColorStop(0,'rgba(21,13,6,.93)')
      g.addColorStop(.5,'rgba(21,13,6,.7)')
      g.addColorStop(1,'rgba(21,13,6,0)')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },1,false)
    this.material('shadow',{tex:shadow,blend:'normal',opacity:.8})
    const glow = texture(128,128,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
      g.addColorStop(0,'rgba(255,229,174,.52)')
      g.addColorStop(.21,'rgba(255,232,184,.24)')
      g.addColorStop(.58,'rgba(255,234,191,.06)')
      g.addColorStop(1,'rgba(255,238,194,0)')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },1,false)
    this.material('glow',{tex:glow,blend:'add',emissive:1,opacity:.51})
  }
}
