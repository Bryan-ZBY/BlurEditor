<template>
  <div v-show="length > 0" ref="rail" class="content-map" tabindex="0" role="slider"
    aria-label="内容地图" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100"
    :aria-valuenow="progress" :aria-valuetext="progress + '% ' + (tip?.title || '')"
    @pointermove="move" @pointerdown="down" @lostpointercapture="dragging=false"
    @pointerleave="leave" @keydown="key" @blur="leave" @wheel.stop.prevent="wheel">
    <div class="map-track">
      <i v-for="mark in marks" :key="mark.y" :class="'map-' + mark.kind"
        :style="{top: mark.y + 'px', height: mark.height + 'px'}"></i>
      <span class="map-window" :style="{height: windowSize+'%', top: progress*(100-windowSize)/100+'%'}"></span>
    </div>
    <div class="map-pop" v-if="tip" :style="{top: tipTop+'px'}">
      <small>{{ tip.label }}　·　第 {{ tip.line+1 }} 行</small>
      <strong>{{ tip.title }}</strong>
      <img v-if="tip.image" :src="tip.image" alt="" />
      <div v-else-if="tip.detail" :class="{mono: tip.kind==='code'}">{{ tip.detail }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, shallowRef, watch } from 'vue'

const props = defineProps({ root: Object, progress: Number })
const emit = defineEmits(['jump','filter'])
const rail = ref(null), marks = shallowRef([]), tip = shallowRef(null)
const windowSize = ref(100), length = ref(0), tipTop = ref(0), dragging = ref(false)
let active, height = 0, candidates = null
const labels = { heading:'标题', image:'图片', code:'代码', chart:'Mermaid', table:'表格', task:'任务', match:'搜索命中' }

function kindOf(node) {
  if (node.querySelector('.preview-search-mark')) return 'match'
  if (node.matches('h1,h2,h3,h4,h5,h6')) return 'heading'
  if (node.classList.contains('mermaid-source')) return 'chart'
  if (node.classList.contains('code-block-wrapper')) return 'code'
  if (node.tagName === 'TABLE') return 'table'
  if (node.querySelector('img')) return 'image'
  if (node.querySelector('input[type=checkbox]')) return 'task'
}

// Rebuild the candidate list on document/search changes only. A late image,
// zoom or diagram resize just needs to reposition the existing markers.
function scan(el) {
  const nodes = el.querySelectorAll(
    ':scope > :is(h1,h2,h3,h4,h5,h6,table,.code-block-wrapper), ' +
    ':scope > :has(img,input[type=checkbox],.preview-search-mark)'
  )
  return Array.from(nodes, node => ({ node, kind: kindOf(node) }))
}

function layout() {
  const el = props.root
  if (!el) return
  length.value = Math.max(0, el.scrollHeight - el.clientHeight)
  height = el.clientHeight - 20
  windowSize.value = Math.min(100, Math.max(2, 100 * el.clientHeight / Math.max(el.scrollHeight, 1)))
  if (!length.value || height <= 0) { marks.value = []; return }
  const scale = height / el.scrollHeight
  const origin = el.getBoundingClientRect().top - el.scrollTop
  const bins = new Map()
  let heading = ''
  // Keep the number of rendered marks bounded by the rail's pixel height.
  candidates ||= scan(el)
  for (const { node, kind } of candidates) {
    if (!kind) continue
    if (node.dataset.outlineId) heading = node.textContent
    const rect = node.getBoundingClientRect()
    const y = Math.round((rect.top - origin) * scale)
    const h = ['chart','image','code','table'].includes(kind) ? Math.max(5, Math.min(rect.height*scale, 15)) : 3
    if (!bins.has(y) || kind !== 'heading')
      bins.set(y, { y, height:h, node, kind, heading, line:Number(node.dataset.sourceLine) })
  }
  marks.value = Array.from(bins.values())
  leave()
}

watch(() => props.root, (el, _, cleanup) => {
  candidates = null
  if (!el) return
  let frame
  const schedule = () => { frame ||= requestAnimationFrame(() => { frame = null; layout() }) }
  const resize = new ResizeObserver(schedule)
  resize.observe(el)
  const changes = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') {
        if (record.target === el || !record.target.closest('.mermaid-wrapper')) candidates = null
      } else if (record.target !== el && !record.target.matches('.code-block-wrapper,.mermaid-wrapper,.mermaid-chart')) {
        continue
      }
      schedule()
    }
  })
  changes.observe(el, { childList:true, subtree:true, attributes:true, attributeFilter:['class','style'] })
  el.addEventListener('load', schedule, true)
  schedule()
  cleanup(() => {
    resize.disconnect()
    candidates = null
    changes.disconnect()
    el.removeEventListener('load', schedule, true)
    cancelAnimationFrame(frame)
  })
}, { immediate:true })

