<template>
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-0 h-full w-full select-none"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
/**
 * 首页三维光粒星球：
 * - 斐波那契球面均匀分布的光粒构成缓慢自转的星球，表面带有柔和的谐波起伏；
 * - 两条倾斜轨道环绕星球，各有一颗带拖尾的彗星光点循环运行；
 * - 光标控制星球俯仰/偏航视差，并在屏幕空间轻推附近光粒；
 * - 点击空白处从对应球面位置激发一道沿球面传播的冲击波；
 * - 尊重 prefers-reduced-motion、页面隐藏与外部暂停。
 */

interface Shock {
  ox: number
  oy: number
  oz: number
  age: number
}

interface Ring {
  radius: number
  tiltX: number
  tiltZ: number
  speed: number
  count: number
  colorIndex: number
  phase: number
}

interface Palette {
  stops: readonly [number, number, number][]
  dust: string
  dustAccent: string
  glowA: string
  glowB: string
  glowStrength: number
  alphaBoost: number
  composite: GlobalCompositeOperation
}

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

// 色带：翠玉（南极）→ 紫晶（赤道）→ 阳极氧化铜（北极）
const LIGHT: Palette = {
  stops: [
    [13, 130, 103],
    [109, 76, 217],
    [196, 88, 42],
  ],
  dust: '60, 56, 66',
  dustAccent: '196, 88, 42',
  glowA: '196, 88, 42',
  glowB: '109, 76, 217',
  glowStrength: 0.07,
  alphaBoost: 0.95,
  composite: 'source-over',
}

const DARK: Palette = {
  stops: [
    [52, 211, 153],
    [167, 139, 250],
    [238, 137, 89],
  ],
  dust: '224, 222, 216',
  dustAccent: '238, 137, 89',
  glowA: '238, 137, 89',
  glowB: '167, 139, 250',
  glowStrength: 0.12,
  alphaBoost: 1.1,
  composite: 'lighter',
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const SHOCK_LIFE = 2.4

let frameId = 0
let width = 0
let height = 0
let reducedMotion = false
let documentHidden = false
let lastTime = 0
let clock = 0
let introStart = 0

// 星球点阵（模型空间单位向量）
let count = 0
let px = new Float32Array(0)
let py = new Float32Array(0)
let pz = new Float32Array(0)
let pSize = new Float32Array(0)
let pSeed = new Float32Array(0)
let pColor: string[] = []
let pColorDark: string[] = []
// 每帧投影缓存
let sx = new Float32Array(0)
let sy = new Float32Array(0)
let sr = new Float32Array(0)
let sa = new Float32Array(0)
let sz = new Float32Array(0)

// 背景星尘
let dustCount = 0
let dx = new Float32Array(0)
let dy = new Float32Array(0)
let dDepth = new Float32Array(0)
let dSeed = new Float32Array(0)
let dVx = new Float32Array(0)
let dVy = new Float32Array(0)

const rings: Ring[] = [
  {
    radius: 1.38,
    tiltX: 0.24,
    tiltZ: 0.36,
    speed: 0.16,
    count: 220,
    colorIndex: 2,
    phase: 0,
  },
  {
    radius: 1.66,
    tiltX: -0.3,
    tiltZ: -0.44,
    speed: -0.11,
    count: 260,
    colorIndex: 0,
    phase: 2.1,
  },
]

let shocks: Shock[] = []

const view = {
  cx: 0,
  cy: 0,
  targetCx: 0,
  targetCy: 0,
  radius: 200,
  yaw: 0,
  tilt: 0.32,
  yawOffset: 0,
  targetYawOffset: 0,
  targetTilt: 0.32,
}

const pointer = { x: -9999, y: -9999, sx: -9999, sy: -9999, active: false }

const palette = () => (resolvedTheme.value === 'dark' ? DARK : LIGHT)

const mixStops = (
  stops: readonly [number, number, number][],
  t: number,
): [number, number, number] => {
  const clamped = Math.min(1, Math.max(0, t))
  const scaled = clamped * (stops.length - 1)
  const index = Math.min(stops.length - 2, Math.floor(scaled))
  const local = scaled - index
  const a = stops[index]!
  const b = stops[index + 1]!
  return [
    Math.round(a[0] + (b[0] - a[0]) * local),
    Math.round(a[1] + (b[1] - a[1]) * local),
    Math.round(a[2] + (b[2] - a[2]) * local),
  ]
}

const buildOrb = () => {
  const area = width * height
  count = Math.round(Math.max(620, Math.min(1500, area / 900)))
  px = new Float32Array(count)
  py = new Float32Array(count)
  pz = new Float32Array(count)
  pSize = new Float32Array(count)
  pSeed = new Float32Array(count)
  sx = new Float32Array(count)
  sy = new Float32Array(count)
  sr = new Float32Array(count)
  sa = new Float32Array(count)
  sz = new Float32Array(count)
  pColor = new Array<string>(count)
  pColorDark = new Array<string>(count)

  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2
    const ring = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = GOLDEN_ANGLE * i
    px[i] = Math.cos(theta) * ring
    py[i] = y
    pz[i] = Math.sin(theta) * ring
    pSeed[i] = Math.random() * Math.PI * 2
    // 少量高光粒子
    pSize[i] = Math.random() < 0.06 ? 1.9 : 0.8 + Math.random() * 0.55

    const t = (y + 1) / 2 + (Math.random() - 0.5) * 0.12
    const [lr, lg, lb] = mixStops(LIGHT.stops, t)
    const [dr, dg, db] = mixStops(DARK.stops, t)
    pColor[i] = `rgb(${lr}, ${lg}, ${lb})`
    pColorDark[i] = `rgb(${dr}, ${dg}, ${db})`
  }
}

