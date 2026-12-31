"use strict";

/* ------------------------------------------------------------------
   YAHAN SE SAB BADLO
------------------------------------------------------------------- */
const OWNER = "Harshit";

// Google Apps Script ka Web App URL yahan daalo (google-sheet.gs dekho).
// Khaali rahega to site chalegi, par entries save nahi hongi.
const SHEET_URL = "https://script.google.com/macros/s/AKfycbxc9EYQjwIPQ6YLdooN5TWsxx8-D6FWSuoW1jJodE2-JxuWzIBhXR130GTs5Bddmb2_Ug/exec";

const TEXT = {
  hi: "Hi {naam}",
  start: "Screen par ungli rakho, aur hatana mat",
  holding: "Poora 2026 tumhari ungli par hai",
  early: "Itni jaldi nahi. Thoda aur pakdo",
  ready: "Ab jaane do",
  wish: "Happy New Year, {naam}",
  lines: [
    "May your year be an ocean of love and endless good days",
    "Carry forward your dreams and your best people",
    "I'd love to enter 2027 with limited people. You are a part of it 😁",
  ],
  thanks: "Bas itna hi. 2027 mein milte hain",
};

const QUESTIONS = [
  { q: "2026 mein {owner} ne kitna pareshan kiya?", options: ["Bilkul nahi, sharif hai", "Thoda bahut chalta hai", "Had se zyada", "{owner} kaun?"], joke: "Achha? Phir se socho" }, // aakhri option sirf mazaak hai
  { q: "{owner} ko kitna rate karoge?", slider: ["Itna bura bhi nahi hoon", "Dil toot gaya", "Chalo, 3 to mile", "Sudhar jaunga", "Beech mein latka diya", "Theek thaak", "Achha lag raha hai", "Arre waah", "Bas ek kam kyun?", "Pasand achhi hai aapki"] },
  { q: "2027 mein {owner} ke saath kya karoge?", write: "jaise: chaand par Maggi banayenge" },
];

/* Kuch naamon par alag se crackers aur emoji.
   Repo public hota hai, isliye yahan naam nahi, unke code rakhe hain.
   Naya naam jodna ho: site kholo, browser console mein nameCode("Naam")
   chalao, aur jo number aaye use list mein daal do.
   Uppercase, lowercase, space aur dohre akshar apne aap sambhal jaate hain. */
const SPECIAL = [2047157726, 827391495, 357765258, 2516680795, 3573592584];
const SPECIAL_EMOJI = "😉";
const LINE_SECONDS = 4.6;

