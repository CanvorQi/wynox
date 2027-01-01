'use strict';
// WebGL2 renderer: chunk mesher with flood-filled light, sky, water and a small coloured-box pipeline.

const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; },
  move(x, y, z, s = 1) { return new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1]); },
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  chain(...m) { return m.reduce((a, b) => M4.mul(a, b)); },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
};

// Corners per face, counter-clockwise from outside. Face order matches DIRS.
const FACES = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]];
const FACE_UV = [(x, y, z) => [1 - z, 1 - y], (x, y, z) => [z, 1 - y], (x, y, z) => [x, z], (x, y, z) => [x, 1 - z], (x, y) => [x, 1 - y], (x, y) => [1 - x, 1 - y]];
const FACE_SHADE = [0.78, 0.78, 1, 0.55, 0.88, 0.88];
const FRONT = [4, 1, 5, 0]; // side index -> face index
const RW = 48, RL = RW * RW, STRIDE = [1, -1, RL, -RL, RW, -RW];
const CORNERS = FACES.map((f, n) => f.map(c => { const s = [c[0] ? 1 : -1, c[1] ? RL : -RL, c[2] ? RW : -RW]; s.splice(n >> 1, 1); return s; }));
const CUBE_UV = FACES.map((f, n) => f.map(c => FACE_UV[n](...c)));

// Vertex: xyz float, uv uint16 (4096 = one tile, +8192 = sways), then layer, shade, sky light, block light as bytes
class Out {
  constructor(v = 8192) { this.n = 0; this.alloc(v); }
  alloc(v) { const old = this.b; this.cap = v; const a = new ArrayBuffer(v * 20); this.f = new Float32Array(a); this.u = new Uint16Array(a); this.b = new Uint8Array(a); if (old) this.b.set(old); }
  v(x, y, z, u, w, layer, shade, sky, blk) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const n = this.n++, f = n * 5, s = n * 10, b = n * 20;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z; this.u[s + 6] = u; this.u[s + 7] = w; this.b[b + 16] = layer; this.b[b + 17] = shade; this.b[b + 18] = sky; this.b[b + 19] = blk;
  }
}

