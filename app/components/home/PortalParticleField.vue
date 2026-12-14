<template>
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-0 h-full w-full select-none"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
/**
 * 首页光粒行星（WebGL，零依赖）：
 * - 约 4 万颗 GPU 粒子：噪声起伏的行星表面、内部星云、开普勒速度运行的分层星环、景深星尘；
 * - 行星缘光 + 左上方主光源高光，星环被行星正确遮挡；
 * - 光标控制视差并在屏幕空间形成磁场推开粒子；点击空白处激发沿球面与星环传播的冲击波；
 * - 暗色主题采用加色混合发光，亮色主题采用常规混合的深饱和色点；
 * - 尊重 prefers-reduced-motion、页面隐藏与外部暂停；WebGL 不可用时静默降级。
 */

const props = withDefaults(
  defineProps<{
    paused?: boolean
    anchor?: HTMLElement | null
  }>(),
  {
    paused: false,
    anchor: null,
  },
)

const canvasRef = ref<HTMLCanvasElement | null>(null)
const { resolvedTheme } = useTheme()

type Rgb = [number, number, number]

interface ThemeColors {
  ramp: [Rgb, Rgb, Rgb, Rgb]
  highlight: Rgb
  dust: Rgb
  haloA: Rgb
  haloB: Rgb
  haloStrength: number
  opacity: number
}