const plainName = (n) => n.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}]/gu, "").replace(/(.)\1+/gu, "$1");
function nameCode(n) {
  let h = 2166136261;
  for (const c of "ny27" + plainName(n)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}
const isSpecial = (n) => [n, ...n.split(/\s+/)].some((w) => plainName(w) && SPECIAL.includes(nameCode(w)));

/* ---------- Setup ---------- */
const $ = (id) => document.getElementById(id);
const canvas = $("sky");
const clean = (s, n) => [...(s || "").replace(/\s+/g, " ").trim()].slice(0, n).join("");
let fullName = "", firstName = "", special = false;
const fillIn = (t) => t.replaceAll("{naam}", firstName).replaceAll("{owner}", OWNER);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HORIZON = 0.68; // upar se, screen ka kitna hissa aasmaan hai

const ICE = [[0.72, 0.86, 1], [0.86, 0.9, 1], [0.66, 0.7, 1], [1, 0.9, 0.78]];
const WARM = [[1, 0.68, 0.26], [1, 0.84, 0.52], [1, 0.36, 0.52], [1, 0.52, 0.3], [0.86, 0.42, 1]];
const PALETTES = [
  [[1, 0.78, 0.4], [1, 0.93, 0.74]],
  [[1, 0.36, 0.6], [1, 0.72, 0.8]],
  [[0.45, 0.72, 1], [0.84, 0.94, 1]],
  [[0.72, 0.42, 1], [1, 0.62, 0.86]],
  [[0.36, 0.95, 0.8], [0.9, 1, 0.8]],
];

let W = 0, H = 0, skyH = 0, scale = 1;
let clock = 0;
let mode = "gate"; // gate, idle, charge, ready, comet, hush, burst, free
let modeAt = 0;
let charge = 0, dawn = 0, flash = 0, shake = 0;
let word = "2026";
const finger = { x: 0, y: 0, down: false, lastX: 0, lastY: 0 };
const comet = { x: 0, y: 0, fromX: 0, fromY: 0 };

/* Kaam jo thodi der baad hone hain, animation ki apni ghadi par */
let jobs = [];
const after = (s, fn) => jobs.push({ at: clock + s, fn });

/* ---------- WebGL ---------- */
const QUAD_VS = `
attribute vec2 p; varying vec2 uv;
void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FADE_FS = `
precision mediump float; varying vec2 uv; uniform sampler2D tex; uniform float keep;
void main(){ gl_FragColor = vec4(max(texture2D(tex, uv).rgb * keep - .005, 0.), 1.); }`;

const BLUR_FS = `
precision mediump float; varying vec2 uv; uniform sampler2D tex; uniform vec2 dir;
void main(){
  vec3 c = texture2D(tex, uv).rgb * .227;
  c += (texture2D(tex, uv + dir * 1.385).rgb + texture2D(tex, uv - dir * 1.385).rgb) * .316;
  c += (texture2D(tex, uv + dir * 3.231).rgb + texture2D(tex, uv - dir * 3.231).rgb) * .0703;
  gl_FragColor = vec4(c, 1.);
}`;

const DOT_VS = `
attribute vec3 a; attribute vec4 c; uniform vec3 view; varying vec4 col;
void main(){
  col = c;
  gl_Position = vec4(a.x / view.x * 2. - 1., 1. - a.y / view.y * 2., 0., 1.);
  gl_PointSize = max(a.z * view.z, 1.5);
}`;

const DOT_FS = `
precision mediump float; varying vec4 col;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  float s = max(1. - d, 0.);
  gl_FragColor = vec4(col.rgb * col.a * s * (1. + s), 1.);
}`;

const SCENE_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv;
uniform sampler2D light, glow, glow2;
uniform vec2 size;
uniform float time, dawn, flash, hor;
uniform vec4 ripples[4];
uniform vec3 orb;

float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }

vec3 sky(vec2 q, float starry){
  float h = clamp((q.y - hor) / (1. - hor), 0., 1.);
  float ax = (q.x - .5) * size.x / size.y;
  vec3 zen = mix(vec3(.030,.045,.17), vec3(.085,.075,.30), dawn);
  vec3 mid = mix(vec3(.105,.095,.33), vec3(.42,.19,.50), dawn);
  vec3 low = mix(vec3(.27,.19,.50), vec3(1.,.56,.45), dawn);
  vec3 c = mix(low, mid, smoothstep(0., .42, h));
  c = mix(c, zen, smoothstep(.25, 1., h));

  // subah ki roshni, pahaadon ke peeche
  float sun = exp(-(ax * ax * 5. + h * h * 26.));
  c += sun * mix(vec3(.10,.08,.20), vec3(.62,.38,.16), dawn);

  // halke baadal
  float cl = fbm(vec2(ax * 3.2 + time * .012, h * 6.5 - ax * 1.4));
  c += smoothstep(.48, .85, cl) * mix(vec3(.05,.05,.15), vec3(.30,.10,.14), dawn) * (1. - h * .6);

  // taare
  vec2 g = q * size / 17.; vec2 id = floor(g); float n = hash(id);
  if (n > .80) {
    vec2 o = vec2(hash(id + 3.1), hash(id + 8.7)) * .7 + .15;
    float d = length(fract(g) - o);
    float tw = .55 + .45 * sin(time * (1. + n * 2.) + n * 90.);
    c += smoothstep(.13, .0, d) * tw * (n - .76) * 4.2 * smoothstep(.12, .5, h) * (1. - dawn * .45) * starry * vec3(.86,.92,1.);
  }

  // do parat pahaad
  float far  = .085 + .075 * noise(vec2(ax * 4.2 + 4., 1.)) + .02 * noise(vec2(ax * 17., 5.));
  float near = .018 + .080 * noise(vec2(ax * 5.5 + 31., 9.)) * smoothstep(.02, .5, abs(ax) + .1) + .012 * noise(vec2(ax * 30., 2.));
  c = mix(c, mix(vec3(.13,.11,.34), vec3(.50,.23,.47), dawn), smoothstep(far + .004, far - .004, h) * .85);
  c = mix(c, mix(vec3(.055,.055,.20), vec3(.20,.10,.31), dawn), smoothstep(near + .003, near - .003, h));
  return c;
}

void main(){
  vec3 c, L = vec3(0.);
  if (uv.y > hor) {
    c = sky(uv, 1.);
    L = texture2D(light, uv).rgb * 1.5 + texture2D(glow, uv).rgb * .55 + texture2D(glow2, uv).rgb * .55;
  } else {
    float d = (hor - uv.y) / hor;            // 0 kinara, 1 hamare paas
    float z = 1. / (d + .07);
    float ax = (uv.x - .5) * size.x / size.y;
    float w1 = noise(vec2(ax * z * 1.7, z * 5. + time * .75)) - .5;
    float w2 = noise(vec2(ax * z * 5. + 9., z * 12. + time * 1.3)) - .5;
    vec2 off = vec2(w1 * .055 + w2 * .02, w1 * .05 + w2 * .03) * (.25 + d);

    float ring = 0.;
    for (int i = 0; i < 4; i++) {
      vec2 v = (uv - ripples[i].xy) * vec2(size.x / size.y, 2.6);
      float r = length(v), t = ripples[i].z;
      float e = exp(-pow((r - t * .26) * 16., 2.)) * exp(-t * 1.5) * ripples[i].w;
      off += normalize(v + 1e-4) * e * .06;
      ring += e;
    }
    vec2 r = vec2(uv.x, hor + (hor - uv.y) * 1.75) + off;
    r.y = max(r.y, hor + .002);
    float fade = 1. - smoothstep(.0, 1.05, d) * .78;
    c = sky(r, .5) * mix(vec3(.72,.76,.95), vec3(.82,.70,.86), dawn) * fade;
    vec3 l = texture2D(light, r).rgb * .55 + texture2D(glow, r).rgb * .8
           + texture2D(glow2, r).rgb * 1.2 + texture2D(glow2, r + vec2(0., .06)).rgb * .5;
    L = l * .8 * fade * (1. - smoothstep(.08, .5, d) * .75);
    c += smoothstep(.22, .42, w2 + w1 * .4) * mix(vec3(.06,.07,.16), vec3(.30,.16,.15), dawn) * (1. - d);
    c += ring * vec3(.55,.42,.45);
    c += exp(-d * 45.) * mix(vec3(.10,.09,.22), vec3(.38,.20,.18), dawn);
  }
  // ungli par jama roshni
  vec2 o = (uv - orb.xy) * vec2(size.x / size.y, 1.);
  float od = length(o);
  L += orb.z * (vec3(1.,.82,.55) * exp(-od * od * 700.) * 1.5 + vec3(.85,.34,.50) * exp(-od * 9.) * .5);
  L += flash * (vec3(1.,.72,.42) * exp(-od * 5.) * 1.3 + vec3(.42,.15,.24) * .5);
  c = 1. - exp(-c * 1.28);
  c = 1. - (1. - c) * exp(-L * 1.9);
  c += (hash(uv * size + fract(time)) - .5) * .012;
  gl_FragColor = vec4(c, 1.);
}`;

let gl = null;
const P = {};
let trailA, trailB, glowA, glowB, wideA, wideB, quad, dots;

function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const cache = {};
  return { p, u: (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n))) };
}

function target(w, h) {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { tex, fb, w, h };
}

function buildTargets() {
  for (const t of [trailA, trailB, glowA, glowB, wideA, wideB]) {
    if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
  }
  const w = W * scale, h = H * scale;
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  trailA = target(w, h); trailB = target(w, h);
  glowA = target(w / 4, h / 4); glowB = target(w / 4, h / 4);
  wideA = target(w / 12, h / 12); wideB = target(w / 12, h / 12);
}