const Mesher = {
  solid: new Out(65536), glass: new Out(4096), wat: new Out(8192),
  reg: new Uint16Array(RL * 40), sky: new Uint8Array(RL * 40), blk: new Uint8Array(RL * 40), queue: new Int32Array(RL * 60),

  // Copies the 3x3 chunk neighbourhood. Layer 0 is a bedrock floor, so world y sits at y + 1.
  region(w, cx, cz) {
    const list = []; let top = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = w.chunk(cx + dx, cz + dz); if (!c) return 0; list.push(c); top = Math.max(top, c.top); }
    const H = Math.min(CH, top + 2) + 1, size = H * RL;
    if (this.reg.length < size) { this.reg = new Uint16Array(size); this.sky = new Uint8Array(size); this.blk = new Uint8Array(size); }
    this.reg.fill(ID.bedrock, 0, RL);
    list.forEach((c, i) => {
      const ox = i % 3 * 16, oz = (i / 3 | 0) * 16, b = c.b, reg = this.reg;
      for (let y = 0; y < H - 1; y++) for (let z = 0; z < 16; z++) { let s = y << 8 | z << 4, d = (y + 1) * RL + (z + oz) * RW + ox; for (let x = 0; x < 16; x++) reg[d++] = b[s++]; }
    });
    return H;
  },
  light(H) {
    const { reg, sky, blk } = this, size = H * RL;
    sky.fill(0, 0, size); blk.fill(0, 0, size);
    for (let c = 0; c < RL; c++) { let s = 15; for (let i = (H - 1) * RL + c; i >= 0 && s > 0; i -= RL) { const d = DIM[reg[i] & 255]; if (d) { s -= d; if (s <= 0) break; } sky[i] = s; } }
    let n = 0; const room = k => { if (n + k > this.queue.length) { const q = new Int32Array(this.queue.length * 2); q.set(this.queue); this.queue = q; } };
    for (let i = RL; i < size; i++) { const s = sky[i] - 1; if (s > 0) { const x = i % RW, z = (i / RW | 0) % RW; if (x && x < 47 && z && z < 47 && (sky[i + 1] < s || sky[i - 1] < s || sky[i + RW] < s || sky[i - RW] < s || sky[i - RL] < s)) { room(1); this.queue[n++] = i; } } }
    this.spread(sky, n, size); n = 0;
    for (let i = RL; i < size; i++) { const e = EMIT[reg[i] & 255]; if (e) { blk[i] = e; const x = i % RW, z = (i / RW | 0) % RW; if (x && x < 47 && z && z < 47) { room(1); this.queue[n++] = i; } } }
    if (n) this.spread(blk, n, size);
  },
  spread(L, tail, size) {
    const reg = this.reg;
    for (let head = 0; head < tail; head++) {
      const i = this.queue[head], l = L[i] - 1; if (l <= 0) continue;
      const x = i % RW, z = (i / RW | 0) % RW;
      for (let k = 0; k < 6; k++) {
        const j = i + STRIDE[k]; if (j < RL || j >= size) continue;
        if ((k === 0 && x === 46) || (k === 1 && x === 1) || (k === 4 && z === 46) || (k === 5 && z === 1)) continue; // the rim is out of reach of the middle chunk
        const v = l - DIM[reg[j] & 255];
        if (v > L[j]) { L[j] = v; if (tail === this.queue.length) { const q = new Int32Array(tail * 2); q.set(this.queue); this.queue = q; } this.queue[tail++] = j; }
      }
    }
  },

  build(w, c) {
    const H = this.region(w, c.cx, c.cz); if (!H) return null;
    this.light(H);
    const { reg, sky, blk, solid, glass, wat } = this; solid.n = glass.n = wat.n = 0;
    const heights = new Map();
    for (let y = 1; y < H; y++) for (let z = 16; z < 32; z++) for (let x = 16; x < 32; x++) {
      const i = y * RL + z * RW + x, cell = reg[i]; if (!cell) continue;
      const b = BLOCKS[cell & 255], X = x - 16, Y = y - 1, Z = z - 16;
      if (b.full) this.cube(b.opaque ? solid : b.stained ? glass : solid, b, cell, i, X, Y, Z);
      else if (b.water) this.water(i, x, y, z, X, Y, Z, H, heights);
      else {
        if (b.plant) {
          const h = b.waterlogged || b.food || b.stages ? 0 : (Math.imul(X + c.cx * 16, 73856093) ^ Math.imul(Z + c.cz * 16, 19349663)) >>> 0, jx = h ? (h % 7 - 3) * 0.04 : 0, jz = h ? ((h >> 4) % 7 - 3) * 0.04 : 0;
          this.cross(solid, Tex.layer[b.stages ? b.stages[cell >> 8 & 3] : b.tex[0]], X + jx, Y, Z + jz, sky[i] * 17, blk[i] * 17, b.waterlogged || b.food ? 0 : 8192);
          if (b.waterlogged) this.water(i, x, y, z, X, Y, Z, H, heights);
        } else {
          const near = s => reg[i + SIDES[s][0] + SIDES[s][2] * RW];
          this.boxes(solid, b, shapeBoxes(b, cell >> 8, near), X, Y, Z, Math.max(sky[i], b.shape === 'slab' || b.shape === 'stair' ? sky[i + RL] - 1 : 0) * 17, blk[i] * 17, n => OPAQUE[reg[i + STRIDE[n]] & 255], b.shape === 'wire' && cell >> 8 & 1, cell >> 8 & 3);
        }
      }
    }
    const N = Math.min(H - 1, CH), keep = c.light = new Uint8Array(N << 8); // kept so animals and items can be lit
    for (let y = 0; y < N; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) { const i = (y + 1) * RL + (z + 16) * RW + x + 16; keep[y << 8 | z << 4 | x] = sky[i] << 4 | blk[i]; }
    return { solid: solid.n, glass: glass.n, water: wat.n, H: H - 1 };
  },
  cube(out, b, cell, i, X, Y, Z) {
    const { reg, sky, blk } = this, id = cell & 255, ax = b.axis ? cell >> 8 : 0, front = b.front ? FRONT[cell >> 8 & 3] : -1;
    for (let n = 0; n < 6; n++) {
      const a = i + STRIDE[n], o = reg[a] & 255;
      if (OPAQUE[o] || (o === id && !b.opaque)) continue;
      const end = ax === 1 ? n < 2 : ax === 2 ? n > 3 : n === 2 || n === 3;
      const glow = b.emit && (!b.dull || n === front) ? 255 : 0, layer = Tex.layer[n === front ? b.front : b.tex[end ? (n === 3 && !b.axis ? 2 : 1) : 0]], turn = (ax === 1 && n > 1) || (ax === 2 && n < 2);
      const S = [0, 0, 0, 0], L = [0, 0, 0, 0], K = [0, 0, 0, 0];
      for (let v = 0; v < 4; v++) {
        const [p, q] = CORNERS[n][v], c1 = a + p, c2 = a + q, o1 = OPAQUE[reg[c1] & 255], o2 = OPAQUE[reg[c2] & 255], c3 = c1 + q, o3 = o1 && o2 ? 1 : OPAQUE[reg[c3] & 255];
        let s = sky[a], l = blk[a], k = 1;
        if (!o1) { s += sky[c1]; l += blk[c1]; k++; } if (!o2) { s += sky[c2]; l += blk[c2]; k++; } if (!o3) { s += sky[c3]; l += blk[c3]; k++; }
        S[v] = s / k * 17; L[v] = Math.max(glow, l / k * 17); K[v] = (1 - (o1 + o2 + o3) * 0.17) * (glow ? 1 : FACE_SHADE[n]) * 255;
      }
      const flip = K[0] + K[2] < K[1] + K[3] ? 1 : 0; // split the quad along the brighter diagonal
      for (let k = 0; k < 4; k++) { const v = k + flip & 3, p = FACES[n][v], t = CUBE_UV[n][v]; out.v(X + p[0], Y + p[1], Z + p[2], t[turn ? 1 : 0] * 4096, t[turn ? 0 : 1] * 4096, layer, K[v], S[v], L[v]); }
    }
  },
  boxes(out, b, list, X, Y, Z, s, l, hidden, bright, side = 0) {
    const fit = b.shape === 'torch' || b.shape === 'lantern';
    for (const q of list) for (let n = 0; n < 6; n++) {
      const e = [q[3] >= 1, q[0] <= 0, q[4] >= 1, q[1] <= 0, q[5] >= 1, q[2] <= 0][n];
      if (e && hidden(n)) continue;
      const layer = Tex.layer[b.front && n === FRONT[side] ? b.front : b.tex[n === 2 ? 1 : n === 3 ? 2 : 0]], sh = (b.emit || bright ? 1 : FACE_SHADE[n]) * 255;
      for (const c of FACES[n]) {
        const x = q[c[0] * 3], y = q[1 + c[1] * 3], z = q[2 + c[2] * 3], t = fit ? FACE_UV[n](...c) : FACE_UV[n](x, y, z);
        out.v(X + x, Y + y, Z + z, Math.min(1, Math.max(0, t[0])) * 4096, Math.min(1, Math.max(0, fit && n === 2 ? 0.05 : t[1])) * 4096, layer, sh, s, b.emit || bright ? 255 : l);
      }
    }
  },
  cross(out, layer, X, Y, Z, s, l, sway) {
    for (const [a, b] of [[[0.08, 0.08], [0.92, 0.92]], [[0.92, 0.08], [0.08, 0.92]]]) for (const [p, q] of [[a, b], [b, a]]) {
      out.v(X + p[0], Y, Z + p[1], 0, 4096, layer, 215, s, l); out.v(X + q[0], Y, Z + q[1], 4096, 4096, layer, 215, s, l);
      out.v(X + q[0], Y + 1, Z + q[1], 4096 + sway, 0, layer, 250, s, l); out.v(X + p[0], Y + 1, Z + p[1], sway, 0, layer, 250, s, l);
    }
  },
  corner(x, y, z, H, cache) { // surface height at a cell corner, shared by the four cells around it
    const key = y * 4096 + z * 64 + x; let h = cache.get(key); if (h !== undefined) return h;
    let sum = 0, n = 0; h = -1;
    for (let dz = -1; dz <= 0 && h < 0; dz++) for (let dx = -1; dx <= 0; dx++) {
      const i = y * RL + (z + dz) * RW + x + dx, c = this.reg[i];
      if (y + 1 < H && isWet(this.reg[i + RL])) { h = 1; break; }
      const l = waterLevel(c);
      if (l >= 8) { sum += 0.85 * 4; n += 4; } else if (l) { sum += Math.max(0.08, 0.85 * l / 8); n++; } else if (!OPAQUE[c & 255]) n++;
    }
    if (h < 0) h = n ? sum / n : 0.85;
    cache.set(key, h); return h;
  },
  water(i, x, y, z, X, Y, Z, H, cache) { // uv is stored as (value + 32) * 512, layer 1 marks a moving surface, shade carries depth
    const { reg, sky, blk, wat } = this, h = [this.corner(x, y, z, H, cache), this.corner(x + 1, y, z, H, cache), this.corner(x, y, z + 1, H, cache), this.corner(x + 1, y, z + 1, H, cache)];
    let depth = 0; while (depth < 7 && isWet(reg[i - (depth + 1) * RL])) depth++;
    const fx = h[0] + h[2] - h[1] - h[3], fz = h[0] + h[1] - h[2] - h[3], fl = Math.hypot(fx, fz), moving = reg[i] >> 8 && isWater(reg[i]);
    for (let n = 0; n < 6; n++) {
      const a = i + STRIDE[n], c = reg[a] || 0;
      if (isWet(c) || (n !== 2 && OPAQUE[c & 255])) continue;
      const o = n !== 2 && !OPAQUE[c & 255] ? a : n === 2 && !OPAQUE[c & 255] ? a : i, flow = moving && (n !== 2 ? n !== 3 : fl > 0.01);
      for (const p of FACES[n]) {
        const vy = p[1] ? h[p[2] * 2 + p[0]] : 0, vx = X + p[0], vz = Z + p[2];
        let u = n < 2 ? vz : vx, v = n === 2 || n === 3 ? vz : -vy;
        if (n === 2 && flow) { const ax = fx / fl, az = fz / fl; u = -vx * az + vz * ax; v = -(vx * ax + vz * az); }
        wat.v(vx, Y + vy, vz, (u + 32) * 512, (v + 32) * 512, flow ? 1 : 0, depth * 36, Math.max(sky[o], sky[i]) * 17, Math.max(blk[o], blk[i]) * 17);
      }
    }
  }
};