const hex = (value: string): Rgb => {
  const n = Number.parseInt(value.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

// 色带：翠玉 → 紫晶 → 阳极氧化铜 → 香槟金
const DARK_COLORS: ThemeColors = {
  ramp: [hex('#2fc99a'), hex('#9b7cf6'), hex('#ee8959'), hex('#f5dcae')],
  highlight: hex('#fff3e4'),
  dust: hex('#e8e2d6'),
  haloA: hex('#ee8959'),
  haloB: hex('#8b6cf0'),
  haloStrength: 0.2,
  opacity: 0.85,
}

const LIGHT_COLORS: ThemeColors = {
  ramp: [hex('#0a7a60'), hex('#5b3bd0'), hex('#c4501f'), hex('#b07a22')],
  highlight: hex('#ff7a3d'),
  dust: hex('#4a4452'),
  haloA: hex('#f0a37a'),
  haloB: hex('#b7a2f5'),
  haloStrength: 0.34,
  opacity: 1.15,
}

const NOISE_GLSL = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`

const POINT_VERTEX = `
precision highp float;
attribute vec4 aData;
attribute vec3 aRand;

uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uScale;
uniform mat3 uView;
uniform float uSpin;
uniform float uTime;
uniform float uIntro;
uniform float uPixelRatio;
uniform vec3 uMouse;
uniform vec4 uShock;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uHighlight;
uniform vec3 uDust;
uniform float uOpacity;

varying vec3 vColor;
varying float vAlpha;

${NOISE_GLSL}

vec3 rotY(vec3 p, float a){
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

vec3 ramp(float t){
  t = clamp(t, 0.0, 1.0) * 3.0;
  if (t < 1.0) return mix(uC0, uC1, t);
  if (t < 2.0) return mix(uC1, uC2, t - 1.0);
  return mix(uC2, uC3, t - 2.0);
}

float hash(float n){ return fract(sin(n) * 43758.5453123); }

void main(){
  float kind = aData.w;
  float seed = aRand.x;
  float t = uTime;
  float size = aRand.z;
  float alpha = 1.0;
  float glow = 0.0;
  vec3 col;
  vec3 p;

  float life = 2.8;
  float prog = clamp(uShock.w / life, 0.0, 1.0);
  float shockOn = step(uShock.w, life) * (1.0 - prog) * (1.0 - prog);

  if (kind < 0.5) {
    // 行星表面
    vec3 dir = aData.xyz;
    float n = snoise(dir * 1.25 + vec3(0.0, t * 0.11, t * 0.05));
    float n2 = snoise(dir * 3.4 - vec3(t * 0.07));
    vec3 sp = rotY(dir, uSpin);
    float ang = acos(clamp(dot(sp, uShock.xyz), -1.0, 1.0));
    float diff = ang - prog * 3.6;
    float wave = exp(-diff * diff / 0.045) * shockOn;
    glow = wave;
    p = sp * (1.0 + n * 0.075 + n2 * 0.028 + wave * 0.2);
    col = ramp(dir.y * 0.5 + 0.5 + n * 0.16);
    col = mix(col, uC3, smoothstep(0.45, 0.95, n2) * 0.55);
    alpha = 0.62;
  } else if (kind < 1.5) {
    // 内部星云
    vec3 q = rotY(aData.xyz, uSpin * 0.7 + t * 0.05 * (0.4 + seed));
    q += 0.04 * vec3(sin(t * 0.5 + seed * 20.0), cos(t * 0.4 + seed * 13.0), sin(t * 0.45 + seed * 7.0));
    p = q;
    col = ramp(aRand.y);
    alpha = 0.22;
  } else if (kind < 2.5) {
    // 星环（开普勒速度：内圈更快）
    float rr = aData.x;
    float a = aData.y + t * 0.15 * pow(1.4 / rr, 1.5);
    float front = 1.3 + prog * 1.25;
    float wave = exp(-pow(rr - front, 2.0) / 0.01) * shockOn;
    glow = wave;
    p = vec3(cos(a) * rr, aData.z + wave * 0.09, sin(a) * rr);
    col = ramp(aRand.y);
    alpha = 0.5;
  } else {
    // 星尘
    vec3 d = aData.xyz;
    d.y += sin(t * 0.12 + seed * 30.0) * 0.12;
    d.x += cos(t * 0.09 + seed * 20.0) * 0.12;
    p = d;
    col = hash(seed * 91.7) > 0.86 ? uC2 : uDust;
    alpha = 0.32 * (0.55 + 0.45 * sin(t * 1.1 + seed * 40.0));
  }

  // 入场：粒子由远处汇聚成形
  float k = clamp(uIntro * 1.6 - seed * 0.6, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  if (kind < 2.5) {
    vec3 scatter = normalize(vec3(hash(seed * 12.9) - 0.5, hash(seed * 78.2) - 0.5, hash(seed * 37.7) - 0.5) + 0.0001) * (3.5 + seed * 3.0);
    p = mix(scatter, p, k);
  }
  alpha *= k;

  vec3 v = uView * p;
  float focal = 4.2;
  float persp = focal / max(0.4, focal - v.z);
  vec2 screen = uCenter + vec2(v.x, -v.y) * persp * uScale;

  // 光标磁场
  vec2 dm = screen - uMouse.xy;
  float dist = length(dm);
  float radius = uScale * 0.85;
  float infl = uMouse.z * (1.0 - smoothstep(0.0, radius, dist));
  if (kind < 2.5 && dist > 0.001) {
    screen += dm / dist * infl * infl * uScale * 0.2;
  }

  if (kind < 0.5) {
    vec3 nv = normalize(v);
    float frontFace = smoothstep(-0.08, 0.08, nv.z);
    float rim = 1.0 - abs(nv.z);
    float light = max(dot(nv, normalize(vec3(-0.55, 0.62, 0.56))), 0.0);
    float spec = pow(light, 7.0);
    alpha *= mix(0.18, 1.0, frontFace) * (0.3 + 0.7 * pow(rim, 1.6)) + 0.1 * frontFace;
    alpha += spec * 0.45 * frontFace;
    col = mix(col, uHighlight, spec * 0.55 * frontFace);
    size *= 0.85 + 0.35 * frontFace;
  } else if (kind < 1.5) {
    alpha *= 0.6 + 0.4 * clamp(v.z + 0.5, 0.0, 1.0);
  } else if (kind < 2.5) {
    // 行星遮挡后方星环
    float behind = step(v.z, 0.0);
    float disk = length(v.xy);
    alpha *= 1.0 - behind * (1.0 - smoothstep(0.96, 1.1, disk));
    alpha *= 0.5 + 0.5 * clamp(v.z * 0.3 + 0.65, 0.0, 1.0);
  } else {
    float near = max(0.0, v.z - 0.3);
    size *= 1.0 + near * 1.6;
    alpha *= 1.0 / (1.0 + near * 1.4);
  }

  alpha += glow * 0.7;
  col = mix(col, uHighlight, glow * 0.6 + infl * 0.25);
  alpha *= 1.0 + infl * 0.6;

  vec2 clip = vec2(screen.x / uResolution.x * 2.0 - 1.0, 1.0 - screen.y / uResolution.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = max(1.0, size * persp * uPixelRatio * (1.0 + glow * 0.9 + infl * 0.5));
  vColor = col;
  vAlpha = clamp(alpha * uOpacity, 0.0, 1.0);
}
`

const POINT_FRAGMENT = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
uniform float uDark;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  float a = uDark > 0.5 ? exp(-d * 3.4) : 1.0 - smoothstep(0.45, 1.0, d);
  gl_FragColor = vec4(vColor, vAlpha * a);
}
`

const HALO_VERTEX = `
attribute vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`

const HALO_FRAGMENT = `
precision mediump float;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uScale;
uniform float uPixelRatio;
uniform vec3 uHaloA;
uniform vec3 uHaloB;
uniform float uStrength;
uniform float uIntro;
void main(){
  vec2 frag = vec2(gl_FragCoord.x, uResolution.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
  vec2 d = (frag - uCenter) / uScale;
  float g1 = exp(-dot(d + vec2(0.35, 0.3), d + vec2(0.35, 0.3)) * 0.28);
  vec2 e = d - vec2(0.85, 0.75);
  float g2 = exp(-dot(e, e) * 0.32) * 0.85;
  float total = g1 + g2;
  vec3 col = (uHaloA * g1 + uHaloB * g2) / max(total, 0.0001);
  float a = clamp(total, 0.0, 1.0) * uStrength * uIntro;
  gl_FragColor = vec4(col * a, a);
}
`

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

const gauss = (x: number, mu: number, sigma: number) =>
  Math.exp(-((x - mu) * (x - mu)) / (2 * sigma * sigma))

const ringDensity = (r: number) => {
  let d =
    0.22 +
    0.85 * gauss(r, 1.6, 0.09) +
    1.0 * gauss(r, 1.98, 0.1) +
    0.55 * gauss(r, 2.2, 0.035)
  d *= 1 - 0.96 * gauss(r, 1.8, 0.022)
  d *= 1 - 0.8 * gauss(r, 2.12, 0.011)
  return d
}

const buildParticles = (scale: number) => {
  const surface = Math.round(14000 * scale)
  const inner = Math.round(3200 * scale)
  const ring = Math.round(22000 * scale)
  const dust = Math.round(900 * scale)
  const total = surface + inner + ring + dust
  const data = new Float32Array(total * 7)
  let o = 0
  const push = (
    x: number,
    y: number,
    z: number,
    kind: number,
    seed: number,
    colorT: number,
    size: number,
  ) => {
    data[o++] = x
    data[o++] = y
    data[o++] = z
    data[o++] = kind
    data[o++] = seed
    data[o++] = colorT
    data[o++] = size
  }

  for (let i = 0; i < inner; i += 1) {
    const u = Math.random() * 2 - 1
    const phi = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const r = 0.15 + 0.72 * Math.cbrt(Math.random())
    push(
      Math.cos(phi) * s * r,
      u * r,
      Math.sin(phi) * s * r,
      1,
      Math.random(),
      Math.random(),
      1 + Math.random() * 1.4,
    )
  }

  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < surface; i += 1) {
    const y = 1 - ((i + 0.5) / surface) * 2
    const rad = Math.sqrt(1 - y * y)
    const theta = golden * i
    let x = Math.cos(theta) * rad + (Math.random() - 0.5) * 0.02
    let yy = y + (Math.random() - 0.5) * 0.02
    let z = Math.sin(theta) * rad + (Math.random() - 0.5) * 0.02
    const len = Math.hypot(x, yy, z)
    x /= len
    yy /= len
    z /= len
    const bright = Math.random() < 0.05
    push(
      x,
      yy,
      z,
      0,
      Math.random(),
      0,
      bright ? 2.6 : 1.1 + Math.random() * 0.9,
    )
  }

  let placed = 0
  while (placed < ring) {
    const r = 1.38 + Math.random() * 0.92
    if (Math.random() * 1.25 > ringDensity(r)) continue
    const roll = Math.random()
    const colorT =
      roll < 0.14 ? 0.3 + Math.random() * 0.12 : 0.62 + Math.random() * 0.38
    push(
      r,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.028,
      2,
      Math.random(),
      colorT,
      0.8 + Math.random() * 1.1,
    )
    placed += 1
  }

  for (let i = 0; i < dust; i += 1) {
    push(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 10,
      -4 + Math.random() * 5.6,
      3,
      Math.random(),
      0,
      1 + Math.random() * 1.6,
    )
  }

  return { data, total }
}

/** 列主序 3x3：R = Rx(tilt) * Ry(yaw) * Rz(roll) */
const buildView = (tilt: number, yaw: number, roll: number) => {
  const cx = Math.cos(tilt)
  const sx = Math.sin(tilt)
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cz = Math.cos(roll)
  const sz = Math.sin(roll)
  // 行主序计算
  const rz = [cz, -sz, 0, sz, cz, 0, 0, 0, 1]
  const ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy]
  const rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx]
  const mul = (a: number[], b: number[]) => {
    const out = new Array<number>(9).fill(0)
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        let sum = 0
        for (let k = 0; k < 3; k += 1) sum += a[r * 3 + k]! * b[k * 3 + c]!
        out[r * 3 + c] = sum
      }
    }
    return out
  }
  const m = mul(rx, mul(ry, rz))
  // 转为列主序
  return new Float32Array([
    m[0]!,
    m[3]!,
    m[6]!,
    m[1]!,
    m[4]!,
    m[7]!,
    m[2]!,
    m[5]!,
    m[8]!,
  ])
}