function show(mark) {
  if (!mark) return leave()
  if (mark === active) return
  active = mark
  const { node, kind, heading } = mark
  const title = heading || '文档开头'
  let detail = '', image = ''
  if (kind === 'image') {
    const img = node.querySelector('img')
    image = img.getAttribute('src')
    detail = img.alt
  } else if (kind === 'chart' && node.querySelector('.mermaid-chart svg')) {
    const svg = node.querySelector('.mermaid-chart svg')
    image = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  } else if (kind === 'heading') {
    detail = node.nextElementSibling?.textContent.slice(0,130) || ''
  } else if (kind === 'table') {
    detail = Array.from(node.querySelectorAll('th')).map(th => th.textContent).join('  ·  ').slice(0,140)
  } else detail = (node.querySelector('code') || node).textContent.slice(0,180)
  tip.value = { ...mark, label:labels[kind], title, detail, image }
  tipTop.value = Math.max(0, Math.min(mark.y - 64, height - 183))
}
function leave() {
  active = tip.value = null
}
function locate(e) {
  const y = Math.max(0, Math.min(height, e.clientY - rail.value.getBoundingClientRect().top))
  let nearest, distance = 10
  for (const mark of marks.value) {
    const d = Math.max(0, mark.y - y, y - mark.y - mark.height)
    if (d <= distance) { nearest = mark; distance = d }
  }
  show(nearest)
  return y / height
}
function move(e) {
  const ratio = locate(e)
  if (dragging.value) props.root.scrollTop = ratio * length.value
}
function down(e) {
  if (e.button !== 0 || !height) return
  rail.value.focus({ preventScroll:true })
  const ratio = locate(e)
  if (e.shiftKey && active && !['heading','match'].includes(active.kind)) {
    emit('filter', active.kind)
    return
  }
  rail.value.setPointerCapture(e.pointerId)
  dragging.value = true
  emit('jump', active?.node, ratio)
}
function wheel(e) {
  props.root.scrollTop += e.deltaY * (e.deltaMode === 1 ? 18 : 1)
}
function key(e) {
  if (e.key === 'Escape') { leave(); props.root.focus(); return }
  if (!['Home','End','ArrowUp','ArrowDown'].includes(e.key)) return
  e.preventDefault()
  e.stopPropagation()
  if (e.key === 'Home' || e.key === 'End') {
    leave()
    emit('jump', null, e.key === 'End' ? 1 : 0)
    return
  }
  const down = e.key === 'ArrowDown'
  const pos = (props.root.scrollTop + props.root.clientHeight * .18) / props.root.scrollHeight * height
  const mark = active ? marks.value[marks.value.indexOf(active)+(down?1:-1)] :
    down ? marks.value.find(m => m.y > pos) : marks.value.findLast(m => m.y < pos)
  if (mark) {
    show(mark)
    emit('jump', mark.node)
  }
}
</script>

<style scoped>
.content-map {
  position:absolute; top:10px; bottom:10px; right:7px; width:18px; z-index:2;
  cursor:pointer; touch-action:none; user-select:none; outline-offset:1px;
}
.content-map:focus-visible {outline:2px solid var(--accent-line);border-radius:5px}
.map-track {position:absolute;inset:0 2px;border-radius:4px;background:color-mix(in srgb,var(--text-primary) 4%,transparent);overflow:hidden}
.map-track i {position:absolute;right:2px;width:9px;border-radius:1.5px;background:var(--accent-line)}
.map-track .map-heading {width:11px;background:var(--text-secondary)}
.map-track .map-code {width:6px;background:var(--accent-indigo)}
.map-track .map-image {width:7px;background:var(--success);border-radius:5px}
.map-track .map-chart {background:var(--success)}
.map-track .map-table {background:repeating-linear-gradient(var(--warning) 0 2px,transparent 2px 3px)}
.map-track .map-task,.map-track .map-match {background:var(--warning);width:6px}
.map-window {position:absolute;left:0;right:0;pointer-events:none;background:color-mix(in srgb,var(--brand) 20%,transparent);border-inline-start:2px solid var(--brand);border-radius:3px}
.map-pop {
  position:absolute;right:25px;width:min(276px,68vw);background:var(--menu-bg);color:var(--text-primary);
  box-shadow:var(--dialog-shadow);border:1px solid var(--border-color-strong);border-radius:10px;
  padding:12px 14px;pointer-events:none;font:13px/1.55 var(--font-family-ui);max-height:100%;overflow:hidden;
}
.map-pop small {font-size:12px;color:var(--text-muted)}
.map-pop strong {display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;margin:3px 0}
.map-pop div {display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;color:var(--text-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.map-pop .mono {font-family:Consolas,monospace}
.map-pop img {max-height:98px;max-width:100%;display:block;margin:5px auto 0;object-fit:contain}
</style>