const COMMON = `
uniform vec3 uFog,uZen,uGlow,uSun;uniform float uDusk;uniform vec2 uRange;
vec3 haze(vec3 d){float s=max(dot(normalize(d+vec3(0,.0001,0)),uSun),0.);return mix(uFog,uGlow,uDusk*s*s*s);}
vec3 fogged(vec3 c,vec3 p){return mix(c,haze(p),smoothstep(uRange.x,uRange.y,uRange.y<20.?length(p):length(p.xz)));}
vec3 lit(float s,float b,vec3 day){s=mix(s,s/(4.-3.*s),.55);b=mix(b,b/(4.-3.*b),.5);return max(day*s,vec3(1.08,.86,.6)*b)+vec3(.05,.045,.075);}
uniform float uMode;
vec3 sat(vec3 c,float k){return max(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,k),0.);}
vec3 tone(vec3 a,vec3 L){if(uMode<.5)return a*L;
  float i=dot(L,vec3(.2126,.7152,.0722));vec3 h=a*L/max(i,.001);
  if(uMode<1.5)return sat(h*max(floor(i*4.+.5)/4.,i*.45),1.2);
  if(uMode<2.5)return sat(mix(h*min(i,.5)*vec3(.82,.84,1.12),h*max(i,.8)*vec3(1.05,1.,.95),smoothstep(.56,.64,i)),1.3);
  vec3 c=mix(h*i*vec3(.86,.8,1.02),h*(.5+.5*i)*vec3(1.03,1.,.95),smoothstep(.3,.75,i))+h*.06;
  c*=1.057;vec3 q=max(c-.7,0.);return sat(min(c,.7)+.3*q/(q+.3),1.06);}`;