function initGL() {
  const opt = { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" };
  gl = canvas.getContext("webgl", opt);
  if (!gl) return false;
  try {
    P.fade = program(QUAD_VS, FADE_FS);
    P.blur = program(QUAD_VS, BLUR_FS);
    P.dot = program(DOT_VS, DOT_FS);
    P.scene = program(QUAD_VS, SCENE_FS);
  } catch (e) {
    console.error(e);
    return false;
  }
  quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  dots = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, dots);
  gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
  return true;
}

function fill(prog, dst, textures) {
  gl.useProgram(prog.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
  gl.viewport(0, 0, dst ? dst.w : canvas.width, dst ? dst.h : canvas.height);
  Object.entries(textures).forEach(([name, t], i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.uniform1i(prog.u(name), i);
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  const a = gl.getAttribLocation(prog.p, "p");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
}
const paint = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

function blur(src, dst, x, y) {
  fill(P.blur, dst, { tex: src });
  gl.uniform2f(P.blur.u("dir"), x / src.w, y / src.h);
  paint();
}

/* ---------- Roshni ke kan ---------- */
const N = 3000; // likhawat wale
const M = 4500; // aatishbaazi wale
const STRIDE = 7;
const buf = new Float32Array((N + M) * STRIDE);
const T = Array.from({ length: N }, () => ({
  x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, k: Math.random(), a: rand(6.283),
  r: 1, g: 1, b: 1, cr: 1, cg: 1, cb: 1, s: rand(2.2, 4.2),
}));
const F = Array.from({ length: M }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, r: 0, g: 0, b: 0, s: 2, drag: 1, grav: 1 }));
let nextF = 0;
let rockets = [];
const ripples = Array.from({ length: 4 }, () => ({ x: 0, y: 0, t: 99, w: 0 }));
let nextRipple = 0;

function spark(x, y, vx, vy, c, life, s, drag, grav) {
  const f = F[nextF];
  nextF = (nextF + 1) % M;
  f.x = x; f.y = y; f.vx = vx; f.vy = vy;
  f.r = c[0]; f.g = c[1]; f.b = c[2];
  f.life = f.max = life; f.s = s; f.drag = drag; f.grav = grav;
}

function ripple(x, y, w = 1) {
  Object.assign(ripples[nextRipple], { x: x / W, y: 1 - y / H, t: 0, w });
  nextRipple = (nextRipple + 1) % 4;
}

/* Shabd ko bindiyon mein todo */
const sampler = document.createElement("canvas");
function shape(text, middle = 0.53) {
  const ctx = sampler.getContext("2d", { willReadFrequently: true });
  const boxW = Math.min(W * 0.86, 900), boxH = skyH * 0.74;
  sampler.width = Math.ceil(boxW);
  sampler.height = Math.ceil(boxH);
  const isYear = /^\d{4}$/.test(text);
  // phone par saal do manzil mein, taaki poori screen bhare
  const rows = isYear && W < H * 0.9 ? [text.slice(0, 2), text.slice(2)] : text.length > 9 && W < H ? text.split(" ") : [text];
  const font = (s) => `400 ${s}px Yeseva, Georgia, serif`;
  ctx.font = font(100);
  const widest = Math.max(...rows.map((r) => ctx.measureText(r).width));
  const lead = 0.86;
  const size = Math.min((boxW * 0.96 / widest) * 100, boxH / (rows.length * lead + 0.12), isYear ? 1e4 : 150);
  ctx.font = font(size);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  rows.forEach((r, i) => ctx.fillText(r, boxW / 2, boxH / 2 + (i - (rows.length - 1) / 2) * size * lead));
  const data = ctx.getImageData(0, 0, sampler.width, sampler.height).data;
  const inside = [], edge = [];
  const on = (x, y) => data[(y * sampler.width + x) * 4 + 3] > 120;
  for (let y = 1; y < sampler.height - 1; y++) {
    for (let x = 1; x < sampler.width - 1; x++) {
      if (!on(x, y)) continue;
      (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1) ? inside : edge).push(x, y);
    }
  }
  const ox = (W - boxW) / 2, oy = skyH * middle - boxH / 2;
  T.forEach((p, i) => {
    // kinaare par zyada kan, taaki akshar saaf dikhe
    const list = i % 5 < 3 && edge.length ? edge : inside.length ? inside : edge;
    if (!list.length) { p.tx = W / 2; p.ty = skyH / 2; return; }
    const j = (Math.random() * (list.length / 2) | 0) * 2;
    p.tx = ox + list[j] + rand(-0.5, 0.5);
    p.ty = oy + list[j + 1] + rand(-0.5, 0.5);
  });
}

function tint(set, instant) {
  for (const p of T) {
    const c = set[Math.random() * set.length | 0];
    p.cr = c[0]; p.cg = c[1]; p.cb = c[2];
    if (instant) { p.r = p.cr; p.g = p.cg; p.b = p.cb; }
  }
}

/* ---------- Aatishbaazi ---------- */
function boom(x, y, type, power = 1) {
  const pal = type === "heart" ? PALETTES[1] : PALETTES[Math.random() * PALETTES.length | 0];
  const R = clamp(Math.min(W, H) * 0.62, 200, 460) * power;
  const n = type === "ring" ? 130 : type === "heart" ? 190 : 230;
  const tilt = rand(0.35, 0.9), spin = rand(3.14);
  for (let i = 0; i < n; i++) {
    let vx, vy, life = rand(1, 1.9), drag = 1.9, grav = 46, size = rand(2.2, 4);
    const a = (i / n) * 6.283;
    if (type === "ring") {
      const u = Math.cos(a), v = Math.sin(a) * tilt;
      vx = (u * Math.cos(spin) - v * Math.sin(spin)) * R;
      vy = (u * Math.sin(spin) + v * Math.cos(spin)) * R;
    } else if (type === "heart") {
      const q = rand(0.94, 1.02) * R / 17;
      vx = 16 * Math.sin(a) ** 3 * q;
      vy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * q;
      life = rand(1.7, 2.3); grav = 22;
    } else {
      const z = rand(-1, 1), q = Math.sqrt(1 - z * z), sp = R * rand(0.82, 1.08), b = rand(6.283);
      vx = Math.cos(b) * q * sp;
      vy = Math.sin(b) * q * sp;
      if (type === "willow") { life = rand(2, 3.1); grav = 74; drag = 1.6; size = rand(1.8, 3); }
    }
    spark(x, y, vx, vy, type === "willow" ? PALETTES[0][i % 2] : pal[i % 3 === 0 ? 1 : 0], life, size, drag, grav);
  }
  flash = Math.max(flash, calm ? 0.02 : 0.09 * power);
}

