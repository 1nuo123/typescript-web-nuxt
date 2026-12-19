<template>
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-0 h-full w-full select-none"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
// 首页光粒行星。底层绘制大气与散射，点精灵绘制云带、环带碎冰和远近星尘。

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
  haloStrength: number
  opacity: number
}

const hex = (value: string): Rgb => {
  const n = Number.parseInt(value.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

// 背光侧偏冷，迎光侧衔接首页的铜色和暖白。
const DARK_COLORS: ThemeColors = {
  ramp: [hex('#54b9c6'), hex('#988ee1'), hex('#ed9568'), hex('#ffe1ac')],
  highlight: hex('#fff6df'),
  dust: hex('#ced6fb'),
  haloStrength: 0.16,
  opacity: 0.94,
}

const LIGHT_COLORS: ThemeColors = {
  ramp: [hex('#146679'), hex('#51428c'), hex('#b3512a'), hex('#cf853c')],
  highlight: hex('#fff1d1'),
  dust: hex('#544761'),
  haloStrength: 0.13,
  opacity: 1.06,
}

const FOCAL = 7.5
const LIMB = 1 - 1 / (FOCAL * FOCAL)
const RING_INNER = 1.22
const RING_OUTER = 2.31

// 两次绘制共用相机、光源和环带光学厚度。视图空间中相机在 +Z，球半径为 1。
const PLANET_GLSL = `
uniform mat3 uView;
uniform float uTime;
uniform float uIntro;
uniform float uDark;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uHighlight;

const float FOCAL = ${FOCAL};
const float LIMB = ${LIMB};
const vec3 SUN = normalize(vec3(-0.82, 0.53, 0.29));

vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

float band(float r, float lo, float hi, float feather) {
  return smoothstep(lo - feather, lo + feather, r)
       - smoothstep(hi - feather, hi + feather, r);
}

float rings(float r, float w) {
  // 稀薄内环、主环、卡西尼环缝、外环与细窄的牧羊环。
  return 0.22 * band(r, ${RING_INNER}, 1.485, w + 0.034)
       + 0.61 * band(r, 1.49, 1.64, w)
       + 0.98 * band(r, 1.65, 1.81, w)
       + 0.68 * band(r, 1.885, 2.125, w)
       + 0.52 * band(r, 2.153, 2.204, w)
       + 0.75 * band(r, 2.286, ${RING_OUTER}, w);
}

// 沿视线或光线与赤道平面求交，分别得到遮挡和投影。
float ringMask(vec3 p, vec3 dir, float softness) {
  float t = -dot(p, uView[1]) / max(0.001, dot(dir, uView[1]));
  if (t <= 0.0) return 0.0;
  return rings(length(p + t * dir), softness);
}

float sunlightAtRing(vec3 p) {
  vec3 closest = p + SUN * max(0.0, -dot(p, SUN));
  return smoothstep(0.84, 1.12, dot(closest, closest));
}

float spinAt(float y) {
  return uTime * (0.053 + 0.012 * (1.0 - y * y) + 0.004 * sin(11.0 * y));
}

// 在随行星自转的坐标中计算云带和光粒的共同纹理。
vec3 clouds(vec3 p) {
  // 气流绕过椭圆形涡旋，扰动在远离涡心时自然消退。
  vec2 offset = vec2(p.x + 0.26, (p.y - 0.08) * 2.1);
  float vortex = exp(-dot(offset, offset) * 11.0) * smoothstep(0.0, 0.5, p.z);
  float twist = 4.6 * vortex;
  float wind = 0.052 * sin(p.x * 5.0 + p.z * 3.0 + p.y * 8.0 + uTime * 0.08);
  wind += 0.014 * sin(p.z * 11.0 - p.x * 9.0 + wind * 34.0 - uTime * 0.13);
  wind += (offset.x * sin(twist) + offset.y * (cos(twist) - 1.0)) / 2.1;
  float lat = p.y + wind * (1.0 - p.y * p.y);
  float lanes = sin(lat * 18.0 + 1.3 * sin(lat * 9.0)) * 0.5 + 0.5;
  float silk = sin(lat * 76.0 + 3.2 * lanes + wind * 24.0) * 0.5 + 0.5;
  return vec3(lat, lanes, silk);
}

vec3 mineral(vec3 gas) {
  vec3 cool = mix(uC0, uC1, smoothstep(-0.84, -0.06, gas.x + 0.12 * gas.y));
  vec3 warm = mix(uC2, uC3, 0.54 * gas.y + 0.38 * gas.z);
  return mix(cool, warm, smoothstep(-0.28, 0.48, gas.x + 0.28 * (gas.y - 0.5)));
}

vec3 ringColor(float r) {
  float ice = 0.29 * sin(15.0 * r) + 0.13 * sin(52.0 * r);
  return mix(mix(uC1, uC0, 0.28), mix(uC2, uC3, 0.62),
             smoothstep(1.26, 1.68, r) * (0.76 + ice * 0.56));
}
`

const POINT_VERTEX = `
precision highp float;
attribute vec4 aData;
attribute vec3 aRand;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uScale;
uniform float uPixelRatio;
uniform vec3 uMouse;
uniform vec4 uShock;
uniform vec3 uDust;
uniform float uOpacity;
varying mediump vec4 vTint;

${PLANET_GLSL}

float pulse(float distance, float age, float width) {
  float d = (distance - age) / width;
  return exp(-d * d) * (1.0 - smoothstep(0.0, 2.5, age));
}

void main() {
  float kind = aData.w;
  float seed = aRand.x;
  float size = aRand.z;
  float phase = seed * 6.2831853;
  float settle = smoothstep(0.0, 1.0, uIntro * 1.35 - seed * 0.35);
  float drift = 1.0 - settle;
  float glow = 0.0;
  float alpha;
  vec3 col;
  vec3 v;

  if (kind < 1.5) {
    // 高层微尘和云带共用纬向风，保留很薄的散射层。
    vec3 local = rotY(aData.xyz, -drift * (0.38 + seed));
    vec3 dir = rotY(local, spinAt(local.y));
    vec3 n = uView * dir;
    vec3 gas = clouds(local);
    float crest = gas.y * 0.58 + gas.z * 0.42;
    if (uShock.w < 2.5) {
      float arc = acos(clamp(dot(dir, uShock.xyz), -1.0, 1.0));
      glow = pulse(arc * 0.62, uShock.w, 0.09);
    }
    float height = 0.008 * (crest - 0.5) + kind * (0.009 + 0.038 * seed * seed);
    v = n * (1.0 + height + glow * 0.063 + drift * (0.32 + 0.86 * seed));

    vec3 eye = normalize(vec3(0.0, 0.0, FOCAL) - v);
    float facing = dot(n, eye);
    float rim = 1.0 - smoothstep(0.0, 0.48, abs(facing));
    float lit = smoothstep(-0.18, 0.92, dot(n, SUN));
    float shade = 1.0 - 0.78 * ringMask(n, SUN, 0.048);
    float visible = 1.0 - 0.82 * ringMask(n, eye, 0.022);
    float shine = pow(max(0.0, dot(n, normalize(SUN + eye))), 16.0) * shade;

    col = mix(uC1, mineral(gas), 0.58 + lit * 0.42);
    col = mix(col, uHighlight, (0.42 * shine + rim * lit * 0.52) * (0.4 + 0.6 * uDark));
    float silver = (1.0 - uDark) * (1.0 - smoothstep(0.0, 0.48, lit)) * seed;
    col = mix(col, vec3(0.88, 0.93, 1.0), silver);
    alpha = (0.21 + 0.54 * lit * shade + 0.27 * rim + 0.33 * shine) * (0.49 + 0.73 * crest);
    alpha *= visible * smoothstep(-0.13, 0.07, facing) * (1.0 - kind * 0.43) * (1.0 + silver);
    size *= 0.93 + crest * 0.26 + shine * 0.28;
  } else if (kind < 2.5) {
    // 同一轨道上的碎冰以开普勒角速度公转，脉冲从内缘依次传到外缘。
    float r = aData.x;
    float angle = aData.y - (uTime * 0.126 - drift * 0.85) * pow(1.5 / r, 1.5);
    float density = rings(r, 0.009);
    glow = pulse(0.54 + (r - ${RING_INNER}) * 1.16, uShock.w, 0.105);
    float radius = r + drift * (0.42 + seed * 0.65) + 0.028 * glow;
    float y = aData.z + sin(phase + uTime * 0.22) * 0.004 + drift * (seed - 0.5) * 0.84;
    v = uView * vec3(cos(angle) * radius, y + glow * 0.048, sin(angle) * radius);
    float sun = sunlightAtRing(v);
    float glint = pow(max(0.0, cos(angle * 3.0 + phase + uTime * 0.73)), 36.0) * seed * seed * sun;
    float grooves = 0.85 + 0.1 * sin(r * 144.0) + 0.05 * sin(r * 271.0);
    col = mix(ringColor(r), uC3, aRand.y * 0.48);
    col = mix(col, uHighlight, (0.15 + 0.8 * glint) * (0.32 + 0.68 * uDark));
    col = mix(uC1 * 0.56, col, max(sun, uDark));
    alpha = (0.06 + 0.94 * density) * grooves * mix(0.78, 1.0, sun);
    alpha *= mix(1.15, 0.24 + 0.76 * sun, uDark);
    alpha *= (0.35 + 0.37 * smoothstep(-1.6, 1.64, v.z) + glint * 0.55);
    size *= 1.0 + glint * 0.96;
  } else {
    // 远处的星尘只做微弱视差，近处离焦，避免与主体争亮度。
    v = mix(aData.xyz, uView * aData.xyz, 0.28);
    v.xy += 0.09 * vec2(cos(uTime * 0.073 + phase), sin(uTime * 0.10 + phase));
    float blur = smoothstep(-0.8, 2.7, v.z);
    size *= 1.0 + 1.9 * blur;
    col = mix(uDust, uC3, seed * seed);
    alpha = (0.24 + 0.11 * sin(uTime * (0.45 + seed * 0.4) + phase)) / (1.0 + blur * 4.0);
  }

  float persp = FOCAL / (FOCAL - v.z);
  vec2 projected = v.xy * persp;
  vec2 screen = uCenter + vec2(projected.x, -projected.y) * uScale;

  // 用连续的径向位移和切向偏转扰动星尘，光标中心不留空洞。
  vec2 delta = (screen - uMouse.xy) / uScale;
  float field = uMouse.z * (1.0 - smoothstep(0.0, 0.68, length(delta)));
  if (kind < 2.5) {
    screen += (0.36 * delta + 0.24 * vec2(-delta.y, delta.x)) * field * uScale;
    alpha *= 1.0 + 0.68 * field + 1.55 * glow;
    col = mix(col, uHighlight, 0.27 * field + 0.66 * glow);
    size *= 1.0 + 0.27 * field + 0.56 * glow;
  }

  if (kind > 1.5 && v.z < 1.0 / FOCAL) {
    vec2 uv = (screen - uCenter) / uScale;
    alpha *= smoothstep(0.975, 1.025, dot(uv, uv) * LIMB);
  }
  vec2 clip = screen / uResolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  float diameter = size * persp * uPixelRatio * clamp(uScale / 158.0, 0.62, 1.15);
  gl_PointSize = max(2.4, diameter * 1.52);
  float coverage = min(1.0, diameter * 1.52 / gl_PointSize);
  vTint = vec4(col, min(1.0, alpha * uOpacity * settle * coverage * coverage));
}
`

const POINT_FRAGMENT = `
precision mediump float;
varying mediump vec4 vTint;
void main() {
  vec2 coord = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(coord, coord);
  float light = 0.78 * exp(-8.2 * r2) + 0.22 * exp(-3.3 * r2);
  gl_FragColor = vec4(vTint.rgb, light * vTint.a);
}
`

const HALO_VERTEX = `
attribute vec2 aPos;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uScale;
varying mediump vec2 vPlane;
void main() {
  vPlane = aPos * 3.2;
  vec2 center = vec2(uCenter.x, uResolution.y - uCenter.y);
  vec2 clip = (center + vPlane * uScale) * 2.0 / uResolution - 1.0;
  gl_Position = vec4(clip, 0.0, 1.0);
}
`

const HALO_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying mediump vec2 vPlane;
uniform float uStrength;
${PLANET_GLSL}

void main() {
  vec2 uv = vPlane;
  float q = dot(uv, uv);
  float d = sqrt(q * LIMB);
  float edge = d - 1.0;
  float light = smoothstep(-0.45, 0.96, dot(uv, SUN.xy));
  vec3 sky = mix(uC1, uC2, light);
  float haze = exp(-q * 0.49) * uStrength;
  float scatter = exp(-abs(edge) * 8.2) * (0.054 + 0.18 * light);
  float rim = exp(-abs(edge) * 58.0) * (0.13 + 0.55 * light);
  vec3 air = mix(sky, uHighlight, (0.28 + 0.62 * light) * uDark);
  vec4 layer = vec4(sky * (haze + scatter), haze + scatter);

  if (d < 1.0) {
    // 视线和单位球的近交点，曲面上的明暗、云带与点精灵共用同一法线。
    float z = (q / FOCAL + sqrt(max(0.0, 1.0 - q * LIMB))) / (1.0 + q / (FOCAL * FOCAL));
    vec3 n = vec3(uv * (1.0 - z / FOCAL), z);
    vec3 local = n * uView;
    vec3 gas = clouds(rotY(local, -spinAt(local.y)));
    float sun = smoothstep(-0.23, 0.94, dot(n, SUN));
    float shadow = ringMask(n, SUN, 0.052);
    float bands = 0.47 + 0.37 * gas.y + 0.16 * gas.z;
    float diffuse = sun * (1.0 - 0.8 * shadow);
    vec3 pigment = mineral(gas);
    vec3 night = mix(uC1, uC0, 0.36);
    vec3 body = mix(night, pigment, 0.24 + 0.76 * diffuse);
    vec3 dark = body * (0.075 + 0.32 * diffuse * bands + 0.048 * bands) + vec3(0.018, 0.016, 0.048);
    vec3 paper = mix(body, uHighlight, (0.06 + 0.66 * diffuse) * (0.69 + 0.31 * bands));
    vec3 color = mix(paper, dark, uDark);
    float opacity = mix(0.61 + 0.18 * bands - 0.22 * diffuse, 0.94, uDark);
    opacity *= smoothstep(0.0, 0.038, -edge);
    layer = mix(layer, vec4(color, 1.0), opacity);
  }
  layer = mix(layer, vec4(air, 1.0), rim);

  // 粒子之间透出一层极细的冰尘。远端环带在行星轮廓处消失。
  float h = dot(uv, uView[1].xy);
  float planeZ = -h / max(0.001, uView[1].z - h / FOCAL);
  if (abs(planeZ) < ${RING_OUTER} && (planeZ > 0.0 || d > 1.0)) {
    vec3 p = vec3(uv * (1.0 - planeZ / FOCAL), planeZ);
    float r = length(p);
    float stripes = 0.84 + 0.12 * cos(116.0 * r) + 0.04 * sin(231.0 * r);
    float thickness = rings(r, 0.013) * stripes;
    float sun = sunlightAtRing(p);
    float front = smoothstep(0.52, 1.5, planeZ) * (1.0 - uDark);
    vec3 ice = mix(ringColor(r), uHighlight, 0.32 * uDark + 0.48 * front);
    ice = mix(uC1 * 0.55, ice, max(sun, uDark));
    float a = thickness * (mix(0.53, 0.08 + 0.31 * sun, uDark) + 0.26 * front);
    a *= smoothstep(0.2, 0.92, uIntro);
    layer = mix(layer, vec4(ice, 1.0), a);
  }
  gl_FragColor = layer * smoothstep(0.04, 0.94, uIntro);
}
`

const buildParticles = (scale: number) => {
  const surface = Math.round(14000 * scale)
  const atmosphere = Math.round(3200 * scale)
  const ring = Math.round(22000 * scale)
  const dust = Math.round(900 * scale)
  const total = surface + atmosphere + ring + dust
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

  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < surface + atmosphere; i += 1) {
    const high = i >= surface
    const polar = high
      ? Math.acos(Math.random() * 2 - 1)
      : Math.acos(1 - ((i + 0.5) / surface) * 2) + (Math.random() - 0.5) * 0.027
    const rad = Math.sin(polar)
    const angle = i * golden + (Math.random() - 0.5) * 0.038
    push(
      Math.cos(angle) * rad,
      Math.cos(polar),
      Math.sin(angle) * rad,
      high ? 1 : 0,
      Math.random(),
      0,
      Math.random() < 0.034 ? 2.75 : 1.08 + Math.random() * 0.96,
    )
  }

  for (let i = 0; i < ring; i += 1) {
    // 半径分层采样，窄环同样能分到粒子。明暗间隙由共享的 rings 决定。
    const radius =
      RING_INNER + ((i + Math.random()) / ring) * (RING_OUTER - RING_INNER)
    push(
      radius,
      Math.random() * Math.PI * 2,
      (Math.random() + Math.random() - 1) * 0.014,
      2,
      Math.random(),
      Math.random(),
      0.88 + Math.random() * 1.08,
    )
  }

  for (let i = 0; i < dust; i += 1) {
    push(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 10,
      -5 + Math.random() * 7.7,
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
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }
  const program = gl.createProgram()
  if (program) {
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
  }
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!program) return null
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[PortalParticleField]', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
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
  if (!pointProgram || !haloProgram) {
    if (pointProgram) gl.deleteProgram(pointProgram)
    if (haloProgram) gl.deleteProgram(haloProgram)
    return
  }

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
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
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
    intro: reducedMotion || props.paused ? 1 : 0,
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
  }

  const measureAnchor = () => {
    const anchor = props.anchor
    if (anchor) {
      const rect = anchor.getBoundingClientRect()
      state.cx = rect.left + rect.width / 2
      state.cy = rect.top + rect.height / 2
      // 以最外环为界，预留一点透视和视差空间。
      const halfWidth = Math.min(
        rect.width * 0.57,
        width * 0.47,
        width - state.cx - 12,
      )
      state.scale = Math.max(
        1,
        Math.min(halfWidth / RING_OUTER, rect.height * 0.37, height * 0.27),
      )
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

  const setScene = (
    program: WebGLProgram,
    colors: ThemeColors,
    view: Float32Array,
  ) => {
    gl.useProgram(program)
    gl.uniform2f(loc(program, 'uResolution'), width, height)
    gl.uniform2f(loc(program, 'uCenter'), state.cx, state.cy)
    gl.uniform1f(loc(program, 'uScale'), state.scale)
    gl.uniformMatrix3fv(loc(program, 'uView'), false, view)
    gl.uniform1f(loc(program, 'uTime'), state.time)
    gl.uniform1f(loc(program, 'uIntro'), state.intro)
    gl.uniform1f(loc(program, 'uDark'), colors === DARK_COLORS ? 1 : 0)
    gl.uniform3fv(loc(program, 'uC0'), colors.ramp[0])
    gl.uniform3fv(loc(program, 'uC1'), colors.ramp[1])
    gl.uniform3fv(loc(program, 'uC2'), colors.ramp[2])
    gl.uniform3fv(loc(program, 'uC3'), colors.ramp[3])
    gl.uniform3fv(loc(program, 'uHighlight'), colors.highlight)
  }

  const render = () => {
    const isDark = resolvedTheme.value === 'dark'
    const colors = isDark ? DARK_COLORS : LIGHT_COLORS
    const view = buildView(state.tilt, state.yaw, BASE_ROLL)

    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.disable(gl.BLEND)
    setScene(haloProgram, colors, view)
    gl.bindBuffer(gl.ARRAY_BUFFER, haloBuffer)
    gl.enableVertexAttribArray(haloAttrPos)
    gl.vertexAttribPointer(haloAttrPos, 2, gl.FLOAT, false, 0, 0)
    gl.uniform1f(loc(haloProgram, 'uStrength'), colors.haloStrength)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.disableVertexAttribArray(haloAttrPos)

    gl.enable(gl.BLEND)
    setScene(pointProgram, colors, view)
    if (isDark) {
      // 深色模式仅叠加粒子的光，保留大气层的透明度。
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
    gl.uniform3fv(loc(pointProgram, 'uDust'), colors.dust)
    gl.uniform1f(loc(pointProgram, 'uOpacity'), colors.opacity)
    gl.drawArrays(gl.POINTS, 0, total)
    gl.disableVertexAttribArray(pointAttrData)
    gl.disableVertexAttribArray(pointAttrRand)
  }

  let frameId = 0
  let lastTime = 0

  const step = (dt: number) => {
    const ease = (rate: number) => 1 - Math.exp(-dt * rate)
    state.time += dt
    state.intro = Math.min(1, state.intro + dt / 1.85)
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
    step(dt)
    measureAnchor()
    render()
    frameId = window.requestAnimationFrame(loop)
  }

  const syncMotion = () => {
    window.cancelAnimationFrame(frameId)
    frameId = 0
    lastTime = 0
    if (
      !documentHidden &&
      !props.paused &&
      !reducedMotion &&
      !gl.isContextLost()
    ) {
      frameId = window.requestAnimationFrame(loop)
    }
  }

  // 静止时只随页面滚动重新定位，避免固定画布盖住移动端下方的内容。
  const alignStaticFrame = () => {
    if (frameId || documentHidden) return
    measureAnchor()
    render()
  }

  pulseRequest = (x, y) => {
    if (reducedMotion) return
    let nx = 0
    let ny = 0
    let nz = 1
    if (x !== null && y !== null) {
      // 反投影到球面，球外点击沿同一方向落到可见轮廓。
      const x0 = (x - state.cx) / state.scale
      const y0 = (state.cy - y) / state.scale
      const r2 = x0 * x0 + y0 * y0
      const q = Math.min(r2, 1 / LIMB)
      nz =
        (q / FOCAL + Math.sqrt(Math.max(0, 1 - q * LIMB))) /
        (1 + q / (FOCAL * FOCAL))
      const factor = (1 - nz / FOCAL) / Math.max(1, Math.sqrt(r2 * LIMB))
      nx = x0 * factor
      ny = y0 * factor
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
    state.targetYaw = nx * 0.36
    state.targetTilt = BASE_TILT + ny * 0.2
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
    syncMotion()
    alignStaticFrame()
  }

  const handleMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches
    if (reducedMotion) {
      state.intro = 1
      state.shockAge = 99
      state.mouseActive = 0
    }
    syncMotion()
    alignStaticFrame()
  }

  const handleContextLost = (event: Event) => {
    event.preventDefault()
    window.cancelAnimationFrame(frameId)
  }

  resize()
  syncMotion()
  window.addEventListener('scroll', alignStaticFrame, { passive: true })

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
  watch(() => props.paused, syncMotion)

  onBeforeUnmount(() => {
    pulseRequest = null
    window.cancelAnimationFrame(frameId)
    window.removeEventListener('scroll', alignStaticFrame)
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