const SHADERS = ['shader_normal', 'shader_toon', 'shader_anime', 'shader_ashley'];
const INK = [null, [.05, .04, .08, .9], [.16, .1, .2, .75], [1, 1, 1, .85]]; // outline rgb + strength per shader
// Outlines from the depth buffer: 1/z is linear across a flat face, so its second difference only fires on creases and silhouettes.
const INK_FS = `in vec2 vP;out vec4 o;uniform sampler2D uCol;uniform highp sampler2D uDep;uniform vec2 uPx;uniform vec4 uInk;uniform float uFar;
float W(vec2 p){float d=texture(uDep,p).r*2.-1.;return (700.05-d*699.95)/70.;}
void main(){vec2 p=vP*.5+.5;vec3 c=texture(uCol,p).rgb;
  float z=W(p),l=W(p-vec2(uPx.x,0)),r=W(p+vec2(uPx.x,0)),b=W(p-vec2(0,uPx.y)),t=W(p+vec2(0,uPx.y));
  float e=(abs(l+r-2.*z)+abs(b+t-2.*z))/z;float n=1./max(z,max(max(l,r),max(b,t)));
  e=smoothstep(.0012,.003,e)*(1.-smoothstep(uFar*.25,uFar*.6,n));o=vec4(mix(c,uInk.rgb,e*uInk.a),1.);}`;