const TYPES = ["peony", "peony", "ring", "willow"];
function launch(x, y, type) {
  const top = clamp(y, H * 0.07, skyH * 0.86);
  rockets.push({ x, y, px: x + rand(-24, 24), top, t: 0, dur: 0.62, type: type || TYPES[Math.random() * 4 | 0] });
  ripple(x, skyH + rand(8, 26), 0.6);
}

/* ---------- Awaaz: sab yahin banti hai, koi file nahi ---------- */
const audio = { ctx: null, out: null, on: true, hum: null };
const NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880];

function wakeAudio() {
  try {
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (audio.ctx = new AC());
      audio.out = c.createGain();
      audio.out.gain.value = audio.on ? 0.8 : 0;
      const comp = c.createDynamicsCompressor();
      audio.out.connect(comp).connect(c.destination);
      const len = c.sampleRate * 2.6 | 0;
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = rand(-1, 1) * (1 - i / len) ** 3;
      }
      audio.verb = c.createConvolver();
      audio.verb.buffer = ir;
      const wet = c.createGain();
      wet.gain.value = 0.5;
      audio.verb.connect(wet).connect(audio.out);
      audio.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const nd = audio.noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = rand(-1, 1);
    }
    if (audio.ctx.state !== "running") audio.ctx.resume().catch(() => {});
  } catch (e) { audio.ctx = null; }
}

function bell(freq, vol = 0.09, delay = 0) {
  const c = audio.ctx;
  if (!c || c.state !== "running") return;
  const t = c.currentTime + delay;
  [[1, 1, 2.4], [2.01, 0.35, 1.3], [3.02, 0.12, 0.7]].forEach(([m, v, len]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = freq * m;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * v, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(audio.out);
    g.connect(audio.verb);
    o.start(t);
    o.stop(t + len);
  });
}

function thump(vol) {
  const c = audio.ctx;
  if (!c || c.state !== "running") return;
  const t = c.currentTime;
  const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  n.buffer = audio.noise;
  f.type = "lowpass";
  f.frequency.setValueAtTime(1500, t);
  f.frequency.exponentialRampToValueAtTime(90, t + 0.9);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  n.connect(f).connect(g);
  g.connect(audio.out);
  g.connect(audio.verb);
  n.start(t);
  n.stop(t + 1.3);
  const o = c.createOscillator(), og = c.createGain();
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(34, t + 0.5);
  og.gain.setValueAtTime(vol, t);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
  o.connect(og).connect(audio.out);
  o.start(t);
  o.stop(t + 0.9);
}

