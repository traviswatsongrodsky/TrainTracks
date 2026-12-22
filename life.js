// Life on Niantic Bay: the railroad drawbridge, boats through the channel, and birds.
// Drawn over the rendered view with the same camera as the train (scene.js). World units are metres:
// X to the right, Y up, Z away from the house; the camera stands at height 20.5.
(() => {
const SEASON = [4, 11];          // boating season, first and last month: the bridge stands open except for trains
const CLOSE_AHEAD = 75;          // seconds before a train sets off that the bridge must start down
const SWING = 15, FADE = .5;     // seconds for the span to go up or down; to swap the picture for the 3D span
const OPEN = 77 * Math.PI / 180; // span angle when open
const BOX = [1060, 455, 200, 120]; // piece of the view replaced while the span is up (scripts/build_bridge.py)
const WL = -3.5;                 // water level at the bridge piers, as rendered
// The span: trunnion point, direction toward the tip, and across the tracks (toward the house side)
const P0 = [57.188, 8.2, 229.092], A = [.1132, -.99357], R = [.99357, .1132], PIV = 3.9;

const VS = `attribute vec3 p,n,c;attribute float e;uniform mat4 M;varying vec3 W,N,C;varying float E;
void main(){vec4 w=M*vec4(p,1.);W=w.xyz;N=mat3(M[0].xyz,M[1].xyz,M[2].xyz)*n;C=c;E=e;
gl_Position=vec4((2.*850./1440.-1.)*w.z+2.*1100./1440.*w.x,(1.-860./760.)*w.z+2.*1100./760.*(w.y-20.5),w.z*1.004-8.02,w.z);}`;
// e: 0 solid, above 0 sailcloth (light comes through), below 0 foam of that strength
const FS = `precision highp float;varying vec3 W,N,C;varying float E;
uniform vec3 SUN,AMB,KEY;uniform vec4 CLIP;uniform float FADE,MASK;uniform vec2 RES;uniform sampler2D T;
void main(){
if((W.y-CLIP.x)*CLIP.y<0.||(W.y<CLIP.z&&W.z>CLIP.w))discard;
vec3 n=normalize(N),v=normalize(W-vec3(0.,20.5,0.));if(dot(n,v)>0.)n=-n;
float a=FADE*(1.-MASK*texture2D(T,vec2(gl_FragCoord.x/RES.x,1.-gl_FragCoord.y/RES.y)).a);
vec3 l=AMB*(.80+.20*n.y)+KEY*max(dot(n,SUN),0.),c=C*l;
if(E>0.)c=C*(AMB+KEY*(.25+.75*abs(dot(n,SUN))));if(E<0.){a*=-E;c=C*(AMB+KEY*.5);}
gl_FragColor=vec4(min(c,1.)*a,a);}`;
// lamps: soft round points
const VL = `attribute vec3 p,c;attribute float r;uniform float K;varying vec3 C;
void main(){C=c;gl_Position=vec4((2.*850./1440.-1.)*p.z+2.*1100./1440.*p.x,(1.-860./760.)*p.z+2.*1100./760.*(p.y-20.5),p.z*1.004-8.02,p.z);gl_PointSize=r*K;}`;
const FL = `precision highp float;varying vec3 C;uniform vec2 RES;uniform sampler2D T;
void main(){float d=length(gl_PointCoord-.5)*2.,m=1.-texture2D(T,vec2(gl_FragCoord.x/RES.x,1.-gl_FragCoord.y/RES.y)).a;
gl_FragColor=vec4(C*(smoothstep(.24,.12,d)+.32*pow(max(0.,1.-d),2.5))*m,0.);}`;
const LIGHT = {
  Day: { SUN: [-.581, .742, -.336], AMB: [.60, .65, .70], KEY: [.52, .49, .43] },
  Dusk: { SUN: [.08, .22, .97], AMB: [.22, .25, .32], KEY: [.55, .32, .18] },
  Night: { SUN: [.03, .30, .95], AMB: [.042, .056, .085], KEY: [.05, .06, .09] } };

// ---------- shapes: x forward, y to starboard, z up
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
class Shape {
  constructor() { this.v = []; }
  tri(a, b, c, col, e = 0) { const n = unit(cross(sub(b, a), sub(c, a))); [a, b, c].forEach((p, i) => this.v.push(...p, ...n, ...col, Array.isArray(e) ? e[i] : e)); return this; }
  quad(a, b, c, d, col, e) { return this.tri(a, b, c, col, e).tri(a, c, d, col, e); }
  box(x0, x1, y0, y1, z0, z1, col, e) {
    const p = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    return this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), col, e).quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), col, e)
      .quad(p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), col, e).quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), col, e)
      .quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), col, e).quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), col, e);
  }
  rod(a, b, w, col) {
    const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), t = cross(d, s), q = (p, i, j) => p.map((x, k) => x + (s[k] * i + t[k] * j) * w / 2);
    [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]].forEach(([i, j, k, l]) => this.quad(q(a, i, j), q(b, i, j), q(b, k, l), q(a, k, l), col)); return this;
  }
  // a boat hull of length L: half beam B, sheer height bow/stern, with a boot stripe
  hull(L, B, bow, stern, side, deck, boot = [.35, .05, .06]) {
    const N = 12, st = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = (t - .5) * L, w = B * (t < .45 ? .86 + .14 * Math.sin(t / .45 * 1.571) : Math.pow(Math.max(0, 1 - Math.pow((t - .45) / .55, 2.3)), .8)), h = stern + (bow - stern) * t * t, rake = Math.max(0, t - .6) * L * .10;
      st.push([[x + rake, w, h], [x + rake * .15, w * .84, .20], [x, w * .74, -.4], [x + rake, w, h - .10]]);
    }
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
      const m = (p) => [p[0], p[1] * s, p[2]], [a, b, c] = st[i], [d, e, f] = st[i + 1];
      this.quad(m(a), m(d), m(e), m(b), side).quad(m(b), m(e), m(f), m(c), boot).quad(m(a), m(d), [d[0], 0, d[2] + .05], [a[0], 0, a[2] + .05], deck);
    }
    const [a, b, c] = st[0]; this.quad(a, [a[0], -a[1], a[2]], [b[0], -b[1], b[2]], b, side).quad(b, [b[0], -b[1], b[2]], [c[0], -c[1], c[2]], c, boot); return this;
  }
  wake(L, B, len) { // two arms of foam and churned water astern
    const f = [.95, .98, 1], z = .04;
    for (const s of [-1, 1]) {
      this.tri([L * .42, 0, z], [-L * .5, s * B * 1.15, z], [-L * .5, s * (B * 1.15 + .55), z], f, [-.7, -.55, -.1]);
      this.quad([-L * .5, s * B * 1.1, z], [-L * .5, s * (B * 1.1 + .6), z], [-L * .5 - len, s * (B + len * .30), z], [-L * .5 - len, s * (B + len * .23), z], f, 0);
      const k = this.v.length / 10 - 6; [-.5, -.1, 0, -.5, 0, 0].forEach((e, i) => { this.v[(k + i) * 10 + 9] = e || -.001; });
    }
    this.quad([-L * .46, -B * .6, z], [-L * .46, B * .6, z], [-L * .5 - len * .7, B * .8, z], [-L * .5 - len * .7, -B * .8, z], f, 0);
    const k = this.v.length / 10 - 6; [-.55, -.55, 0, -.55, 0, 0].forEach((e, i) => { this.v[(k + i) * 10 + 9] = e || -.001; }); return this;
  }
}
const WHITE = [.93, .94, .93], CREAM = [.86, .84, .77], NAVY = [.09, .14, .27], GLASS = [.08, .11, .14], ALU = [.70, .72, .74], TEAK = [.52, .38, .25], STEEL = [.70, .745, .76], SHADE = [.40, .43, .45], RUST = [.33, .30, .28];