const BASE_TILT = 0.36
const BASE_ROLL = -0.36

let pulseRequest: ((x: number | null, y: number | null) => void) | null = null

const pulseCenter = () => {
  pulseRequest?.(null, null)
}

defineExpose({ pulseCenter })

const compileShader = (
  gl: WebGLRenderingContext,
  type: number,
  source: string,
) => {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[PortalParticleField]', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

const createProgram = (
  gl: WebGLRenderingContext,
  vertex: string,
  fragment: string,
) => {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertex)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragment)
  if (!vs || !fs) return null
  const program = gl.createProgram()
  if (!program) return null
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[PortalParticleField]', gl.getProgramInfoLog(program))
    return null
  }
  return program
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  })
  if (!gl) return

  const pointProgram = createProgram(gl, POINT_VERTEX, POINT_FRAGMENT)
  const haloProgram = createProgram(gl, HALO_VERTEX, HALO_FRAGMENT)
  if (!pointProgram || !haloProgram) return

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reducedMotion = motionQuery.matches
  let documentHidden = document.hidden

  const isSmall = window.innerWidth < 768
  const { data, total } = buildParticles(isSmall ? 0.5 : 1)

  const pointBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)

  const haloBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, haloBuffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  )

  const pointAttrData = gl.getAttribLocation(pointProgram, 'aData')
  const pointAttrRand = gl.getAttribLocation(pointProgram, 'aRand')
  const haloAttrPos = gl.getAttribLocation(haloProgram, 'aPos')

  const uniformCache = new Map<string, WebGLUniformLocation | null>()
  const loc = (program: WebGLProgram, name: string) => {
    const key = `${program === pointProgram ? 'p' : 'h'}:${name}`
    if (!uniformCache.has(key)) {
      uniformCache.set(key, gl.getUniformLocation(program, name))
    }
    return uniformCache.get(key) ?? null
  }

  let width = 0
  let height = 0
  let dpr = 1

  const state = {
    time: 0,
    spin: 0,
    tilt: BASE_TILT,
    yaw: 0,
    targetTilt: BASE_TILT,
    targetYaw: 0,
    cx: 0,
    cy: 0,
    scale: 180,
    mouseX: -9999,
    mouseY: -9999,
    smoothX: -9999,
    smoothY: -9999,
    mouseActive: 0,
    mouseTarget: 0,
    shockAge: 99,
    shock: [0, 0, 1] as [number, number, number],
    introStart: performance.now(),
  }

  const measureAnchor = () => {
    const anchor = props.anchor
    if (anchor) {
      const rect = anchor.getBoundingClientRect()
      state.cx = rect.left + rect.width / 2
      state.cy = rect.top + rect.height / 2
      const base = Math.min(
        rect.width * 0.31,
        rect.height * 0.36,
        height * 0.28,
      )
      state.scale = Math.max(92, Math.min(255, base))
    } else {
      state.cx = width * 0.68
      state.cy = height * 0.5
      state.scale = Math.max(92, Math.min(255, height * 0.26))
    }
  }

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = window.innerWidth
    height = window.innerHeight
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
    measureAnchor()
    render()
  }

  const render = () => {
    const isDark = resolvedTheme.value === 'dark'
    const colors = isDark ? DARK_COLORS : LIGHT_COLORS
    const intro = reducedMotion
      ? 1
      : Math.min(1, (performance.now() - state.introStart) / 2600)

    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)

    // 光晕
    gl.useProgram(haloProgram)
    gl.blendFuncSeparate(
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA,
    )
    gl.bindBuffer(gl.ARRAY_BUFFER, haloBuffer)
    gl.enableVertexAttribArray(haloAttrPos)
    gl.vertexAttribPointer(haloAttrPos, 2, gl.FLOAT, false, 0, 0)
    gl.uniform2f(loc(haloProgram, 'uResolution'), width, height)
    gl.uniform2f(loc(haloProgram, 'uCenter'), state.cx, state.cy)
    gl.uniform1f(loc(haloProgram, 'uScale'), state.scale)
    gl.uniform1f(loc(haloProgram, 'uPixelRatio'), dpr)
    gl.uniform3fv(loc(haloProgram, 'uHaloA'), colors.haloA)
    gl.uniform3fv(loc(haloProgram, 'uHaloB'), colors.haloB)
    gl.uniform1f(loc(haloProgram, 'uStrength'), colors.haloStrength)
    gl.uniform1f(loc(haloProgram, 'uIntro'), easeOut(intro))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disableVertexAttribArray(haloAttrPos)

    // 粒子
    gl.useProgram(pointProgram)
    if (isDark) {
      // 加色发光：alpha 保持为 0，使颜色直接叠加到背景
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE)
    } else {
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA,
      )
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer)
    gl.enableVertexAttribArray(pointAttrData)
    gl.enableVertexAttribArray(pointAttrRand)
    gl.vertexAttribPointer(pointAttrData, 4, gl.FLOAT, false, 28, 0)
    gl.vertexAttribPointer(pointAttrRand, 3, gl.FLOAT, false, 28, 16)

    gl.uniform2f(loc(pointProgram, 'uResolution'), width, height)
    gl.uniform2f(loc(pointProgram, 'uCenter'), state.cx, state.cy)
    gl.uniform1f(loc(pointProgram, 'uScale'), state.scale)
    gl.uniformMatrix3fv(
      loc(pointProgram, 'uView'),
      false,
      buildView(state.tilt, state.yaw, BASE_ROLL),
    )
    gl.uniform1f(loc(pointProgram, 'uSpin'), state.spin)
    gl.uniform1f(loc(pointProgram, 'uTime'), state.time)
    gl.uniform1f(loc(pointProgram, 'uIntro'), intro)
    gl.uniform1f(loc(pointProgram, 'uPixelRatio'), dpr)
    gl.uniform3f(
      loc(pointProgram, 'uMouse'),
      state.smoothX,
      state.smoothY,
      state.mouseActive,
    )
    gl.uniform4f(
      loc(pointProgram, 'uShock'),
      state.shock[0],
      state.shock[1],
      state.shock[2],
      state.shockAge,
    )
    gl.uniform3fv(loc(pointProgram, 'uC0'), colors.ramp[0])
    gl.uniform3fv(loc(pointProgram, 'uC1'), colors.ramp[1])
    gl.uniform3fv(loc(pointProgram, 'uC2'), colors.ramp[2])
    gl.uniform3fv(loc(pointProgram, 'uC3'), colors.ramp[3])
    gl.uniform3fv(loc(pointProgram, 'uHighlight'), colors.highlight)
    gl.uniform3fv(loc(pointProgram, 'uDust'), colors.dust)
    gl.uniform1f(loc(pointProgram, 'uOpacity'), colors.opacity)
    gl.uniform1f(loc(pointProgram, 'uDark'), isDark ? 1 : 0)
    gl.drawArrays(gl.POINTS, 0, total)
    gl.disableVertexAttribArray(pointAttrData)
    gl.disableVertexAttribArray(pointAttrRand)
  }

  let frameId = 0
  let lastTime = 0

  const step = (dt: number) => {
    const ease = (rate: number) => Math.min(1, dt * rate)
    state.time += dt
    state.spin += dt * 0.1
    state.shockAge += dt
    state.tilt += (state.targetTilt - state.tilt) * ease(2.4)
    state.yaw += (state.targetYaw - state.yaw) * ease(2.4)
    state.mouseActive += (state.mouseTarget - state.mouseActive) * ease(4)
    if (state.smoothX < -9000) {
      state.smoothX = state.mouseX
      state.smoothY = state.mouseY
    }
    state.smoothX += (state.mouseX - state.smoothX) * ease(10)
    state.smoothY += (state.mouseY - state.smoothY) * ease(10)
  }

  const loop = (now: number) => {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016
    lastTime = now
    if (!documentHidden && !props.paused && !reducedMotion) {
      step(dt)
      measureAnchor()
      render()
    }
    frameId = window.requestAnimationFrame(loop)
  }

  pulseRequest = (x, y) => {
    if (reducedMotion) return
    let nx = 0
    let ny = 0
    let nz = 1
    if (x !== null && y !== null) {
      nx = (x - state.cx) / state.scale
      ny = -(y - state.cy) / state.scale
      const lenSq = nx * nx + ny * ny
      if (lenSq < 1) {
        nz = Math.sqrt(1 - lenSq)
      } else {
        const len = Math.sqrt(lenSq)
        nx /= len
        ny /= len
        nz = 0
      }
    }
    // 视图空间 → 自转后模型空间：乘以 View 的转置
    const m = buildView(state.tilt, state.yaw, BASE_ROLL)
    state.shock = [
      m[0]! * nx + m[1]! * ny + m[2]! * nz,
      m[3]! * nx + m[4]! * ny + m[5]! * nz,
      m[6]! * nx + m[7]! * ny + m[8]! * nz,
    ]
    state.shockAge = 0
  }

  const handlePointerMove = (event: PointerEvent) => {
    state.mouseX = event.clientX
    state.mouseY = event.clientY
    state.mouseTarget = event.pointerType === 'touch' ? 0 : 1
    const nx = event.clientX / Math.max(1, width) - 0.5
    const ny = event.clientY / Math.max(1, height) - 0.5
    state.targetYaw = nx * 0.55
    state.targetTilt = BASE_TILT + ny * 0.3
  }

  const handlePointerLeave = () => {
    state.mouseTarget = 0
    state.targetYaw = 0
    state.targetTilt = BASE_TILT
  }

  const handlePointerDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('a, button, input, select, textarea, [role="menu"]')) {
      return
    }
    if (props.paused) return
    pulseRequest?.(event.clientX, event.clientY)
  }

  const handleVisibilityChange = () => {
    documentHidden = document.hidden
    lastTime = 0
  }

  const handleMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches
    render()
  }

  const handleContextLost = (event: Event) => {
    event.preventDefault()
    window.cancelAnimationFrame(frameId)
  }

  resize()
  frameId = window.requestAnimationFrame(loop)

  window.addEventListener('resize', resize, { passive: true })
  window.addEventListener('pointermove', handlePointerMove, { passive: true })
  document.documentElement.addEventListener('pointerleave', handlePointerLeave)
  window.addEventListener('pointerdown', handlePointerDown, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)
  motionQuery.addEventListener('change', handleMotionChange)
  canvas.addEventListener('webglcontextlost', handleContextLost)

  watch(resolvedTheme, () => render())
  watch(
    () => props.anchor,
    () => {
      measureAnchor()
      render()
    },
  )
  watch(
    () => props.paused,
    (paused) => {
      if (!paused) lastTime = 0
    },
  )

  onBeforeUnmount(() => {
    pulseRequest = null
    window.cancelAnimationFrame(frameId)
    window.removeEventListener('resize', resize)
    window.removeEventListener('pointermove', handlePointerMove)
    document.documentElement.removeEventListener(
      'pointerleave',
      handlePointerLeave,
    )
    window.removeEventListener('pointerdown', handlePointerDown)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    motionQuery.removeEventListener('change', handleMotionChange)
    canvas.removeEventListener('webglcontextlost', handleContextLost)
    gl.deleteBuffer(pointBuffer)
    gl.deleteBuffer(haloBuffer)
    gl.deleteProgram(pointProgram)
    gl.deleteProgram(haloProgram)
  })
})
</script>