function humStart() {
  const c = audio.ctx;
  if (!c || audio.hum) return;
  const g = c.createGain();
  g.gain.value = 0;
  g.connect(audio.out);
  g.connect(audio.verb);
  const osc = [130.8, 196, 261.6, 329.6].map((f, i) => {
    const o = c.createOscillator();
    o.type = "triangle";
    o.frequency.value = f;
    o.detune.value = i * 4 - 6;
    o.connect(g);
    o.start();
    return o;
  });
  audio.hum = { g, osc };
}
function humSet(v) {
  if (!audio.hum) return;
  const t = audio.ctx.currentTime;
  audio.hum.g.gain.setTargetAtTime(v * 0.07, t, 0.08);
  audio.hum.osc.forEach((o) => o.detune.setTargetAtTime(v * 700, t, 0.1));
}
function humStop() {
  if (!audio.hum) return;
  const { g, osc } = audio.hum, t = audio.ctx.currentTime;
  audio.hum = null;
  g.gain.setTargetAtTime(0, t, 0.09);
  osc.forEach((o) => o.stop(t + 0.7));
}
const buzz = (p) => { try { if (audio.on && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* koi baat nahi */ } };

/* ---------- Kahani ---------- */
const lineEl = $("line");
let lineTimer = 0;
function say(text) {
  clearTimeout(lineTimer);
  if (lineEl.textContent === text && lineEl.classList.contains("show")) return;
  const wait = lineEl.classList.contains("show") ? 420 : 30;
  lineEl.classList.remove("show");
  lineTimer = setTimeout(() => {
    lineEl.textContent = text;
    requestAnimationFrame(() => lineEl.classList.add("show"));
  }, wait);
}
function hush() {
  clearTimeout(lineTimer);
  lineEl.classList.remove("show");
}
const setMode = (m) => { mode = m; modeAt = clock; };

function begin() {
  jobs = [];
  rockets = [];
  charge = 0;
  setMode("idle");
  $("actions").hidden = true;
  $("sign").hidden = true;
  resetActions();
  word = "2026";
  shape(word);
  tint(ICE);
  say(TEXT.start);
}

function letGo() {
  humStop();
  hush();
  setMode("comet");
  comet.fromX = comet.x = finger.x;
  comet.fromY = comet.y = finger.y;
  buzz(20);
}

function explode() {
  setMode("burst");
  charge = 0;
  tint(WARM);
  word = firstName;
  shape(word);
  const R = Math.max(W, H) * 1.05;
  for (const p of T) {
    const z = rand(-1, 1), q = Math.sqrt(1 - z * z), b = rand(6.283), s = R * rand(0.35, 1.1);
    p.x = comet.x; p.y = comet.y;
    p.r = p.cr; p.g = p.cg; p.b = p.cb;
    p.vx = Math.cos(b) * q * s;
    p.vy = Math.sin(b) * q * s;
  }
  boom(comet.x, comet.y, "ring", 1.5);
  boom(comet.x, comet.y, "willow", 1.3);
  flash = calm ? 0.12 : 1.1;
  shake = calm ? 0 : 1;
  ripple(comet.x, skyH + H * 0.07, 1.8);
  thump(0.9);
  [0, 2, 4, 5, 7, 9].forEach((n, i) => bell(NOTES[n], 0.07, 0.25 + i * 0.13));
  buzz([90, 40, 160]);
  for (let i = 0; i < 6; i++) after(0.5 + i * 0.32, () => launch(rand(W * 0.12, W * 0.88), rand(H * 0.1, skyH * 0.6)));

  if (special) after(1.9, party);
  after(2.4, () => say(fillIn(TEXT.wish)));
  after(5, () => {
    word = "2027";
    shape(word);
    for (const p of T) { p.vx += rand(-260, 260); p.vy += rand(-260, 260); }
    bell(NOTES[5]); bell(NOTES[7], 0.07, 0.12);
  });
  const t = 7.4;
  after(3, () => setMode("free"));
  const lines = TEXT.lines;
  lines.forEach((l, i) => after(t + i * LINE_SECONDS, () => {
    say(l);
    bell(NOTES[(i * 2 + 1) % 6], 0.06);
    if (i === lines.length - 1) finale();
  }));
}

function finale() {
  launch(W / 2, skyH * 0.36, "heart");
  after(1.4, () => {
    $("sign").hidden = false;
    $("actions").hidden = false;
  });
}

/* Special naam: dono side se crackers, neeche se emoji */
function party() {
  const side = (left) => {
    const x = left ? -4 : W + 4, y = skyH * rand(0.62, 0.92), dir = left ? 1 : -1;
    const pal = PALETTES[Math.random() * PALETTES.length | 0];
    for (let i = 0; i < 120; i++) {
      const a = rand(0.35, 1.35), v = rand(180, 1) + rand(120, Math.min(760, W * 1.5));
      spark(x, y, Math.cos(a) * v * dir, -Math.sin(a) * v * 1.15, pal[i % 2], rand(1, 2.1), rand(2.4, 4.4), 1.5, 150);
    }
    flash = Math.max(flash, calm ? 0.02 : 0.12);
    thump(0.22);
    buzz(25);
  };
  for (let i = 0; i < 8; i++) after(i * 0.36, () => side(i % 2 === 0));
  const count = calm ? 4 : 18;
  for (let i = 0; i < count; i++) after(i * 0.17, () => floatEmoji());
}

function floatEmoji() {
  const e = document.createElement("span");
  e.className = "fly";
  e.textContent = SPECIAL_EMOJI;
  e.style.left = rand(4, 88) + "%";
  e.style.fontSize = rand(1.4, 2.7) + "rem";
  $("stage").append(e);
  const sway = rand(18, 46) * (Math.random() < 0.5 ? -1 : 1), up = H + 90;
  const at = (q, x, r, o) => ({ offset: q, opacity: o, transform: `translate(${x}px, ${-up * q}px) rotate(${r}deg)` });
  e.animate([at(0, 0, 0, 1), at(0.25, sway, 14, 1), at(0.5, -sway, -14, 1), at(0.75, sway, 12, 1), at(1, 0, 0, 0)],
    { duration: rand(3200, 5200), easing: "linear" }).onfinish = () => e.remove();
}

/* ---------- Google Sheet mein save ---------- */
const visit = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let sending = Promise.resolve();
function save(data) {
  if (!SHEET_URL) { console.warn("SHEET_URL khaali hai, entry save nahi hui"); return; }
  const body = JSON.stringify({ id: visit, ...data });
  sending = sending.then(async () => { // ek ke baad ek, taaki row ka kram na bigde
    for (let i = 0; i < 4; i++) {
      try {
        const res = await fetch(SHEET_URL, { method: "POST", body, keepalive: true });
        if (res.ok) return;
      } catch (e) { /* network gaya, dobara koshish */ }
      await new Promise((ok) => setTimeout(ok, 1200 * 2 ** i));
    }
    console.warn("Entry save nahi ho paayi");
  });
}

/* ---------- Shuruaat: aap kaun? ---------- */
const GATE_Y = 0.36; // naam thoda upar, taaki keyboard khulne par bhi dikhe
function gateShape() {
  word = clean($("who").value, 20) || "?";
  if (gl) shape(word, GATE_Y);
}
$("who").addEventListener("input", (e) => {
  if (mode !== "gate") return;
  gateShape();
  if (!e.isComposing) bell(NOTES[Math.min(9, $("who").value.length)], 0.05);
});
$("who").addEventListener("pointerdown", wakeAudio);
$("gate").addEventListener("submit", (e) => {
  e.preventDefault();
  if (mode !== "gate") return;
  fullName = clean($("who").value, 20);
  if (!plainName(fullName)) {
    $("who").value = "";
    $("who").placeholder = "Pehle naam to batao";
    gateShape();
    $("who").focus();
    return;
  }
  wakeAudio();
  firstName = fullName.split(" ")[0];
  firstName = firstName[0].toUpperCase() + firstName.slice(1).toLowerCase();
  special = isSpecial(fullName);
  save({ name: fullName });
  $("who").blur();
  $("gate").hidden = true;
  if (!gl) { if (special) for (let i = 0; i < 18; i++) setTimeout(floatEmoji, i * 170); plain(); return; }
  setMode("hello");
  word = firstName;
  shape(word);
  tint(WARM);
  say(fillIn(TEXT.hi) + (special ? " " + SPECIAL_EMOJI : ""));
  bell(NOTES[4]); bell(NOTES[7], 0.08, 0.14);
  if (special) party();
  after(special ? 5 : 2.2, begin);
});

/* ---------- Sawaal ---------- */
const named = fillIn;
const quiz = QUESTIONS;
let answers = [], at = 0;

function resetActions() {
  answers = [];
  $("ask").textContent = named(`{owner} ke ${quiz.length} sawaal`);
  $("ask").hidden = false;
}

function cheer() { // har jawab par, sheet ke upar wale aasmaan mein
  launch(rand(W * 0.2, W * 0.8), rand(H * 0.1, H * 0.26));
  bell(NOTES[3 + at * 2], 0.08);
}

function showQuestion() {
  const item = quiz[at];
  $("q-count").textContent = `Sawaal ${at + 1} / ${quiz.length}`;
  $("q-text").textContent = named(item.q);
  $("q-options").hidden = !item.options;
  $("q-rate").hidden = !item.slider;
  $("q-write").hidden = !item.write;
  if (item.options) showOptions(item);
  if (item.slider) { $("q-range").value = 5; showRating(); }
  if (item.write) { $("q-input").value = ""; $("q-input").placeholder = named(item.write); }
  $("q-text").focus({ preventScroll: true });
}

function answer(value) {
  if (answers[at]) return;
  answers[at] = value;
  cheer();
  const now = at;
  setTimeout(() => {
    if (!$("quiz").open || at !== now) return;
    at++;
    if (at < quiz.length) showQuestion(); else finishQuiz();
  }, 650);
}

function showOptions(item) {
  $("q-options").replaceChildren(...item.options.map((label, i, all) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = named(label);
    b.addEventListener("click", () => {
      if (item.joke && i === all.length - 1) {
        b.textContent = named(item.joke);
        b.classList.remove("nope");
        void b.offsetWidth;
        b.classList.add("nope");
        buzz([30, 30, 30]);
        return;
      }
      if (answers[at]) return;
      b.classList.add("picked");
      answer(b.textContent);
    });
    return b;
  }));
}