const GL = {
  init(cv) {
    const gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); this.cv = cv;
    if (!gl) return false;
    const H = '#version 300 es\nprecision highp float;precision highp int;precision mediump sampler2DArray;\n';
    this.pT = this.prog(H + `in vec3 aP;in vec2 aU;in vec4 aL;uniform mat4 uM,uVP;uniform float uT;uniform vec3 uW;uniform vec2 uLit;out vec3 vP,vU;out vec3 vL;out float vR;
      void main(){vec2 u=aU;vec4 p=uM*vec4(aP,1.);if(u.x>=8192.){u.x-=8192.;vec3 w=p.xyz+uW;p.xz+=vec2(sin(uT*1.6+w.x*.7+w.z*.4),cos(uT*1.3+w.z*.8))*.055;}
      vR=0.;if(u.y>=16384.){u.y-=16384.;vR=1.;}vU=vec3(u/4096.,aL.x);vL=vec3(aL.y,uLit.x<0.?aL.zw:uLit*255.)/255.;vP=p.xyz;gl_Position=uVP*p;}`,
    H + `in vec3 vP,vU,vL;in float vR;out vec4 o;uniform sampler2DArray uTex;uniform vec3 uDay;uniform vec4 uTint;uniform float uCut;${COMMON}
      void main(){vec4 t=texture(uTex,vU);if(t.a<uCut)discard;vec3 c=tone(t.rgb,vL.x*lit(vL.y,vL.z,uDay));c=mix(c,uTint.rgb,uTint.a);c=mix(c,vec3(.9,.08,.06)*(.45+.55*max(c.r,max(c.g,c.b))),vR*.7);o=vec4(fogged(c,vP),uCut>.3?1.:t.a);}`);
    this.pW = this.prog(H + `in vec3 aP;in vec2 aU;in vec4 aL;uniform mat4 uM,uVP;uniform float uT;uniform vec3 uW;out vec3 vP;out vec2 vU;out vec4 vL;
      void main(){vec4 p=uM*vec4(aP,1.);vec3 w=p.xyz+uW;if(fract(aP.y)>.5)p.y+=sin(uT*1.4+w.x*.6+w.z*.45)*.025-.01;vU=aU/512.-32.;vL=aL;vP=p.xyz;gl_Position=uVP*p;}`,
    H + `in vec3 vP;in vec2 vU;in vec4 vL;out vec4 o;uniform sampler2DArray uTex;uniform vec3 uDay,uW;uniform float uT,uLayer;${COMMON}
      void main(){vec2 u=vU;if(vL.x>.5)u.y+=uT*.9;else u+=vec2(uT*.045,sin(uT*.3)*.08);
      vec3 t=texture(uTex,vec3(u,uLayer)).rgb;float d=vL.y/255.;vec3 c=t*mix(vec3(.62,.9,.98),vec3(.2,.38,.78),d);
      vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));vec3 v=normalize(-vP);float f=pow(1.-abs(dot(n,v)),3.);
      vec3 L=lit(vL.z/255.,vL.w/255.,uDay);c*=L;c=mix(c,haze(-vP)*min(1.,L.g+.1),f*.55*step(.5,abs(n.y)));
      vec2 w=floor((vP.xz+uW.xz)*8.)/8.;float g=sin(w.x*1.7+uT*1.1)*sin(w.y*2.1-uT*.9)*sin((w.x+w.y)*1.3+uT*.6);c+=step(.86,g)*.16*L*step(.5,abs(n.y))*vL.z/255.;
      o=vec4(fogged(c,vP),mix(.7,.9,max(d,f)));}`);
    this.pF = this.prog(H + `in vec3 aP;in vec4 aC;uniform mat4 uM,uVP;out vec3 vP;out vec4 vC;void main(){vec4 p=uM*vec4(aP,1.);vP=p.xyz;vC=aC/255.;gl_Position=uVP*p;}`,
      H + `in vec3 vP;in vec4 vC;out vec4 o;uniform vec3 uLight;uniform float uFar;${COMMON}
      void main(){vec3 c=tone(vC.rgb,uLight);o=vec4(uFar>0.?c:fogged(c,vP),vC.a*(uFar>0.?1.-smoothstep(uFar*.55,uFar,length(vP.xz)):1.));}`);
    this.pS = this.prog(H + `in vec3 aP;out vec2 vP;void main(){vP=aP.xy;gl_Position=vec4(aP.xy,.99999,1.);}`,
      H + `in vec2 vP;out vec4 o;uniform mat4 uRot;uniform vec2 uLens;uniform float uStar,uVeil;${COMMON}
      float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,45.16)))*43758.5);}
      void main(){vec3 d=normalize(mat3(uRot)*vec3(vP*uLens,-1.));vec3 c=mix(haze(d),uZen,smoothstep(0.,.55,d.y));
      vec3 a=abs(d),g=floor(d/max(a.x,max(a.y,a.z))*70.);float s=h(g);c+=uStar*step(.988,s)*(.35+.65*h(g+7.))*smoothstep(-.02,.15,d.y);
      vec3 r=vec3(1,0,0),t=cross(uSun,r);vec2 q=vec2(dot(d,r),dot(d,t));float z=dot(d,uSun);
      if(z>0.){vec2 k=floor(abs(q)*80.);float m=max(k.x,k.y);if(m<7.)c=mix(vec3(1.,.97,.8),vec3(1.,.83,.36),step(5.5,m));else c+=vec3(1.,.8,.45)*.3*max(0.,1.-length(q)*3.5);}
      else{vec2 k=floor(q*80.);float m=max(abs(k.x+.5),abs(k.y+.5));if(m<5.)c=mix(vec3(.86,.88,1.),vec3(.62,.64,.84),step(.62,h(vec3(floor(k*.5),3.))));}
      c=mix(c,mix(uFog,uZen,smoothstep(0.,.8,d.y)),uVeil);o=vec4(c,1.);}`);
    this.pI = this.prog(H + `in vec3 aP;out vec2 vP;void main(){vP=aP.xy;gl_Position=vec4(aP.xy,0.,1.);}`, H + INK_FS); this.fbo = null;
    this.tex = Tex.upload(gl, Tex.names, Tex.data); this.hides = Tex.upload(gl, Hide.names, Hide.data);
    const ix = new Uint32Array(120000 * 6); for (let q = 0; q < 120000; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
    this.ibo = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    this.tri = this.flat(); this.fill(this.tri, new Uint8Array(new Float32Array([-1, -1, 0, 0, 3, -1, 0, 0, -1, 3, 0, 0]).buffer), 3);
    gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0.06, 0.05, 0.14, 1);
    return true;
  },
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram(), u = {};
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    ['aP', 'aU', 'aL', 'aC'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); }
    return { p, u };
  },
  buffer(attrs, stride) {
    const gl = this.gl, m = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), n: 0 };
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo || null);
    for (const [i, s, t, o] of attrs) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, t, false, stride, o); }
    gl.bindVertexArray(null); return m;
  },
  terrain() { const gl = this.gl; return this.buffer([[0, 3, gl.FLOAT, 0], [1, 2, gl.UNSIGNED_SHORT, 12], [2, 4, gl.UNSIGNED_BYTE, 16]], 20); },
  flat() { const gl = this.gl; return this.buffer([[0, 3, gl.FLOAT, 0], [3, 4, gl.UNSIGNED_BYTE, 12]], 16); },
  fill(m, bytes, n, mode) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, bytes, mode || gl.STATIC_DRAW); m.n = n; },
  free(m) { if (m) { this.gl.deleteVertexArray(m.vao); this.gl.deleteBuffer(m.vbo); } },

  meshChunk(w, c) {
    const r = Mesher.build(w, c); if (!r) return false;
    const a = Mesher.solid, b = Mesher.glass, d = Mesher.wat, all = new Uint8Array((a.n + b.n + d.n) * 20);
    all.set(a.b.subarray(0, a.n * 20)); all.set(b.b.subarray(0, b.n * 20), a.n * 20); all.set(d.b.subarray(0, d.n * 20), (a.n + b.n) * 20);
    c.mesh ||= this.terrain(); this.fill(c.mesh, all, a.n + b.n + d.n); Object.assign(c.mesh, r); c.dirty = false; return true;
  },
  itemMesh(id) { // a block as a free-standing object centred on its own middle
    const b = BLOCKS[id], o = new Out(256), m = this.terrain();
    Mesher.boxes(o, b, shapeBoxes(b, itemMeta(b), itemNear(b)), -0.5, -0.5, -0.5, 255, 0, () => false);
    this.fill(m, o.b.subarray(0, o.n * 20), o.n); return m;
  },
  quads(m, from, n) { const gl = this.gl; if (!n) return; gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, n / 4 * 6, gl.UNSIGNED_INT, from / 4 * 24); },
  use(P, e) {
    const gl = this.gl, u = P.u; gl.useProgram(P.p);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, e.vp);
    gl.uniform3fv(u.uFog, e.fog); if (u.uZen) gl.uniform3fv(u.uZen, e.zen); gl.uniform3fv(u.uGlow, e.glow); gl.uniform3fv(u.uSun, e.sun); gl.uniform1f(u.uDusk, e.dusk); if (u.uRange) gl.uniform2fv(u.uRange, e.range);
    if (u.uDay) gl.uniform3fv(u.uDay, e.day); if (u.uT) gl.uniform1f(u.uT, e.t); if (u.uW) gl.uniform3fv(u.uW, e.wrap); if (u.uMode) gl.uniform1f(u.uMode, Settings.v.shader);
    return u;
  },
  // Offscreen colour + depth target, used only while a stylised shader draws outlines.
  target() {
    const gl = this.gl, w = this.cv.width, h = this.cv.height; let t = this.fbo;
    if (t && t.w === w && t.h === h) return t;
    if (t) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t.c); gl.deleteTexture(t.d); }
    const tex = (ifmt, fmt, type) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindTexture(gl.TEXTURE_2D, null); return x; };
    t = this.fbo = { w, h, f: gl.createFramebuffer(), c: tex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), d: tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.c, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.d, 0);
    return t;
  },
  // Copies the offscreen frame to the canvas with inked edges. Later overlay draws (hand, skin preview) go straight to the canvas.
  ink(e) {
    const gl = this.gl, t = this.fbo, ink = INK[Settings.v.shader]; if (!ink || !t) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, t.w, t.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    const u = this.pI.u; gl.useProgram(this.pI.p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.d); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.c);
    const k = Math.max(1, Math.round(t.h / 900)); gl.uniform1i(u.uCol, 0); gl.uniform1i(u.uDep, 1); gl.uniform2f(u.uPx, k / t.w, k / t.h); gl.uniform4fv(u.uInk, ink); gl.uniform1f(u.uFar, e.far);
    gl.bindVertexArray(this.tri.vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
  },
  begin(e) {
    const gl = this.gl, cv = this.cv; gl.bindFramebuffer(gl.FRAMEBUFFER, INK[Settings.v.shader] ? this.target().f : null); gl.viewport(0, 0, cv.width, cv.height); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    const u = this.use(this.pS, e); gl.uniformMatrix4fv(u.uRot, false, e.rot); gl.uniform2fv(u.uLens, e.lens); gl.uniform1f(u.uStar, e.star); gl.uniform1f(u.uVeil, e.veil || 0);
    gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.tri.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); gl.enable(gl.CULL_FACE);
  },
  // Chunks inside the view, nearest first
  visible(w, e) {
    const m = e.vp, P = [0, 1, 2, 3].map(i => { const r = i >> 1, s = i & 1 ? -1 : 1; return [m[3] + s * m[r], m[7] + s * m[4 + r], m[11] + s * m[8 + r], m[15] + s * m[12 + r]]; }), out = [];
    for (const c of w.chunks.values()) {
      if (!c.mesh || !c.mesh.n) continue;
      const x = c.cx * 16 - e.eye[0], y = -e.eye[1], z = c.cz * 16 - e.eye[2], h = c.mesh.H;
      if (P.every(p => p[0] * (p[0] > 0 ? x + 16 : x) + p[1] * (p[1] > 0 ? y + h : y) + p[2] * (p[2] > 0 ? z + 16 : z) + p[3] > 0)) out.push({ m: c.mesh, x, y, z, d: Math.hypot(x + 8, z + 8) });
    }
    return out.filter(c => c.d < e.far + 12).sort((a, b) => a.d - b.d);
  },
  solids(list, e) {
    const gl = this.gl, u = this.use(this.pT, e); gl.uniform1f(u.uCut, 0.5); gl.uniform4f(u.uTint, 0, 0, 0, 0); gl.uniform2f(u.uLit, -1, 0);
    for (const c of list) { gl.uniformMatrix4fv(u.uM, false, M4.move(c.x, c.y, c.z)); this.quads(c.m, 0, c.m.solid); }
  },
  clears(list, e) { // glass, then water, far to near
    const gl = this.gl; gl.enable(gl.BLEND);
    let u = this.use(this.pT, e); gl.uniform1f(u.uCut, 0.02); gl.uniform4f(u.uTint, 0, 0, 0, 0); gl.uniform2f(u.uLit, -1, 0);
    for (let i = list.length; i--;) { const c = list[i]; if (c.m.glass) { gl.uniformMatrix4fv(u.uM, false, M4.move(c.x, c.y, c.z)); this.quads(c.m, c.m.solid, c.m.glass); } }
    u = this.use(this.pW, e); gl.uniform1f(u.uLayer, Tex.layer.water); gl.disable(gl.CULL_FACE);
    for (let i = list.length; i--;) { const c = list[i]; if (c.m.water) { gl.uniformMatrix4fv(u.uM, false, M4.move(c.x, c.y, c.z)); this.quads(c.m, c.m.solid + c.m.glass, c.m.water); } }
    gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  },
  model(m, mat, e, sky, blk, tint = [0, 0, 0, 0], cut = 0.5) { // one textured mesh with its own light
    const gl = this.gl, u = this.use(this.pT, e); gl.uniform1f(u.uCut, cut); gl.uniform4fv(u.uTint, tint); gl.uniform2f(u.uLit, sky, blk); gl.uniformMatrix4fv(u.uM, false, mat);
    if (cut < 0.3) gl.enable(gl.BLEND); this.quads(m, 0, m.n); gl.disable(gl.BLEND);
  },
  skinned(m, o, e) { // a batch of textured boxes, each vertex carries its own light
    const gl = this.gl; if (!o.n) return; this.fill(m, o.b.subarray(0, o.n * 20), o.n, gl.DYNAMIC_DRAW); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.hides);
    const u = this.use(this.pT, e); gl.uniform1f(u.uCut, 0.5); gl.uniform4f(u.uTint, 0, 0, 0, 0); gl.uniform2f(u.uLit, -1, 0); gl.uniformMatrix4fv(u.uM, false, M4.move(0, 0, 0)); this.quads(m, 0, m.n); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
  },
  colored(m, mat, e, light = [1, 1, 1], o = {}) {
    const gl = this.gl, u = this.use(this.pF, e); gl.uniform3fv(u.uLight, light); gl.uniform1f(u.uFar, o.far || 0); gl.uniformMatrix4fv(u.uM, false, mat);
    if (o.blend) gl.enable(gl.BLEND); this.quads(m, 0, m.n); gl.disable(gl.BLEND);
  }
};

