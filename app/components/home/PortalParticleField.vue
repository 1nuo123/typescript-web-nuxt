<template>
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-0 h-full w-full select-none"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  baseRadius: number
  depth: number
  phase: number
  phaseSpeed: number
  colorIndex: number
  alpha: number
}

interface RippleWave {
  x: number
  y: number
  radius: number
  maxRadius: number
  alpha: number
}

const props = withDefaults(
  defineProps<{
    paused?: boolean
  }>(),
  {
    paused: false,
  },
)

const canvasRef = ref<HTMLCanvasElement | null>(null)
const { resolvedTheme } = useTheme()

interface PaletteConfig {
  colors: readonly string[]
  lineRgb: string
  haloRgb: string
  rippleRgb: string
  alphaBoost: number
}

const LIGHT_PALETTE: PaletteConfig = {
  colors: ['196, 88, 42', '13, 130, 103', '109, 76, 217', '40, 38, 46'],
  lineRgb: '142, 92, 68',
  haloRgb: '196, 88, 42',
  rippleRgb: '196, 88, 42',
  alphaBoost: 1,
}

const DARK_PALETTE: PaletteConfig = {
  colors: ['238, 137, 89', '52, 211, 153', '167, 139, 250', '224, 222, 216'],
  lineRgb: '214, 154, 120',
  haloRgb: '238, 137, 89',
  rippleRgb: '238, 137, 89',
  alphaBoost: 1.15,
}

let animationFrameId = 0
let width = 0
let height = 0
let dpr = 1
let particles: Particle[] = []
let ripples: RippleWave[] = []
let reducedMotion = false
let documentHidden = false

const pointer = {
  x: -9999,
  y: -9999,
  vx: 0,
  vy: 0,
  active: false,
}

const getPalette = (): PaletteConfig =>
  resolvedTheme.value === 'dark' ? DARK_PALETTE : LIGHT_PALETTE

const createParticles = (viewportWidth: number, viewportHeight: number) => {
  const area = viewportWidth * viewportHeight
  const count = Math.max(38, Math.min(86, Math.round(area / 20_000)))
  const next: Particle[] = []

  for (let index = 0; index < count; index += 1) {
    const depth = 0.35 + Math.random() * 0.85
    const colorRoll = Math.random()
    const colorIndex =
      colorRoll < 0.34 ? 0 : colorRoll < 0.62 ? 1 : colorRoll < 0.82 ? 2 : 3

    next.push({
      x: Math.random() * viewportWidth,
      y: Math.random() * viewportHeight,
      vx: (Math.random() - 0.5) * 0.24 * depth,
      vy: (Math.random() - 0.5) * 0.22 * depth,
      baseRadius: (1.05 + Math.random() * 1.45) * depth,
      depth,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.006 + Math.random() * 0.01,
      colorIndex,
      alpha: 0.24 + Math.random() * 0.42,
    })
  }

  particles = next
}

const triggerRipple = (x: number, y: number) => {
  if (reducedMotion || props.paused) return
  ripples.push({
    x,
    y,
    radius: 6,
    maxRadius: Math.min(width, height) * 0.28 + 90,
    alpha: 0.34,
  })
  if (ripples.length > 5) {
    ripples = ripples.slice(-5)
  }

  // Subtle outward radial impulse on nearby particles
  for (const particle of particles) {
    const dx = particle.x - x
    const dy = particle.y - y
    const dist = Math.hypot(dx, dy)
    if (dist > 1 && dist < 210) {
      const strength = ((1 - dist / 210) * 1.45) / particle.depth
      particle.vx += (dx / dist) * strength
      particle.vy += (dy / dist) * strength
    }
  }
}

const pulseCenter = () => {
  if (!width || !height) return
  triggerRipple(width * 0.5, height * 0.44)
}

defineExpose({
  pulseCenter,
})