function showRating() {
  const n = +$("q-range").value;
  $("q-number").textContent = n;
  $("q-mood").textContent = named(quiz[at].slider[n - 1]);
  $("q-range").style.setProperty("--fill", (n - 1) / 9);
}
$("q-range").addEventListener("input", () => {
  showRating();
  bell(NOTES[$("q-range").value - 1], 0.06);
  buzz(8);
});
$("q-lock").addEventListener("click", () => {
  if (answers[at]) return;
  const n = +$("q-range").value;
  answer(n + "/10");
  for (let i = 1; i < n / 2; i++) after(i * 0.18, () => launch(rand(W * 0.1, W * 0.9), rand(H * 0.08, H * 0.26)));
});
$("q-write").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = clean($("q-input").value, 60);
  if (!text) { $("q-input").focus(); return; }
  $("q-input").blur();
  answer(text);
});

function finishQuiz() {
  $("quiz").close();
  // Sheet mein jawab ke do khaane hain: rating aur aakhri jawab ek saath jaate hain
  save({ name: fullName, answers: [answers[0], `Rating ${answers[1]} | ${answers[2]}`] });
  for (let i = 0; i < 6; i++) after(0.1 + i * 0.3, () => launch(rand(W * 0.1, W * 0.9), rand(H * 0.08, H * 0.4)));
  after(1.9, () => launch(W / 2, skyH * 0.36, "heart"));
  [2, 4, 5, 7, 9].forEach((n, i) => bell(NOTES[n], 0.07, 0.15 + i * 0.12));
  buzz([60, 40, 120]);
  say(fillIn(TEXT.thanks));
  $("ask").hidden = true;
}

$("ask").addEventListener("click", () => {
  answers = [];
  at = 0;
  $("quiz").showModal();
  showQuestion();
});
$("q-close").addEventListener("click", () => $("quiz").close());
// keyboard khule to naam wala box uske upar rahe
if (window.visualViewport) {
  const lift = () => {
    const v = window.visualViewport, gap = Math.max(0, innerHeight - v.height - v.offsetTop);
    const box = $("gate"), room = $("stage").offsetHeight - box.offsetTop - box.offsetHeight;
    $("quiz").style.marginBottom = gap > 60 ? gap + "px" : "";
    box.style.transform = gap > 60 ? `translateY(${-Math.max(0, gap - room + 12)}px)` : "";
  };
  visualViewport.addEventListener("resize", lift);
  visualViewport.addEventListener("scroll", lift);
}

/* ---------- Ungli ---------- */
function press(x, y) {
  wakeAudio();
  finger.x = finger.lastX = x;
  finger.y = finger.lastY = y;
  finger.down = true;
  if (mode === "idle") {
    setMode("charge");
    say(TEXT.holding);
    humStart();
    buzz(12);
  } else if (mode === "free") {
    const wet = y > skyH;
    if (wet) ripple(x, y, 1.4);
    launch(x, wet ? skyH - (y - skyH) * 1.75 : y);
    bell(NOTES[clamp(Math.floor((1 - y / H) * 10), 0, 9)], 0.07);
  }
}
function release() {
  if (!finger.down) return;
  finger.down = false;
  wakeAudio();
  if (mode === "ready") letGo();
  else if (mode === "charge") {
    humStop();
    setMode("idle");
    say(TEXT.early);
  }
}

canvas.addEventListener("pointerdown", (e) => {
  if (finger.down) return;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* chalega */ }
  const r = canvas.getBoundingClientRect();
  press(e.clientX - r.left, e.clientY - r.top);
});
canvas.addEventListener("pointermove", (e) => {
  if (!finger.down) return;
  const r = canvas.getBoundingClientRect();
  finger.x = e.clientX - r.left;
  finger.y = e.clientY - r.top;
  if (mode === "free") {
    const d = Math.hypot(finger.x - finger.lastX, finger.y - finger.lastY);
    if (d > 3) {
      const n = Math.min(14, d / 2 | 0);
      const pal = PALETTES[(clock * 0.7 | 0) % PALETTES.length];
      for (let i = 0; i < n; i++) {
        const q = i / n;
        spark(finger.lastX + (finger.x - finger.lastX) * q, finger.lastY + (finger.y - finger.lastY) * q,
          rand(-22, 22), rand(-22, 22), pal[i % 2], rand(0.7, 1.7), rand(2, 3.8), 1.2, 26);
      }
      if (finger.y > skyH && d > 14) ripple(finger.x, finger.y, 0.6);
      finger.lastX = finger.x;
      finger.lastY = finger.y;
    }
  }
});
for (const ev of ["pointerup", "pointercancel"]) canvas.addEventListener(ev, release);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
canvas.addEventListener("touchend", wakeAudio);
canvas.addEventListener("keydown", (e) => {
  if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(W / 2, skyH * 0.8); }
});
canvas.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") release(); });
addEventListener("blur", release);