const span = () => {
  const s = new Shape(), top = [[-11.1, 2.55], [-.3, 2.72], [.7, 3.6], [1.8, 4.1], [3.9, 4.32], [5.7, 4.18], [7.1, 3.62], [9.3, 2.05], [11.2, .85], [13.6, .05], [16.3, -.27], [25, -.47], [45.4, -.78]];
  const at = (u) => { let i = 0; while (i < top.length - 2 && top[i + 1][0] < u) i++; const [a, b] = [top[i], top[i + 1]]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); };
  for (const g of [-1, 1]) {
    const y = g * 5, o = g * 5.22, i = g * 4.78;
    for (let k = 0; k < top.length - 1; k++) {
      const [u0, t0] = top[k], [u1, t1] = top[k + 1], cw = k === 0, b = cw ? -1.95 : -3.7;
      if (cw) { s.box(u0, u1, Math.min(g * 4.3, g * 5.6), Math.max(g * 4.3, g * 5.6), b, 2.6, STEEL); continue; }
      s.quad([u0, y, b], [u1, y, b], [u1, y, t1], [u0, y, t0], STEEL);
      s.quad([u0, o, t0], [u1, o, t1], [u1, i, t1], [u0, i, t0], [.80, .84, .85]).quad([u0, o, t0 - .16], [u1, o, t1 - .16], [u1, o, t1], [u0, o, t0], [.78, .82, .83]).quad([u0, i, t0 - .16], [u1, i, t1 - .16], [u1, i, t1], [u0, i, t0], STEEL);
    }
    s.box(.2, 45.4, Math.min(o, i), Math.max(o, i), -3.78, -3.6, SHADE);
    for (let u = .9; u < 45.4; u += 1.98) for (const [a, b] of [[y, o], [y, i]]) s.box(u - .05, u + .05, Math.min(a, b), Math.max(a, b), -3.6, at(u) - .1, [.62, .66, .68]);
    s.box(45.3, 45.42, Math.min(o, i), Math.max(o, i), -3.7, -.8, STEEL);
    for (const f of [y, g * 5.3]) for (let k = 0; k < 10; k++) { const a = k * .6283, b = a + .6283; s.tri([3.9, f + g * .05, 0], [3.9 + .62 * Math.cos(a), f + g * .05, .62 * Math.sin(a)], [3.9 + .62 * Math.cos(b), f + g * .05, .62 * Math.sin(b)], SHADE); }
    for (let u = 1.4 - 11; u < -.6; u += 1.2) s.box(u - .04, u + .04, Math.min(g * 5.6, g * 5.68), Math.max(g * 5.6, g * 5.68), -1.9, 2.5, [.62, .66, .68]);
  }
  // floor: beams, stringers, bracing, open ties and rails
  for (let u = 6; u < 45.4; u += 3.93) { s.box(u - .16, u + .16, -4.8, 4.8, -3.7, -2.75, SHADE); if (u < 41) s.rod([u, -4.7, -3.62], [u + 3.93, 4.7, -3.62], .16, SHADE).rod([u, 4.7, -3.62], [u + 3.93, -4.7, -3.62], .16, SHADE); }
  for (const y of [-2.9, -1.3, 1.3, 2.9]) s.box(5, 45.3, y - .13, y + .13, -3.3, -2.62, [.48, .51, .53]);
  for (let u = 5.2; u < 45.3; u += .85) for (const g of [-2.1, 2.1]) s.box(u - .14, u + .14, g - 1.3, g + 1.3, -2.62, -2.4, RUST);
  for (const g of [-2.1, 2.1]) for (const h of [-.72, .72]) s.box(5, 45.3, g + h - .05, g + h + .05, -2.4, -2.22, [.55, .52, .50]);
  return s;
};
const frame = () => { // the towers that carry the trunnions; they stay put
  const s = new Shape();
  for (const y of [-5.75, 5.75]) { for (const d of [-2.7, 2.7]) s.rod([3.9 + d * .1, y, .3], [3.9 + d, y, -4.55], .42, STEEL); s.rod([2.3, y, -2.6], [5.5, y, -2.6], .3, STEEL); }
  return s;
};
const ports = (s, L, y, z, n, step, x0) => { for (let i = 0; i < n; i++) for (const g of [-1, 1]) s.box(x0 + i * step, x0 + i * step + step * .6, Math.min(g * y, g * (y + .02)), Math.max(g * y, g * (y + .02)), z, z + .22, GLASS); };
const sloop = (hullCol, sails) => {
  const s = new Shape().hull(11, 1.75, 1.35, 1.0, hullCol, TEAK, [.12, .22, .42]);
  s.box(-1.6, 2.7, -.95, .95, 1.05, 1.62, WHITE); ports(s, 11, .95, 1.25, 4, .95, -1.2);
  s.rod([.9, 0, 1.2], [.9, 0, 15.4], .20, ALU).rod([.8, 0, 2.6], [-3.7, 0, 2.5], .16, ALU).rod([.9, -.95, 8.2], [.9, .95, 8.2], .09, ALU);
  for (const g of [-1, 1]) s.rod([.8, g * 1.6, 1.1], [.9, g * .95, 8.2], .035, ALU).rod([.9, g * .95, 8.2], [.9, 0, 15.2], .035, ALU);
  s.rod([5.9, 0, 1.4], [.9, 0, 15.3], sails ? .04 : .15, sails ? ALU : WHITE).rod([-5.4, 0, 1.1], [.9, 0, 15.3], .035, ALU);
  if (sails) {
    const cl = [.96, .95, .90];
    for (let k = 0; k < 6; k++) { // mainsail and jib, bellied to leeward
      const f = (t) => [[.8, .02, 2.9 + 12 * t], [.8 - 4.5 * (1 - t) - .35 * Math.sin(t * 3.14), .75 * Math.sin((.15 + t * .85) * 3.14) + .25 * (1 - t), 2.8 + 12 * t]], g = (t) => [[5.8 - 4.9 * t, 0, 1.7 + 12.6 * t], [.9 - .15 + 1.1 * t - .6 * (1 - t), .95 * Math.sin((.2 + t * .8) * 3.14) + .4 * (1 - t), 2 + 12.3 * t]];
      for (const h of [f, g]) { const [a, b] = h(k / 6), [c, d] = h((k + 1) / 6), m = (p, q, y) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + y, (p[2] + q[2]) / 2], e = m(a, b, .4 * (1 - k / 6)), i = m(c, d, .4 * (1 - (k + 1) / 6)); s.quad(a, e, i, c, cl, 1).quad(e, b, d, i, cl, 1); }
    }
  } else s.rod([.6, 0, 2.86], [-3.6, 0, 2.76], .42, [.13, .22, .40]);
  s.box(-4.3, -2.9, -1.05, 1.05, 2.5, 2.6, [.13, .22, .40]); for (const g of [-1, 1]) s.rod([-2.9, g, 1.1], [-2.9, g, 2.5], .05, ALU);
  person(s, -3.6, .3, 1.0, [.70, .20, .16]); person(s, -2.4, -.6, .95, [.20, .40, .62]); return s;
};
const person = (s, x, y, z, col) => s.box(x - .16, x + .16, y - .22, y + .22, z, z + .95, col).box(x - .11, x + .11, y - .11, y + .11, z + .98, z + 1.24, [.72, .53, .42]);
const cruiser = () => {
  const s = new Shape().hull(12, 2.05, 1.9, 1.25, WHITE, CREAM, NAVY);
  s.box(-2.9, 3.0, -1.6, 1.6, 1.3, 2.75, WHITE).box(-2.6, 3.03, -1.63, 1.63, 1.95, 2.5, GLASS).box(-3.6, 2.2, -1.75, 1.75, 2.75, 2.88, WHITE);
  s.box(-2.2, 1.3, -1.4, 1.4, 2.88, 3.45, WHITE).box(1.25, 1.4, -1.35, 1.35, 3.4, 3.8, GLASS).box(-2.4, .8, -1.45, 1.45, 4.75, 4.85, NAVY);
  for (const g of [-1, 1]) for (const x of [-2.2, .6]) s.rod([x, g * 1.35, 3.4], [x, g * 1.35, 4.8], .06, ALU);
  s.rod([5.4, -.7, 2.6], [5.4, .7, 2.6], .05, ALU); person(s, .3, .4, 3.0, [.85, .85, .82]); person(s, -4.4, -.5, 1.25, [.20, .45, .50]); return s;
};
const lobster = () => {
  const s = new Shape().hull(10.5, 1.8, 1.95, .85, [.17, .33, .30], CREAM, [.40, .08, .07]);
  s.box(.4, 2.9, -1.2, 1.2, 1.2, 2.75, WHITE).box(.7, 2.93, -1.23, 1.23, 1.95, 2.5, GLASS).box(-1.4, 3.1, -1.4, 1.4, 2.75, 2.88, WHITE).rod([.6, 0, 2.8], [.6, 0, 5.0], .08, ALU).rod([-1.2, 1.2, .9], [-1.2, 1.2, 2.8], .08, WHITE);
  for (let i = 0; i < 3; i++) s.box(-4.6 + i * .95, -3.8 + i * .95, -1.1, .9, .85, 1.35 + (i === 1 ? .45 : 0), [.72, .62, .18]);
  person(s, -.9, .6, .9, [.88, .45, .10]); return s;
};
const runabout = () => {
  const s = new Shape().hull(7, 1.2, 1.2, .85, WHITE, CREAM, [.15, .35, .55]);
  s.box(-.5, .5, -.4, .4, .9, 1.9, WHITE).box(.4, .52, -.42, .42, 1.8, 2.2, GLASS).box(-1.1, .9, -.85, .85, 2.75, 2.83, [.15, .35, .55]).box(-3.95, -3.4, -.3, .3, .4, 1.55, [.12, .13, .15]);
  for (const g of [-1, 1]) for (const x of [-.9, .7]) s.rod([x, g * .7, .9], [x, g * .7, 2.8], .05, ALU); person(s, -.8, 0, .9, [.80, .30, .25]); person(s, 1.6, .3, .95, [.25, .35, .60]); return s;
};
const dragger = () => { // a small fishing boat with tall rigging
  const s = new Shape().hull(15, 2.5, 2.9, 1.5, [.12, .22, .40], [.45, .42, .38], [.42, .10, .08]);
  s.box(1.2, 4.6, -1.6, 1.6, 1.9, 4.6, WHITE).box(1.5, 4.63, -1.63, 1.63, 3.5, 4.2, GLASS).rod([.6, 0, 1.6], [.6, 0, 11.5], .24, [.78, .62, .22]).rod([-6.2, -1.7, 1.5], [-6.2, -1.7, 5.4], .22, [.78, .62, .22]).rod([-6.2, 1.7, 1.5], [-6.2, 1.7, 5.4], .22, [.78, .62, .22]).rod([-6.2, -1.7, 5.4], [-6.2, 1.7, 5.4], .22, [.78, .62, .22]);
  for (const g of [-1, 1]) s.rod([.6, g * 1.7, 2], [.4, g * 2.6, 11.5], .15, [.78, .62, .22]).rod([.6, 0, 11.3], [-6.2, g * 1.7, 5.3], .04, ALU); s.rod([.6, 0, 11.4], [7.6, 0, 3], .04, ALU);
  s.box(-5.4, -3.8, -1.1, 1.1, 1.6, 2.7, [.25, .42, .36]); person(s, -2, .6, 1.6, [.88, .45, .10]); return s;
};
// top: height of the masthead lamp. tall: needs the bridge up.
const BOATS = {
  sloop: { make: () => sloop(WHITE), L: 11, B: 1.75, v: 5, tall: true, top: 9 }, blue: { make: () => sloop(NAVY), L: 11, B: 1.75, v: 5, tall: true, top: 9 },
  sail: { make: () => sloop(WHITE, true), L: 11, B: 1.75, v: 5, tall: true, top: 9, heel: .16 }, dragger: { make: dragger, L: 15, B: 2.5, v: 5, tall: true, top: 8 },
  cruiser: { make: cruiser, L: 12, B: 2.05, v: 7, top: 5.2 }, lobster: { make: lobster, L: 10.5, B: 1.8, v: 7, top: 5 }, runabout: { make: runabout, L: 7, B: 1.2, v: 9, top: 3 } };