// Textured boxes for animals, players and boats: one model unit is one texel
class SkinBoxes extends Out {
  box(x0, y0, z0, x1, y1, z1, tex, m, light, front = tex, k = 1) {
    const w = (x1 - x0) * k, h = (y1 - y0) * k, d = (z1 - z0) * k, sky = light[0] * 255, blk = light[1] * 255;
    for (let n = 0; n < 6; n++) {
      const U = (n < 2 ? d : w) * 256, V = (n === 2 || n === 3 ? d : h) * 256, layer = n === 5 ? front : tex;
      for (let i = 0; i < 4; i++) {
        const c = FACES[n][i], t = CUBE_UV[n][i], x = c[0] ? x1 : x0, y = c[1] ? y1 : y0, z = c[2] ? z1 : z0;
        this.v(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], t[0] ? U - 3 : 3, (t[1] ? V - 3 : 3) + (this.red ? 16384 : 0), layer, FACE_SHADE[n] * 255, sky, blk);
      }
    }
  }
}

// Coloured quads: particles, outlines, clouds and pixel items
class Boxes {
  constructor(v = 4096) { this.n = 0; this.alloc(v); }
  alloc(v) { const old = this.b; this.cap = v; const a = new ArrayBuffer(v * 16); this.f = new Float32Array(a); this.b = new Uint8Array(a); if (old) this.b.set(old); }
  bytes() { return this.b.subarray(0, this.n * 16); }
  v(x, y, z, r, g, b, a) { if (this.n === this.cap) this.alloc(this.cap * 2); const n = this.n++, f = n * 4, c = n * 16 + 12; this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z; this.b[c] = Math.min(255, r); this.b[c + 1] = Math.min(255, g); this.b[c + 2] = Math.min(255, b); this.b[c + 3] = a; }
  // box from corner to corner through matrix m, rgb 0..255, light multiplies the colour
  add(x0, y0, z0, x1, y1, z1, rgb, m = null, light = [1, 1, 1], a = 255, skip = 0) {
    for (let n = 0; n < 6; n++) {
      if (skip >> n & 1) continue;
      const s = FACE_SHADE[n], r = rgb[0] * s * light[0], g = rgb[1] * s * light[1], b = rgb[2] * s * light[2];
      for (const c of FACES[n]) { const x = c[0] ? x1 : x0, y = c[1] ? y1 : y0, z = c[2] ? z1 : z0; if (m) this.v(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], r, g, b, a); else this.v(x, y, z, r, g, b, a); }
    }
  }
}