/* ---------- Har frame ---------- */
function step(dt) {
  clock += dt;
  const due = jobs.filter((j) => j.at <= clock);
  if (due.length) {
    jobs = jobs.filter((j) => j.at > clock);
    due.forEach((j) => j.fn());
  }
  const age = clock - modeAt;

  if (mode === "charge") {
    charge = Math.min(1, charge + dt / 2.6);
    humSet(charge);
    if (Math.random() < dt * (3 + charge * 9)) buzz(6 + charge * 12 | 0);
    if (charge >= 1) { setMode("ready"); say(TEXT.ready); bell(NOTES[7], 0.08); buzz(40); }
  } else if (mode === "idle") {
    charge = Math.max(0, charge - dt * 1.6);
  } else if (mode === "comet") {
    const q = Math.min(1, age / 0.95), e = 1 - (1 - q) ** 3;
    comet.x = comet.fromX + (W / 2 - comet.fromX) * e + Math.sin(q * 9) * 9 * (1 - q);
    comet.y = comet.fromY + (skyH * 0.45 - comet.fromY) * e;
    charge = 1 - q * 0.4;
    for (let i = 0; i < 5; i++) spark(comet.x, comet.y, rand(-35, 35), rand(10, 90), WARM[i], rand(0.5, 1.2), rand(2, 3.5), 1.5, 50);
    if (q >= 1) setMode("hush");
  } else if (mode === "hush") {
    charge = Math.max(0.05, 0.6 - age * 2.2); // dhamake se pehle ek pal ki khamoshi
    if (age > 0.28) explode();
  } else if (mode === "free" && !$("quiz").open && Math.random() < dt * 0.3) {
    launch(rand(W * 0.1, W * 0.9), rand(H * 0.08, skyH * 0.5));
  }

  const past = mode === "burst" || mode === "free";
  dawn += ((past ? 1 : 0) - dawn) * (1 - Math.exp(-dt * (past ? 0.55 : 1.5)));
  flash *= Math.exp(-dt * 4.2);
  shake *= Math.exp(-dt * 5);

  // likhawat
  for (let i = 0; i < N; i++) {
    const p = T[i];
    let gx = p.tx + Math.sin(clock * 0.9 + p.a) * 1.3, gy = p.ty + Math.cos(clock * 0.7 + p.a * 3) * 1.3;
    let k = 30, d = 7.5;
    if ((mode === "charge" || mode === "ready") && p.k < charge * 1.25) {
      const pull = clamp(charge * 1.25 - p.k, 0, 1);
      const r = (1 - pull) * 105 + 7 + 30 * ((p.a * 7) % 1) + Math.sin(clock * 9 + p.a) * 4;
      const a = p.a + clock * (3.5 + p.k * 5);
      gx = finger.x + Math.cos(a) * r;
      gy = finger.y + Math.sin(a) * r * 0.92;
      k = 60 + pull * 90; d = 9;
    } else if (mode === "comet" || mode === "hush") {
      const r = mode === "hush" ? 3 : 14 * p.k;
      gx = comet.x + Math.cos(p.a + clock * 14) * r;
      gy = comet.y + Math.sin(p.a + clock * 14) * r;
      k = 120 + p.k * 260; d = 22;
    } else if (mode === "burst") {
      const s = clamp((age - 0.85 - p.k * 0.9) / 0.8, 0, 1);
      k = 34 * s; d = 1.9 + 5.6 * s;
      if (s === 0) p.vy += 60 * dt;
    }
    p.vx += ((gx - p.x) * k - p.vx * d) * dt;
    p.vy += ((gy - p.y) * k - p.vy * d) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // ungli par aate hi thandi roshni sunehri ho jaati hai
    const held = (mode === "charge" || mode === "ready") && p.k < charge * 1.25;
    const c = Math.min(1, dt * 2.5), w = held ? WARM[i % 5] : null;
    p.r += ((w ? w[0] : p.cr) - p.r) * c;
    p.g += ((w ? w[1] : p.cg) - p.g) * c;
    p.b += ((w ? w[2] : p.cb) - p.b) * c;
  }

  for (const r of rockets) {
    r.t += dt / r.dur;
    const q = Math.min(1, r.t), e = 1 - (1 - q) ** 2;
    const x = r.px + (r.x - r.px) * e, y = skyH + (r.top - skyH) * e;
    spark(x, y, rand(-10, 10), rand(10, 50), PALETTES[0][1], rand(0.25, 0.6), 2.8, 2, 40);
    spark(x, y, rand(-6, 6), rand(0, 30), PALETTES[0][0], rand(0.25, 0.6), 2.4, 2, 40);
    if (q >= 1) { boom(r.x, r.top, r.type); thump(0.16); ripple(r.x, skyH + rand(20, 60), 0.5); }
  }
  rockets = rockets.filter((r) => r.t < 1);

  for (let i = 0; i < M; i++) {
    const f = F[i];
    if (f.life <= 0) continue;
    f.life -= dt;
    const q = Math.exp(-f.drag * dt);
    f.vx *= q;
    f.vy = f.vy * q + f.grav * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y > skyH - 2) f.life = 0; // paani chhoote hi bujh jaaye
  }
  for (const r of ripples) r.t += dt;
}