const buildDust = () => {
  dustCount = Math.round(Math.max(40, Math.min(110, (width * height) / 16000)))
  dx = new Float32Array(dustCount)
  dy = new Float32Array(dustCount)
  dDepth = new Float32Array(dustCount)
  dSeed = new Float32Array(dustCount)
  dVx = new Float32Array(dustCount)
  dVy = new Float32Array(dustCount)
  for (let i = 0; i < dustCount; i += 1) {
    dx[i] = Math.random() * width
    dy[i] = Math.random() * height
    dDepth[i] = 0.3 + Math.random() * 0.7
    dSeed[i] = Math.random() * Math.PI * 2
    dVx[i] = 0
    dVy[i] = 0
  }
}

const updateAnchor = () => {
  const anchor = props.anchor
  if (anchor) {
    const rect = anchor.getBoundingClientRect()
    view.targetCx = rect.left + rect.width / 2
    view.targetCy = rect.top + rect.height / 2
  } else {
    view.targetCx = width / 2
    view.targetCy = height * 0.42
  }
}

const computeRadius = () => {
  const base = Math.min(width * 0.33, height * 0.33)
  view.radius = Math.max(128, Math.min(320, base))
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

/** 将屏幕点击转换为模型空间方向，作为冲击波起点 */
const emitShockFromScreen = (screenX: number, screenY: number) => {
  const R = view.radius
  let nx = (screenX - view.cx) / R
  let ny = -(screenY - view.cy) / R
  const lenSq = nx * nx + ny * ny
  let nz = 0
  if (lenSq < 1) {
    nz = Math.sqrt(1 - lenSq)
  } else {
    const len = Math.sqrt(lenSq)
    nx /= len
    ny /= len
  }
  // 反向旋转：先撤销俯仰，再撤销偏航
  const tilt = view.tilt
  const cosB = Math.cos(-tilt)
  const sinB = Math.sin(-tilt)
  const y1 = ny * cosB - nz * sinB
  const z1 = ny * sinB + nz * cosB
  const yaw = view.yaw + view.yawOffset
  const cosA = Math.cos(-yaw)
  const sinA = Math.sin(-yaw)
  const x2 = nx * cosA + z1 * sinA
  const z2 = -nx * sinA + z1 * cosA
  pushShock(x2, y1, z2)
}

const pushShock = (ox: number, oy: number, oz: number) => {
  shocks.push({ ox, oy, oz, age: 0 })
  if (shocks.length > 3) shocks = shocks.slice(-3)
}

const kickDust = (x: number, y: number) => {
  for (let i = 0; i < dustCount; i += 1) {
    const ddx = dx[i]! - x
    const ddy = dy[i]! - y
    const dist = Math.hypot(ddx, ddy)
    if (dist > 1 && dist < 260) {
      const strength = (1 - dist / 260) * 2.2 * dDepth[i]!
      dVx[i] = dVx[i]! + (ddx / dist) * strength
      dVy[i] = dVy[i]! + (ddy / dist) * strength
    }
  }
}

const pulseCenter = () => {
  if (reducedMotion) return
  const yaw = view.yaw + view.yawOffset
  // 视图正前方 (0,0,1) 反转换到模型空间（忽略俯仰的近似即可）
  pushShock(-Math.sin(yaw), 0, Math.cos(yaw))
  kickDust(view.cx, view.cy)
}

defineExpose({ pulseCenter })

const draw = (ctx: CanvasRenderingContext2D, dt: number, animate: boolean) => {
  const pal = palette()
  const isDark = resolvedTheme.value === 'dark'
  const colors = isDark ? pColorDark : pColor

  if (animate) {
    clock += dt
    view.yaw += dt * 0.085
    view.tilt += (view.targetTilt - view.tilt) * Math.min(1, dt * 2.2)
    view.yawOffset +=
      (view.targetYawOffset - view.yawOffset) * Math.min(1, dt * 2.2)
    view.cx += (view.targetCx - view.cx) * Math.min(1, dt * 6)
    view.cy += (view.targetCy - view.cy) * Math.min(1, dt * 6)
    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 9)
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 9)
    for (const shock of shocks) shock.age += dt
    shocks = shocks.filter((shock) => shock.age < SHOCK_LIFE)
  } else {
    view.cx = view.targetCx
    view.cy = view.targetCy
  }

  const intro =
    reducedMotion || !animate
      ? 1
      : easeOutCubic(Math.min(1, (performance.now() - introStart) / 2000))

  const R = view.radius * (0.82 + 0.18 * intro)
  const cx = view.cx
  const cy = view.cy
  const focal = R * 3.4

  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, width, height)

  // —— 核心辉光 ——
  const glow = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.9)
  glow.addColorStop(0, `rgba(${pal.glowA}, ${pal.glowStrength * intro})`)
  glow.addColorStop(
    0.45,
    `rgba(${pal.glowB}, ${pal.glowStrength * 0.55 * intro})`,
  )
  glow.addColorStop(1, `rgba(${pal.glowB}, 0)`)
  ctx.fillStyle = glow
  ctx.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4)

  // —— 光标柔光 ——
  if (pointer.active && !reducedMotion) {
    const spot = ctx.createRadialGradient(
      pointer.sx,
      pointer.sy,
      0,
      pointer.sx,
      pointer.sy,
      220,
    )
    spot.addColorStop(0, `rgba(${pal.glowA}, ${isDark ? 0.07 : 0.045})`)
    spot.addColorStop(1, `rgba(${pal.glowA}, 0)`)
    ctx.fillStyle = spot
    ctx.fillRect(pointer.sx - 220, pointer.sy - 220, 440, 440)
  }

  ctx.globalCompositeOperation = pal.composite

  // —— 背景星尘 ——
  const parallaxX = pointer.active ? (pointer.sx - width / 2) / width : 0
  const parallaxY = pointer.active ? (pointer.sy - height / 2) / height : 0
  for (let i = 0; i < dustCount; i += 1) {
    const depth = dDepth[i]!
    if (animate) {
      dVx[i] = dVx[i]! * 0.95
      dVy[i] = dVy[i]! * 0.95
      dx[i] = dx[i]! + dVx[i]! + Math.sin(clock * 0.3 + dSeed[i]!) * 0.05
      dy[i] = dy[i]! + dVy[i]! - 0.06 * depth
      if (dy[i]! < -10) {
        dy[i] = height + 10
        dx[i] = Math.random() * width
      }
      if (dx[i]! < -10) dx[i] = width + 10
      if (dx[i]! > width + 10) dx[i] = -10
      if (dy[i]! > height + 10) dy[i] = -10
    }
    const twinkle = 0.55 + 0.45 * Math.sin(clock * 1.4 + dSeed[i]! * 3)
    const x = dx[i]! - parallaxX * 22 * depth
    const y = dy[i]! - parallaxY * 22 * depth
    const accent = i % 7 === 0
    ctx.globalAlpha = Math.min(
      1,
      (0.1 + 0.32 * depth) * twinkle * pal.alphaBoost,
    )
    ctx.fillStyle = `rgb(${accent ? pal.dustAccent : pal.dust})`
    const size = 0.5 + depth * 0.9
    ctx.fillRect(x - size / 2, y - size / 2, size, size)
  }

  // —— 星球投影 ——
  const yaw = view.yaw + view.yawOffset
  const cosA = Math.cos(yaw)
  const sinA = Math.sin(yaw)
  const cosB = Math.cos(view.tilt)
  const sinB = Math.sin(view.tilt)
  const repelRadius = Math.max(90, R * 0.55)

  for (let i = 0; i < count; i += 1) {
    const x = px[i]!
    const y = py[i]!
    const z = pz[i]!

    let displacement =
      0.034 *
        Math.sin(x * 3.1 + clock * 0.75) *
        Math.cos(y * 3.7 - clock * 0.55) +
      0.018 * Math.sin(z * 5.2 + clock * 1.15 + pSeed[i]! * 0.2)

    for (const shock of shocks) {
      const dot = Math.max(
        -1,
        Math.min(1, x * shock.ox + y * shock.oy + z * shock.oz),
      )
      const angle = Math.acos(dot)
      const progress = shock.age / SHOCK_LIFE
      const front = progress * Math.PI * 1.15
      const diff = angle - front
      displacement +=
        Math.exp(-(diff * diff) / 0.035) * 0.2 * (1 - progress) * (1 - progress)
    }

    const rr = R * (1 + displacement)

    // 偏航（绕 Y）
    const x1 = x * cosA + z * sinA
    const z1 = -x * sinA + z * cosA
    // 俯仰（绕 X）
    const y2 = y * cosB - z1 * sinB
    const z2 = y * sinB + z1 * cosB

    const scale = focal / (focal - z2 * rr)
    let screenX = cx + x1 * rr * scale
    let screenY = cy - y2 * rr * scale
    const depth = (z2 + 1) / 2

    if (pointer.active && animate) {
      const ox = screenX - pointer.sx
      const oy = screenY - pointer.sy
      const dist = Math.hypot(ox, oy)
      if (dist > 0.5 && dist < repelRadius) {
        const f = 1 - dist / repelRadius
        const push = f * f * 28 * (0.35 + depth)
        screenX += (ox / dist) * push
        screenY += (oy / dist) * push
      }
    }

    // 中心渐隐，形成边缘光晕的「玻璃球」质感并保证标题可读
    const radial = Math.hypot(x1, y2)
    const rim = 0.28 + 0.72 * Math.min(1, Math.pow(radial, 2.2))
    const highlight =
      pSize[i]! > 1.5 ? 0.75 + 0.25 * Math.sin(clock * 2 + pSeed[i]!) : 1

    sx[i] = screenX
    sy[i] = screenY
    sz[i] = z2
    sr[i] = (0.45 + depth * 1.05) * pSize[i]! * scale
    sa[i] = Math.min(
      1,
      (0.08 + 0.82 * Math.pow(depth, 1.5)) *
        rim *
        highlight *
        intro *
        pal.alphaBoost,
    )
  }

  const drawRings = (front: boolean) => {
    for (const ring of rings) {
      const ringCos = Math.cos(ring.tiltX)
      const ringSin = Math.sin(ring.tiltX)
      const zCos = Math.cos(ring.tiltZ)
      const zSin = Math.sin(ring.tiltZ)
      const head = (clock * ring.speed * 2.4 + ring.phase) % (Math.PI * 2)
      const stop = pal.stops[ring.colorIndex]!
      ctx.fillStyle = `rgb(${stop[0]}, ${stop[1]}, ${stop[2]})`
      const ringRadius = R * ring.radius * (0.7 + 0.3 * intro)

      for (let k = 0; k < ring.count; k += 1) {
        const angle = (k / ring.count) * Math.PI * 2 + clock * ring.speed
        // 环面内坐标
        let x = Math.cos(angle)
        let y = 0
        let z = Math.sin(angle)
        // 环自身倾角（绕 X 再绕 Z）
        const yA = y * ringCos - z * ringSin
        const zA = y * ringSin + z * ringCos
        y = yA
        z = zA
        const xB = x * zCos - y * zSin
        const yB = x * zSin + y * zCos
        x = xB
        y = yB
        // 全局视角
        const x1 = x * cosA + z * sinA
        const z1 = -x * sinA + z * cosA
        const y2 = y * cosB - z1 * sinB
        const z2 = y * sinB + z1 * cosB
        if (front !== z2 >= 0) continue

        const scale = focal / (focal - z2 * ringRadius)
        const screenX = cx + x1 * ringRadius * scale
        const screenY = cy - y2 * ringRadius * scale
        const depth = (z2 + 1) / 2

        let delta = (angle - clock * ring.speed - head) % (Math.PI * 2)
        if (delta < 0) delta += Math.PI * 2
        if (ring.speed < 0) delta = Math.PI * 2 - delta
        // 彗星拖尾：头部之后逐渐衰减
        const tail =
          delta > Math.PI * 1.55
            ? (delta - Math.PI * 1.55) / (Math.PI * 0.45)
            : 0
        const comet = tail > 0 ? Math.pow(tail, 3.2) : 0

        const alpha =
          (0.06 + 0.22 * depth + comet * 0.85) * intro * pal.alphaBoost
        const size = (0.55 + depth * 0.7 + comet * 1.6) * scale
        ctx.globalAlpha = Math.min(1, alpha)
        ctx.fillRect(screenX - size / 2, screenY - size / 2, size, size)
      }
    }
  }

  const drawOrb = (front: boolean) => {
    for (let i = 0; i < count; i += 1) {
      if (front !== sz[i]! >= 0) continue
      const alpha = sa[i]!
      if (alpha < 0.01) continue
      ctx.globalAlpha = alpha
      ctx.fillStyle = colors[i]!
      const r = sr[i]!
      if (r < 1.1) {
        ctx.fillRect(sx[i]! - r, sy[i]! - r, r * 2, r * 2)
      } else {
        ctx.beginPath()
        ctx.arc(sx[i]!, sy[i]!, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  drawRings(false)
  drawOrb(false)
  drawOrb(true)
  drawRings(true)

  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion = motionQuery.matches
  documentHidden = document.hidden
  introStart = performance.now()

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = window.innerWidth
    height = window.innerHeight
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    computeRadius()
    buildOrb()
    buildDust()
    updateAnchor()
    view.cx = view.targetCx
    view.cy = view.targetCy
    draw(ctx, 0, false)
  }

  const loop = (now: number) => {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016
    lastTime = now
    if (!documentHidden && !props.paused && !reducedMotion) {
      updateAnchor()
      draw(ctx, dt, true)
    }
    frameId = window.requestAnimationFrame(loop)
  }

  const handlePointerMove = (event: PointerEvent) => {
    if (!pointer.active) {
      pointer.sx = event.clientX
      pointer.sy = event.clientY
    }
    pointer.x = event.clientX
    pointer.y = event.clientY
    pointer.active = event.pointerType !== 'touch'
    const nx = event.clientX / Math.max(1, width) - 0.5
    const ny = event.clientY / Math.max(1, height) - 0.5
    view.targetYawOffset = nx * 0.7
    view.targetTilt = 0.32 + ny * 0.42
  }

  const handlePointerLeave = () => {
    pointer.active = false
    view.targetYawOffset = 0
    view.targetTilt = 0.32
  }

  const handlePointerDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('a, button, input, select, textarea, [role="menu"]')) {
      return
    }
    if (reducedMotion || props.paused) return
    emitShockFromScreen(event.clientX, event.clientY)
    kickDust(event.clientX, event.clientY)
  }

  const handleVisibilityChange = () => {
    documentHidden = document.hidden
    lastTime = 0
  }

  const handleMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches
    draw(ctx, 0, false)
  }

  resize()
  frameId = window.requestAnimationFrame(loop)

  window.addEventListener('resize', resize, { passive: true })
  window.addEventListener('pointermove', handlePointerMove, { passive: true })
  document.documentElement.addEventListener('pointerleave', handlePointerLeave)
  window.addEventListener('pointerdown', handlePointerDown, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)
  motionQuery.addEventListener('change', handleMotionChange)

  watch(resolvedTheme, () => {
    draw(ctx, 0, false)
  })

  watch(
    () => props.anchor,
    () => {
      updateAnchor()
    },
  )

  watch(
    () => props.paused,
    (paused) => {
      if (!paused) lastTime = 0
    },
  )

  onBeforeUnmount(() => {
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
  })
})
</script>
