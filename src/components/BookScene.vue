<template>
  <span class="book-scene" aria-hidden="true" @pointermove="move" @pointerleave="reset" @pointercancel="reset">
    <canvas ref="canvas"></canvas>
    <i></i><i></i><i></i>
  </span>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { drawBook, width, height, bleed } from '../services/book.js'

const props = defineProps({ page: { type: Number, default: 0 }, theme: String })
const canvas = ref(null)
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
let ctx, frame, last, start, direction = 0
let x = 0, y = 0, targetX = 0, targetY = 0

function request() {
  if (!frame && ctx) frame = requestAnimationFrame(render)
}
function render(now) {
  frame = 0
  const step = 1 - Math.exp(-Math.min(40, now - (last ?? now - 16)) / 75)
  last = now
  x += (targetX - x) * step
  y += (targetY - y) * step
  const t = direction ? Math.min(1, (now - start) / 390) : 0
  if (t >= 1) direction = 0
  drawBook(ctx, props.page, x, y, direction * (.5 - .5 * Math.cos(Math.PI * t)), props.theme)
  if (direction || Math.abs(x - targetX) + Math.abs(y - targetY) > .004) request()
  else last = null
}
function move(event) {
  if (motion.matches || event.pointerType === 'touch') return
  const box = event.currentTarget.getBoundingClientRect()
  targetX = 2 * (event.clientX - box.left) / box.width - 1
  targetY = 1 - 2 * (event.clientY - box.top) / box.height
  request()
}
function reset() {
  targetX = targetY = 0
  if (motion.matches) x = y = direction = 0
  request()
}
watch(() => props.theme, request)
watch(() => props.page, (page, before) => {
  start = performance.now()
  direction = motion.matches ? 0 : Math.sign(page - before)
  request()
})
onMounted(() => {
  const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
  canvas.value.width = width * ratio
  canvas.value.height = (height + bleed * 2) * ratio
  ctx = canvas.value.getContext('2d')
  ctx?.scale(ratio, ratio)
  ctx?.translate(0, bleed)
  motion.addEventListener('change', reset)
  request()
})
onBeforeUnmount(() => {
  motion.removeEventListener('change', reset)
  cancelAnimationFrame(frame)
})
</script>

<style scoped>
.book-scene{position:relative;display:block;aspect-ratio:336/218;isolation:isolate;user-select:none}
canvas{position:absolute;left:0;top:50%;transform:translateY(-50%);width:100%;height:auto;pointer-events:none}
.book-scene::before,.book-scene::after{content:'';position:absolute;z-index:-1;pointer-events:none}
.book-scene::before{inset:-19%;background:radial-gradient(ellipse closest-side,#867aff38,transparent)}
.book-scene::after{inset:25% -2% 20%;border:1px solid #9690ff45;border-radius:50%;transform:rotate(-16deg)}
i{position:absolute;top:19%;left:6%;width:13px;aspect-ratio:1;background:#afa4ff;clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)}
i+i{top:71%;left:93%;width:18px;background:#ffb95e}
i:last-child{left:81%;top:8%;width:10px}
</style>