// ---------- courses on the water, as [X, Z]. Boats keep to the right; hold and clear are where they wait and where they are through.
const course = (pts, hold, clear) => {
  const o = [], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); let q = null;
  for (let i = 0; i < pts.length - 1; i++) { const g = (k) => pts[Math.min(Math.max(k, 0), pts.length - 1)]; for (let t = 0; t < 1; t += .002) { const p = [0, 1].map((k) => cr(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], t)); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1) { o.push(p); q = p; } } }
  const near = ([x, z]) => o.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(o[b][0] - x, o[b][1] - z) ? i : b), 0);
  return { o, hold: hold ? near(hold) : 1e9, clear: clear ? near(clear) : -1 };
};
const COURSES = {
  in: course([[-205, 232], [-110, 200], [-35, 186], [12, 197], [38, 209], [62, 212], [84, 215], [118, 244], [168, 325], [235, 395], [270, 410]], [24, 203], [86, 216]),
  out: course([[290, 450], [205, 372], [145, 285], [104, 236], [84, 216], [62, 212], [38, 215], [6, 230], [-45, 262], [-140, 325], [-310, 345]], [106, 238], [32, 217]),
  loop: course([[-430, 500], [-250, 440], [-110, 385], [-72, 335], [-120, 295], [-270, 285], [-400, 290]]) };