const drawFrame = (ctx: CanvasRenderingContext2D, stepMotion: boolean) => {
  const palette = getPalette()
  ctx.clearRect(0, 0, width, height)

  // Soft studio spotlight following cursor
  if (pointer.active && !reducedMotion) {
    const glow = ctx.createRadialGradient(
      pointer.x,
      pointer.y,
      0,
      pointer.x,
      pointer.y,
      190,
    )
    glow.addColorStop(
      0,
      `rgba(${palette.haloRgb}, ${resolvedTheme.value === 'dark' ? 0.095 : 0.065})`,
    )
    glow.addColorStop(1, `rgba(${palette.haloRgb}, 0)`)
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, 190, 0, Math.PI * 2)
    ctx.fill()
  }

  // Update particle physics
  const pointerRadius = 175
  for (const particle of particles) {
    if (stepMotion) {
      particle.phase += particle.phaseSpeed
      // Gentle harmonic buoyancy
      particle.vx += Math.cos(particle.phase) * 0.0028 * particle.depth
      particle.vy += Math.sin(particle.phase * 0.85) * 0.0025 * particle.depth

      if (pointer.active) {
        const dx = pointer.x - particle.x
        const dy = pointer.y - particle.y
        const dist = Math.hypot(dx, dy)
        if (dist > 1 && dist < pointerRadius) {
          const proximity = 1 - dist / pointerRadius
          // Inner soft repulsion + outer gentle orbital drift
          if (dist < 56) {
            const push = (1 - dist / 56) * 0.14
            particle.vx -= (dx / dist) * push
            particle.vy -= (dy / dist) * push
          } else {
            // Delicate tangent swirl + subtle attraction
            const swirl = proximity * 0.018 * particle.depth
            particle.vx +=
              (-dy / dist) * swirl + (dx / dist) * 0.006 * proximity
            particle.vy += (dx / dist) * swirl + (dy / dist) * 0.006 * proximity
          }
        }
      }

      // Smooth viscous damping
      particle.vx *= 0.985
      particle.vy *= 0.985

      const maxSpeed = 1.6 * particle.depth
      const speed = Math.hypot(particle.vx, particle.vy)
      if (speed > maxSpeed) {
        particle.vx = (particle.vx / speed) * maxSpeed
        particle.vy = (particle.vy / speed) * maxSpeed
      }

      particle.x += particle.vx
      particle.y += particle.vy

      // Seamless edge wrap with margin
      const margin = 24
      if (particle.x < -margin) particle.x = width + margin
      if (particle.x > width + margin) particle.x = -margin
      if (particle.y < -margin) particle.y = height + margin
      if (particle.y > height + margin) particle.y = -margin
    }
  }

  // Draw delicate optical filaments between close particles (enhanced near cursor)
  const linkDistance = 122
  ctx.lineWidth = 0.75
  for (let i = 0; i < particles.length; i += 1) {
    const a = particles[i]!
    const distToPointerA = pointer.active
      ? Math.hypot(a.x - pointer.x, a.y - pointer.y)
      : 9999

    for (let j = i + 1; j < particles.length; j += 1) {
      const b = particles[j]!
      const dx = a.x - b.x
      const dy = a.y - b.y
      const dist = Math.hypot(dx, dy)
      if (dist >= linkDistance) continue

      const baseOpacity = (1 - dist / linkDistance) * 0.14
      const nearPointer =
        distToPointerA < 210 ? (1 - distToPointerA / 210) * 0.18 : 0
      const lineOpacity = Math.min(
        0.34,
        (baseOpacity + nearPointer) * palette.alphaBoost,
      )
      if (lineOpacity < 0.015) continue

      ctx.strokeStyle = `rgba(${palette.lineRgb}, ${lineOpacity.toFixed(3)})`
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }

    // Fine tether line from pointer to closest particles
    if (pointer.active && distToPointerA < 135) {
      const tetherAlpha = (1 - distToPointerA / 135) * 0.22 * palette.alphaBoost
      const color = palette.colors[a.colorIndex] ?? palette.lineRgb
      ctx.strokeStyle = `rgba(${color}, ${tetherAlpha.toFixed(3)})`
      ctx.beginPath()
      ctx.moveTo(pointer.x, pointer.y)
      ctx.lineTo(a.x, a.y)
      ctx.stroke()
    }
  }

  // Draw luminous particles
  for (const particle of particles) {
    const color = palette.colors[particle.colorIndex] ?? palette.colors[0]!
    const breathe = 0.8 + Math.sin(particle.phase * 1.4) * 0.2
    const nearCursorBoost =
      pointer.active &&
      Math.hypot(particle.x - pointer.x, particle.y - pointer.y) < 160
        ? 1.35
        : 1
    const radius = particle.baseRadius * (nearCursorBoost > 1 ? 1.18 : 1)
    const alpha = Math.min(
      0.88,
      particle.alpha * breathe * palette.alphaBoost * nearCursorBoost,
    )

    // Subtle soft aura for foreground chromatic particles
    if (particle.depth > 0.75 && particle.colorIndex < 3) {
      const aura = ctx.createRadialGradient(
        particle.x,
        particle.y,
        0,
        particle.x,
        particle.y,
        radius * 4.5,
      )
      aura.addColorStop(0, `rgba(${color}, ${(alpha * 0.34).toFixed(3)})`)
      aura.addColorStop(1, `rgba(${color}, 0)`)
      ctx.fillStyle = aura
      ctx.beginPath()
      ctx.arc(particle.x, particle.y, radius * 4.5, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.fillStyle = `rgba(${color}, ${alpha.toFixed(3)})`
    ctx.beginPath()
    ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // Draw expanding optical click ripples
  if (ripples.length > 0) {
    const activeRipples: RippleWave[] = []
    for (const ripple of ripples) {
      if (stepMotion) {
        ripple.radius += (ripple.maxRadius - ripple.radius) * 0.065 + 1.4
        ripple.alpha *= 0.945
      }
      if (ripple.alpha > 0.01 && ripple.radius < ripple.maxRadius) {
        ctx.strokeStyle = `rgba(${palette.rippleRgb}, ${ripple.alpha.toFixed(3)})`
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2)
        ctx.stroke()
        activeRipples.push(ripple)
      }
    }
    ripples = activeRipples
  }
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion = motionQuery.matches
  documentHidden = document.hidden

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = window.innerWidth
    height = window.innerHeight
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    createParticles(width, height)
    drawFrame(ctx, false)
  }

  const loop = () => {
    if (!documentHidden && !props.paused && !reducedMotion) {
      drawFrame(ctx, true)
    }
    animationFrameId = window.requestAnimationFrame(loop)
  }

  const handlePointerMove = (event: PointerEvent) => {
    pointer.vx = event.clientX - pointer.x
    pointer.vy = event.clientY - pointer.y
    pointer.x = event.clientX
    pointer.y = event.clientY
    pointer.active = true
  }

  const handlePointerLeave = () => {
    pointer.active = false
  }

  const handlePointerDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('a, button, input, select, textarea, [role="menu"]')) {
      return
    }
    triggerRipple(event.clientX, event.clientY)
  }

  const handleVisibilityChange = () => {
    documentHidden = document.hidden
  }

  const handleMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches
    if (reducedMotion) {
      drawFrame(ctx, false)
    }
  }

  resize()
  animationFrameId = window.requestAnimationFrame(loop)

  window.addEventListener('resize', resize, { passive: true })
  window.addEventListener('pointermove', handlePointerMove, { passive: true })
  document.addEventListener('pointerleave', handlePointerLeave)
  window.addEventListener('pointerdown', handlePointerDown, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)
  motionQuery.addEventListener('change', handleMotionChange)

  watch(resolvedTheme, () => {
    drawFrame(ctx, false)
  })

  onBeforeUnmount(() => {
    window.cancelAnimationFrame(animationFrameId)
    window.removeEventListener('resize', resize)
    window.removeEventListener('pointermove', handlePointerMove)
    document.removeEventListener('pointerleave', handlePointerLeave)
    window.removeEventListener('pointerdown', handlePointerDown)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    motionQuery.removeEventListener('change', handleMotionChange)
  })
})
</script>