function pack(dt) {
  let n = 0;
  const put = (x, y, s, r, g, b, a) => {
    buf[n++] = x; buf[n++] = y; buf[n++] = s; buf[n++] = r; buf[n++] = g; buf[n++] = b; buf[n++] = a;
  };
  const unit = Math.min(2, dt * 60);
  const gathered = mode === "comet" || mode === "hush" ? 0.12 : mode === "ready" || mode === "charge" ? 1 - charge * 0.68 : 1;
  for (const p of T) {
    const speed = Math.min(1, Math.hypot(p.vx, p.vy) / 260);
    const tw = 0.62 + 0.38 * Math.sin(clock * (1.4 + p.k * 2.6) + p.a * 5);
    put(p.x, p.y, p.s, p.r, p.g, p.b, (0.15 * tw + speed * (mode === "burst" ? 0.2 : 0.34)) * unit * gathered);
  }
  for (const f of F) {
    if (f.life <= 0) continue;
    const q = f.life / f.max;
    const tw = q < 0.45 ? 0.35 + Math.random() * 0.9 : 1;
    put(f.x, f.y, f.s, f.r, f.g, f.b, Math.min(1, q * 1.5) * 0.5 * tw * unit);
  }
  return n / STRIDE;
}

function render(dt) {
  const count = pack(dt);
  gl.disable(gl.BLEND);
  fill(P.fade, trailB, { tex: trailA });
  gl.uniform1f(P.fade.u("keep"), Math.pow(0.87, dt * 60));
  paint();

  gl.useProgram(P.dot.p);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.bindBuffer(gl.ARRAY_BUFFER, dots);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, count * STRIDE));
  const a = gl.getAttribLocation(P.dot.p, "a"), c = gl.getAttribLocation(P.dot.p, "c");
  gl.enableVertexAttribArray(a);
  gl.enableVertexAttribArray(c);
  gl.vertexAttribPointer(a, 3, gl.FLOAT, false, STRIDE * 4, 0);
  gl.vertexAttribPointer(c, 4, gl.FLOAT, false, STRIDE * 4, 12);
  gl.uniform3f(P.dot.u("view"), W, H, scale);
  gl.drawArrays(gl.POINTS, 0, count);
  gl.disable(gl.BLEND);
  [trailA, trailB] = [trailB, trailA];

  blur(trailA, glowA, 2, 0);
  blur(glowA, glowB, 0, 1);
  blur(glowB, glowA, 1.6, 0);
  blur(glowA, glowB, 0, 1.6);
  blur(glowB, wideA, 2, 0);
  blur(wideA, wideB, 0, 1.5);
  blur(wideB, wideA, 2, 0);
  blur(wideA, wideB, 0, 2);

  fill(P.scene, null, { light: trailA, glow: glowB, glow2: wideB });
  const u = P.scene.u;
  gl.uniform2f(u("size"), W, H);
  gl.uniform1f(u("time"), clock % 600);
  gl.uniform1f(u("dawn"), dawn);
  gl.uniform1f(u("flash"), flash);
  gl.uniform1f(u("hor"), 1 - HORIZON);
  gl.uniform4fv(u("ripples[0]"), ripples.flatMap((r) => [r.x, r.y, r.t, r.t > 5 ? 0 : r.w]));
  const flying = mode === "comet" || mode === "hush" || mode === "burst" || mode === "free";
  const ox = flying ? comet.x : finger.x, oy = flying ? comet.y : finger.y;
  gl.uniform3f(u("orb"), ox / W, 1 - oy / H, charge * charge * (0.9 + 0.1 * Math.sin(clock * 30)));
  paint();

  const amt = shake * 13 + (mode === "ready" && !calm ? 1.4 : 0);
  canvas.style.transform = amt > 0.2 ? `translate(${rand(-amt, amt)}px, ${rand(-amt, amt)}px) scale(1.03)` : "";
}

/* Phone dheema ho to quality apne aap thodi kam */
let last = 0, slow = 0;
function frame(now) {
  const real = (now - last) / 1000;
  last = now;
  const dt = clamp(real, 0.001, 1 / 30);
  if (real > 0.027 && real < 0.5) slow++; else slow = Math.max(0, slow - 1);
  if (slow > 45 && scale > 0.9) {
    scale = Math.max(0.9, scale * 0.78);
    slow = 0;
    buildTargets();
  }
  step(dt);
  render(dt);
  requestAnimationFrame(frame);
}

function resize() {
  const r = $("stage").getBoundingClientRect();
  if (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1) return;
  W = r.width;
  H = r.height;
  skyH = H * HORIZON;
  if (!gl) return;
  scale = Math.min(window.devicePixelRatio || 1, 1.75);
  buildTargets();
  if (mode === "gate") gateShape(); else shape(word);
}

/* ---------- Buttons ---------- */
$("sound").addEventListener("click", () => {
  audio.on = !audio.on;
  $("sound").setAttribute("aria-pressed", String(audio.on));
  wakeAudio();
  if (audio.out) audio.out.gain.value = audio.on ? 0.8 : 0;
});
$("again").addEventListener("click", () => {
  if (gl) begin(); else { $("actions").hidden = true; plain(); }
});
/* ---------- Shuru ---------- */
function plain() {
  say(fillIn(TEXT.wish));
  const lines = TEXT.lines;
  lines.forEach((l, i) => setTimeout(() => say(l), 3500 + i * LINE_SECONDS * 1000));
  setTimeout(() => {
    $("sign").hidden = false;
    resetActions();
    $("actions").hidden = false;
  }, 3500 + lines.length * LINE_SECONDS * 1000);
}

async function start() {
  try {
    await Promise.race([document.fonts.load("100px Yeseva", "2026"), new Promise((r) => setTimeout(r, 2500))]);
  } catch (e) { /* Georgia chal jaayega */ }
  $("sign").textContent = OWNER;
  $("notice").textContent = fillIn("Naam aur jawab {owner} ko dikhenge");
  $("notice").hidden = !SHEET_URL;
  $("gate").hidden = false;
  if (!initGL()) { // WebGL nahi hai to saada version
    gl = null;
    document.documentElement.classList.add("flat");
    $("fallback").hidden = false;
    return;
  }
  resize();
  tint(ICE, true);
  gateShape();
  // roshniyan paani se uth kar aasmaan mein jaati hain
  for (const p of T) { p.x = rand(W); p.y = skyH + rand(-10, 20); p.vy = rand(-260, 0); }
  finger.x = W / 2;
  finger.y = skyH * 0.8;
  addEventListener("resize", resize);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); location.reload(); });
  last = performance.now();
  requestAnimationFrame(frame);
}
start();