const pickOne = (w) => { let r = Math.random() * w.reduce((a, x) => a + x[1], 0); for (const [k, p] of w) if ((r -= p) <= 0) return k; return w[0][0]; };
const rnd = (a, b) => a + Math.random() * (b - a), ease = (x) => x * x * (3 - 2 * x);

class SceneLife {
  constructor(view) {
    this.view = view; this.k = 0; this.fade = 0; this.boats = []; this.flocks = []; this.t = 0; this.nextBoat = 0; this.nextBird = 4; this.settle = 3; this.ok = false;
    const ask = new URLSearchParams(location.search).get('season'), m = new Date().getMonth() + 1;
    this.month = ask === 'summer' ? 7 : ask === 'winter' ? 1 : m; this.season = this.month >= SEASON[0] && this.month <= SEASON[1];
    if (view.mq.matches) return; // reduced motion: leave the picture still, bridge down
    try { this.init(); this.ok = true; } catch (e) { console.warn('Scene life unavailable', e.message); return; }
    let last = 0, drawn = 0;
    const tick = (now) => {
      if (!this.ok) return; requestAnimationFrame(tick);
      if (!view.sea || now - last < 30) return; const gap = (now - last) / 1000; last = now;
      if (gap > 3) this.wake();
      this.step(Math.min(gap, .1)); if (view.shown || !drawn) { this.draw(); drawn = 1; }
    };
    requestAnimationFrame(tick);
  }
  init() {
    const v = this.view, land = v.els.scene, mk = () => { const c = document.createElement('canvas'); land.after(c); return c; };
    this.cv = mk(); this.open = mk(); this.open.style.visibility = 'hidden';
    const g = this.g = this.cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true }); if (!g) { this.cv.remove(); this.open.remove(); throw new Error('no WebGL'); }
    const prog = (a, b, at) => { const p = g.createProgram(); [[g.VERTEX_SHADER, a], [g.FRAGMENT_SHADER, b]].forEach(([t, s]) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); g.attachShader(p, o); }); at.forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('link'); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
    this.solid = prog(VS, FS, ['p', 'n', 'c', 'e']); this.lamp = prog(VL, FL, ['p', 'c', 'r']);
    this.mesh = { span: this.load(span()), frame: this.load(frame()) }; this.dyn = g.createBuffer();
    for (const k in BOATS) { const b = BOATS[k]; this.mesh[k] = this.load(b.make()); this.mesh[k + 'W'] = this.load(new Shape().wake(b.L, b.B, b.v * 2.2)); }
    this.tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [k, x] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, x);
    const im = v.pic('img/mask-front.webp'); im.decode().then(() => { g.bindTexture(g.TEXTURE_2D, this.tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); this.masked = true; }).catch(() => {});
    this.cv.addEventListener('webglcontextlost', () => { this.ok = false; this.k = this.fade = 0; this.show(false); this.cv.remove(); });
  }
  load(s) { const g = this.g, b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(s.v), g.STATIC_DRAW); return { b, n: s.v.length / 10 }; }

  // ---------- the bridge
  // A train may only run once the span is down and the picture is whole again.
  get down() { return !this.ok || (this.k === 0 && this.fade === 0); }
  // The view with the span taken out, for the current sky. True once it can be shown.
  patch() {
    const v = this.view, sky = v.sky; if (this.has === sky) return true;
    const land = v.els.scene, im = v.pic(`img/open-${sky.toLowerCase()}.webp`);
    if (!land.complete || !land.naturalWidth || !im.complete || !im.naturalWidth) return false;
    const c = this.open, W = land.naturalWidth, z = W / 1440, g = c.getContext('2d'), b = BOX.map((x) => x * z);
    c.width = W; c.height = land.naturalHeight; g.drawImage(land, 0, 0); g.clearRect(...b); g.drawImage(im, ...b); this.has = sky; return true;
  }
  show(open) { if (this.isOpen === open) return; this.isOpen = open; this.open.style.visibility = open ? 'visible' : 'hidden'; this.view.els.scene.style.visibility = open ? 'hidden' : 'visible'; }
  trainNear() { const v = this.view; return v.busy || !!v.hold || (v.due != null && v.due - Date.now() < CLOSE_AHEAD * 1000); }
  wake() { // the page was asleep: put the bridge where it belongs and start the water afresh
    if (this.trainNear()) { this.k = this.fade = 0; } this.boats = []; this.flocks = []; this.nextBoat = this.t + 2; this.nextBird = this.t + 3;
  }
  bridge(dt) {
    const tall = this.boats.filter((b) => b.kind.tall && b.c.clear > 0), inside = tall.some((b) => b.inside);
    const wanted = this.season || tall.some((b) => b.s < b.c.clear && b.s > b.c.hold - 70);
    this.wait = this.trainNear(); if (this.t < this.settle && this.down) return;
    const up = inside ? this.k > 0 : wanted && !this.wait, ready = this.masked && this.patch();
    if (up && ready) { if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / FADE); else this.k = Math.min(1, this.k + dt / SWING); }
    else if (!up) { if (this.k > 0) this.k = Math.max(0, this.k - dt / (this.view.hold ? SWING / 2 : SWING)); // quicker when someone is waiting on a preview
      else this.fade = Math.max(0, this.fade - dt / FADE); }
    this.show(this.fade >= 1 && this.has === this.view.sky || (this.k > 0 && !!this.has));
  }

  // ---------- boats
  boat() {
    const night = this.view.sky === 'Night', way = pickOne([['in', 4], ['out', 4], ['loop', this.season && !night ? 3 : 0]]);
    const kind = way === 'loop' ? pickOne([['sail', 5], ['runabout', 1]]) : pickOne(this.season ? (night ? [['lobster', 3], ['cruiser', 3], ['sloop', 2]] : [['sloop', 4], ['blue', 3], ['cruiser', 3], ['lobster', 2], ['runabout', 2], ['dragger', 1]]) : [['lobster', 3], ['dragger', 3]]);
    return this.launch(way, kind);
  }
  launch(way, name, s = 0) { const kind = BOATS[name], c = COURSES[way]; if (this.boats.some((b) => b.way === way && Math.abs(b.s - s) < 45)) return null; const b = { way, name, kind, c, s, v: kind.v * .8, ph: Math.random() * 9 }; this.boats.push(b); return b; }
  sail(dt) {
    if (this.t > this.nextBoat && this.masked) {
      if (!this.started) { this.started = true; const w = pickOne([['in', 1], ['out', 1]]); this.launch(w, this.season ? 'sloop' : 'dragger', COURSES[w].hold - 75); } else if (this.boats.length < 4) this.boat();
      this.nextBoat = this.t + (this.season ? rnd(25, 70) : rnd(80, 200)) * (this.view.sky === 'Night' ? 2.5 : 1);
    }
    for (const b of this.boats) {
      const half = b.kind.L / 2, stop = b.c.hold - half; let room = 1e9;
      if (!b.inside && !b.through && b.s <= stop + 1) {
        const free = !this.boats.some((o) => o !== b && o.inside), clear = b.kind.tall ? this.k === 1 && !this.wait : this.k === 0 || this.k === 1;
        if (b.s > stop - 14 && free && clear) b.inside = true; else room = stop - b.s;
      }
      if (b.inside && b.s > b.c.clear + half) { b.inside = false; b.through = true; }
      for (const o of this.boats) if (o !== b && o.way === b.way && o.s > b.s) room = Math.min(room, o.s - b.s - 24);
      const hurry = b.inside && this.wait ? 1.7 : 1, goal = Math.min(b.kind.v * (b.inside ? .8 : 1) * hurry, Math.sqrt(Math.max(0, room) * 1.6));
      b.v += Math.max(-3 * dt, Math.min(1.2 * dt, goal - b.v)); if (room < .3) b.v = 0; b.s += b.v * dt;
    }
    this.boats = this.boats.filter((b) => b.s < b.c.o.length - 2);
  }
  place(b) { const o = b.c.o, f = (s) => { s = Math.min(Math.max(s, 0), o.length - 1.001); const i = s | 0, t = s - i; return [o[i][0] + (o[i + 1][0] - o[i][0]) * t, o[i][1] + (o[i + 1][1] - o[i][1]) * t]; }, p = f(b.s), a = f(b.s - 4), c = f(b.s + 4), d = unit([c[0] - a[0], c[1] - a[1]]); return [p, d]; }
  // columns: forward, starboard, up, position. roll and pitch in radians
  matrix(p, y, d, roll, pitch, flip = 1) {
    const f = [d[0] * Math.cos(pitch), Math.sin(pitch), d[1] * Math.cos(pitch)], r0 = [d[1], 0, -d[0]], u0 = [-d[0] * Math.sin(pitch), Math.cos(pitch), -d[1] * Math.sin(pitch)], c = Math.cos(roll), s = Math.sin(roll);
    const r = r0.map((x, i) => x * c + u0[i] * s), u = u0.map((x, i) => x * c - r0[i] * s), m = [f, r, u].map((q) => [q[0], q[1] * flip, q[2], 0]); return [].concat(...m, [p[0], y, p[1], 1]);
  }

  // ---------- birds
  birds() {
    if (this.t < this.nextBird || this.view.sky === 'Night') return; this.nextBird = this.t + rnd(9, 32);
    const geese = [3, 4, 9, 10, 11, 12].includes(this.month), k = pickOne([['gull', 6], ['glide', 3], ['shag', 2], ['geese', geese ? 1.5 : 0]]), dir = Math.random() < .5 ? 1 : -1, F = { k, dir, t0: this.t, list: [] };
    const z = k === 'geese' ? rnd(210, 320) : k === 'shag' ? rnd(170, 260) : rnd(42, 105), n = k === 'geese' ? 7 + (Math.random() * 7 | 0) : k === 'shag' ? 1 + (Math.random() * 4 | 0) : k === 'glide' ? 1 + (Math.random() * 2 | 0) : 1 + (Math.random() * 5 | 0);
    F.z = z; F.v = k === 'geese' ? 17 : k === 'shag' ? 15 : rnd(8, 11); F.y = k === 'shag' ? WL + 1.4 : 20.5 + rnd(k === 'geese' ? 150 : 55, k === 'geese' ? 260 : 230) * z / 1100;
    F.x = dir > 0 ? -850 / 1100 * z - 8 : 590 / 1100 * z + 8; F.end = (1440 / 1100 * z + 60) / F.v + 6;
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, r = Math.ceil(i / 2); F.list.push(k === 'geese' ? [-r * 2.1 + rnd(-.3, .3), rnd(-.3, .3), side * r * 1.9, rnd(0, 6)] : [-i * rnd(1.8, 4), k === 'shag' ? rnd(-.1, .2) : rnd(-3, 3), rnd(-6, 6), rnd(0, 6)]); }
    this.flocks.push(F);
  }
  flap(out) { // builds this frame's birds as triangles
    this.flocks = this.flocks.filter((f) => this.t - f.t0 < f.end);
    for (const F of this.flocks) for (const [ox, oy, oz, ph] of F.list) {
      const t = this.t - F.t0, dark = F.k === 'geese' || F.k === 'shag', S = F.k === 'geese' ? 1.25 : F.k === 'shag' ? 1 : 1.12, rate = F.k === 'geese' ? 15 : F.k === 'shag' ? 24 : 14;
      const glide = F.k === 'glide' ? .96 : F.k === 'gull' ? ease(Math.min(1, Math.max(0, Math.sin(t * .8 + ph) * 1.6))) : 0, w = Math.sin(t * rate + ph), a1 = (w * .62 + .12) * (1 - glide) + .22 * glide, a2 = (Math.sin(t * rate + ph - .9) * .75 - .12) * (1 - glide) - .16 * glide;
      const yaw = dark ? 0 : Math.sin(t * .55 + ph) * .35, bank = dark ? 0 : -Math.cos(t * .55 + ph) * .30 * (F.k === 'glide' ? 1.5 : 1), wob = dark ? 0 : Math.sin(t * .7 + ph * 2) * 1.1;
      const d = [Math.cos(yaw) * F.dir, Math.sin(yaw)], M = this.matrix([F.x + F.dir * (F.v * t + ox), F.z + oz + (dark ? 0 : Math.sin(t * .55 + ph) * 5)], F.y + oy + wob - (1 - glide) * a1 * .07, d, bank, dark ? 0 : Math.cos(t * .7 + ph * 2) * .09);
      const T = (p) => [0, 1, 2].map((i) => (M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2]) * S + M[12 + i]), body = dark ? (F.k === 'geese' ? [.36, .31, .27] : [.09, .09, .10]) : [.96, .96, .95], wing = dark ? (F.k === 'geese' ? [.30, .26, .23] : [.10, .10, .11]) : [.66, .69, .73], tip = [.10, .10, .12];
      const q = (a, b, c, d2, col) => out.quad(T(a), T(b), T(c), T(d2), col), neck = dark ? .42 : .25;
      const ring = [[-.30, .015, 0], [-.12, .075, 0], [.08, .085, 0], [.20, .05, .01], [.20 + neck, .035, .03]]; // body, head and tail
      for (let i = 0; i < 4; i++) { const [x0, r0, z0] = ring[i], [x1, r1, z1] = ring[i + 1], col = i === 3 && dark ? tip : body, c = [[0, 1], [1, 0], [0, -1], [-1, 0]]; for (let j = 0; j < 4; j++) { const [a, b] = c[j], [e, f] = c[(j + 1) % 4]; q([x0, a * r0, z0 + b * r0], [x1, a * r1, z1 + b * r1], [x1, e * r1, z1 + f * r1], [x0, e * r0, z0 + f * r0], col); } }
      if (!dark) out.tri(T([.45, 0, .06]), T([.53, 0, .0]), T([.45, 0, -.0]), [.90, .65, .15]);
      out.tri(T([-.25, 0, .01]), T([-.45, .09, .01]), T([-.45, -.09, .01]), dark ? tip : body);
      for (const g of [-1, 1]) {
        const y1 = .34 * Math.cos(a1), z1 = .34 * Math.sin(a1), a = a1 + a2, y2 = y1 + .26 * Math.cos(a), z2 = z1 + .26 * Math.sin(a), y3 = y2 + .13 * Math.cos(a), z3 = z2 + .13 * Math.sin(a);
        q([.13, g * .05, .03], [.19, g * y1, z1], [-.03, g * y1, z1], [-.08, g * .05, .03], wing); q([.19, g * y1, z1], [.09, g * y2, z2], [-.04, g * y2, z2], [-.03, g * y1, z1], wing); out.tri(T([.09, g * y2, z2]), T([-.03, g * y3, z3]), T([-.04, g * y2, z2]), tip);
      }
    }
  }

  step(dt) { this.t += dt; this.bridge(dt); this.sail(dt); this.birds(); }
  draw() {
    const g = this.g, c = this.cv, cw = c.clientWidth, ch = c.clientHeight; if (!cw) return;
    const q = Math.min(devicePixelRatio || 1, 2, 2600 / cw), W = Math.round(cw * q), H = Math.round(ch * q); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.viewport(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.depthMask(true); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const { p, u } = this.solid, L = LIGHT[this.view.sky], day = this.view.sky === 'Day', lamps = [];
    g.useProgram(p); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.bindTexture(g.TEXTURE_2D, this.tex);
    g.uniform3fv(u.SUN, unit(L.SUN)); g.uniform3fv(u.AMB, L.AMB); g.uniform3fv(u.KEY, L.KEY); g.uniform2f(u.RES, W, H); g.uniform1f(u.MASK, 1); g.uniform1f(u.FADE, 1);
    const attr = (sizes, step) => { let o = 0; for (let i = 0; i < 4; i++) { if (i < sizes.length) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, sizes[i], g.FLOAT, false, step * 4, o * 4); o += sizes[i]; } else g.disableVertexAttribArray(i); } };
    const put = (m, M) => { g.bindBuffer(g.ARRAY_BUFFER, m.b); attr([3, 3, 3, 1], 10); g.uniformMatrix4fv(u.M, false, M); g.drawArrays(g.TRIANGLES, 0, m.n); };
    const none = [-99, 1, -99, 0], hull = [WL, 1, -99, 0], ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const set = this.boats.map((b) => { const [P, d] = this.place(b), t = this.t, heel = (b.kind.heel || 0) + Math.sin(t * .9 + b.ph) * .025, pitch = Math.sin(t * 1.3 + b.ph) * .012 + (b.kind.tall ? 0 : b.v * .006), y = Math.sin(t * 1.1 + b.ph) * .06; return { b, P, d, heel, pitch, y }; }).sort((a, b) => b.P[1] - a.P[1]);
    // broken reflections first, then foam, then everything solid
    g.uniform4f(u.CLIP, WL, -1, -99, 0); for (const s of set) { g.uniform1f(u.FADE, day ? .20 : .28); put(this.mesh[s.b.name], this.matrix(s.P, WL - s.y, s.d, s.heel, s.pitch, -1)); }
    g.clear(g.DEPTH_BUFFER_BIT); g.depthMask(false); g.uniform4fv(u.CLIP, none); for (const s of set) { const f = Math.min(1, s.b.v / s.b.kind.v); if (f > .03) { g.uniform1f(u.FADE, f * .75); put(this.mesh[s.b.name + 'W'], this.matrix(s.P, WL, s.d, 0, 0)); } }
    g.depthMask(true); g.uniform1f(u.FADE, 1); g.uniform4fv(u.CLIP, hull); for (const s of set) put(this.mesh[s.b.name], this.matrix(s.P, WL + s.y, s.d, s.heel, s.pitch));
    const k = ease(this.k), ang = OPEN * k, co = Math.cos(ang), si = Math.sin(ang), o = [P0[0] + A[0] * PIV * (1 - co), P0[1] - PIV * si, P0[2] + A[1] * PIV * (1 - co)];
    if (this.fade > 0) { // the span turns about its trunnions; the counterweights sink into the pit behind the pier
      g.uniform1f(u.FADE, this.fade); g.uniform4f(u.CLIP, -99, 1, 3.65, 215);
      put(this.mesh.span, [A[0] * co, si, A[1] * co, 0, R[0], 0, R[1], 0, -A[0] * si, co, -A[1] * si, 0, ...o, 1]);
      g.uniform4fv(u.CLIP, none); put(this.mesh.frame, [A[0], 0, A[1], 0, R[0], 0, R[1], 0, 0, 1, 0, 0, ...P0, 1]);
      const tip = [45.6, 0, -1], w = this.k === 1; for (const y of [-5, 5]) lamps.push(...[0, 1, 2].map((i) => [A[0] * co * tip[0] - A[0] * si * tip[2] + R[0] * y, si * tip[0] + co * tip[2], A[1] * co * tip[0] - A[1] * si * tip[2] + R[1] * y][i] + o[i]), ...(w ? [.25, 1, .55] : [1, .20, .12]).map((x) => x * this.fade * (day ? .8 : 1)), day ? 9 : 16);
    }
    const air = new Shape(); this.flap(air);
    if (air.v.length) { g.uniform1f(u.FADE, 1); g.uniform4fv(u.CLIP, none); g.bindBuffer(g.ARRAY_BUFFER, this.dyn); g.bufferData(g.ARRAY_BUFFER, new Float32Array(air.v), g.DYNAMIC_DRAW); attr([3, 3, 3, 1], 10); g.uniformMatrix4fv(u.M, false, ID); g.drawArrays(g.TRIANGLES, 0, air.v.length / 10); }
    if (!day) for (const s of set) { // running lights: red to port, green to starboard, white at the masthead and stern, each seen only from its own side
      const M = this.matrix(s.P, WL + s.y, s.d, s.heel, s.pitch), at = (x, y, z) => [0, 1, 2].map((i) => M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]), to = unit([-s.P[0], -s.P[1]]), f = to[0] * s.d[0] + to[1] * s.d[1], r = to[0] * s.d[1] - to[1] * s.d[0], { L: l, B, top } = s.b.kind;
      if (f > -.38) { lamps.push(...at(.9, 0, top), 1, .96, .85, 15); if (r > -.03) lamps.push(...at(l * .3, B * .8, 1.7), .15, 1, .45, 13); if (r < .03) lamps.push(...at(l * .3, -B * .8, 1.7), 1, .16, .10, 13); } else lamps.push(...at(-l / 2, 0, 1.6), 1, .96, .85, 14);
    }
    if (lamps.length) {
      const l = this.lamp; g.useProgram(l.p); g.uniform2f(l.u.RES, W, H); g.uniform1f(l.u.K, W / 1440); g.blendFunc(g.ONE, g.ONE); g.depthMask(false);
      g.bindBuffer(g.ARRAY_BUFFER, this.dyn); g.bufferData(g.ARRAY_BUFFER, new Float32Array(lamps), g.DYNAMIC_DRAW); attr([3, 3, 1], 7); g.drawArrays(g.POINTS, 0, lamps.length / 7);
    }
  }
}
window.SceneLife = SceneLife;
})();
