<template>
  <div v-show="length > 0" class="content-map" @pointerleave="pointerLeave" @focusout="focusOut">
    <div ref="rail" class="map-rail" tabindex="0" role="slider"
    aria-label="内容地图" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100"
    :aria-valuenow="progress" :aria-valuetext="progress + '% ' + (tip?.title || '')"
    @pointermove="move" @pointerdown="down" @lostpointercapture="dragging=false"
    @keydown="key" @wheel.stop.prevent="wheel">
    <div class="map-track">
      <i v-for="mark in marks" :key="mark.y" :class="['map-' + mark.kind,{'map-visited':visited?.has(mark.node.dataset.outlineId),'map-current-match':mark.node===activeMatch}]"
        :style="{top: mark.y + 'px', height: mark.height + 'px'}"></i>
      <i v-if="activeY!=null" class="active-result" :style="{top:activeY+'px'}"/>
      <span class="map-window" :style="{height: windowSize+'%', top: progress*(100-windowSize)/100+'%'}"></span>
    </div>
    </div>
    <div class="map-pop" v-if="tip" :class="{magnified:nearby.length,above:tipPosition.bottom!=null}" :style="tipPosition"
      @keydown.esc.stop="leave(); rail.focus()" @wheel.stop.prevent="browse">
      <div v-if="nearby.length" class="map-lens" role="group" aria-label="附近内容">
        <button v-for="item in nearby" :key="item.index" :aria-current="item.index===tip.index ? 'location' : undefined"
          @pointerenter="!dragging && show(item,true)" @focus="show(item,true)" @click="jumpTo(item,$event)"
          @keydown.space.stop @keydown.up.prevent.stop="focusStep(-1)" @keydown.down.prevent.stop="focusStep(1)">
          <i :class="'lens-'+item.kind"></i><span>{{labels[item.kind]}}</span>
          <strong>{{caption(item)}}</strong><small>{{item.line+1}}</small>
        </button>
      </div>
      <div class="map-detail">
        <small>{{ tip.label }}　·　第 {{ tip.line+1 }} 行</small>
        <strong v-if="!nearby.length">{{ tip.title }}</strong>
        <img v-if="tip.image" :src="tip.image" alt="" />
        <div v-else-if="tip.detail" :class="{mono: tip.kind==='code'}">{{ tip.detail }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, shallowRef, watch, nextTick } from 'vue'

const props = defineProps({ root: Object, progress: Number, matches: Map, bookmarks: Map, activeMatch:Object,visited:Set })
const emit = defineEmits(['jump','filter','previewImage'])
const rail = ref(null), marks = shallowRef([]), tip = shallowRef(null)
const windowSize = ref(100), length = ref(0), tipPosition = ref({}), dragging = ref(false)
let active, height = 0, candidates = null
const nearby = shallowRef([])
let targets=[]
const activeY=computed(()=>{
  // Use the indexed position even when several matches share one pixel.
  if(!props.activeMatch || !marks.value.length)return null
  return targets.find(mark=>mark.node===props.activeMatch)?.y
})
const labels = { heading:'标题', image:'图片', code:'代码', chart:'Mermaid', table:'表格', task:'任务', match:'搜索命中', bookmark:'阅读标记' }

function kindOf(node) {
  if (props.matches?.has(node)) return 'match'
  if (node.hasAttribute('data-reading-mark')) return 'bookmark'
  if (node.matches('h1,h2,h3,h4,h5,h6')) return 'heading'
  if (node.classList.contains('mermaid-source')) return 'chart'
  if (node.classList.contains('code-block-wrapper')) return 'code'
  if (node.tagName === 'TABLE' || node.classList.contains('preview-table')) return 'table'
  if (node.querySelector('img')) return 'image'
  if (node.querySelector('input[type=checkbox]')) return 'task'
}

// Rebuild the candidate list on document/search changes only. A late image,
// zoom or diagram resize just needs to reposition the existing markers.
function scan(el) {
  // In a sparse search avoid running kindOf (including two subtree queries)
  // against every ordinary paragraph. Dense matches are already in page order.
  if (props.matches?.size > el.childElementCount / 3)
    return Array.from(el.children, node => ({ node, kind:kindOf(node) }))
  const nodes = el.querySelectorAll(
    ':scope > :is(h1,h2,h3,h4,h5,h6,table,.preview-table,.code-block-wrapper,[data-reading-mark]), ' +
    ':scope > :has(img,input[type=checkbox])'
  )
  const candidates = Array.from(nodes, node => ({ node, kind:kindOf(node) }))
  if (props.matches?.size) {
    const seen = new Set(nodes)
    for (const node of props.matches.keys()) {
      if (!seen.has(node) && node.parentElement===el) candidates.push({node,kind:'match'})
    }
    candidates.sort((a,b)=>Number(a.node.dataset.offset)-Number(b.node.dataset.offset))
  }
  return candidates
}

function layout() {
  const el = props.root
  if (!el) return
  length.value = Math.max(0, el.scrollHeight - el.clientHeight)
  height = el.clientHeight - 20
  windowSize.value = Math.min(100, Math.max(2, 100 * el.clientHeight / Math.max(el.scrollHeight, 1)))
  targets=[]
  if (!length.value || height <= 0) { marks.value = []; leave(); return }
  const scale = height / el.scrollHeight
  const origin = el.getBoundingClientRect().top - el.scrollTop
  const bins = new Map()
  let heading = ''
  // Keep the number of rendered marks bounded by the rail's pixel height.
  candidates ||= scan(el)
  for (const { node, kind } of candidates) {
    if (!kind || node.hasAttribute('data-section-hidden')) continue
    if (node.dataset.outlineId) heading = node.textContent
    const rect = node.getBoundingClientRect()
    const y = Math.round((rect.top - origin) * scale)
    const h = ['chart','image','code','table'].includes(kind) ? Math.max(5, Math.min(rect.height*scale, 15)) : 3
    const mark={ y, height:h, node, kind, heading, line:Number(node.dataset.sourceLine), index:targets.length }
    targets.push(mark)
    if (!bins.has(y) || (kind !== 'heading' && bins.get(y).kind!=='bookmark')) bins.set(y,mark)
  }
  marks.value = Array.from(bins.values())
  if (active) show(targets.find(m=>m.node===active.node))
}

watch([() => props.root, () => props.matches, () => props.bookmarks], ([el], _, cleanup) => {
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
      } else if (record.target !== el && !record.target.matches('.code-block-wrapper,.mermaid-wrapper,.mermaid-chart,.heading-fold')) {
        continue
      }
      schedule()
    }
  })
  changes.observe(el, { childList:true, subtree:true, attributes:true, attributeFilter:['class','style','aria-expanded'] })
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

function caption(mark) {
  const node=mark.node
  if (mark.kind==='code') return (node.dataset.lang || 'text')+' · '+(mark.heading || '文档开头')
  if (mark.kind==='image') return node.querySelector('img')?.alt || mark.heading || '图片'
  if (mark.kind==='heading' || mark.kind==='chart') return mark.heading || '文档开头'
  return node.textContent.trim().slice(0,65) || mark.heading || '文档开头'
}
function show(mark,keepLens=false) {
  if (!mark) return leave()
  if (mark === active) return
  active = mark
  const { node, kind, heading } = mark
  const title = heading || '文档开头'
  let detail = '', image = ''
  if (kind === 'image') {
    const img = node.querySelector('img')
    image = img.getAttribute('src')
    if (!image && img.dataset.local) {
      img.addEventListener('load', () => {
        if (active===mark && tip.value) tip.value={ ...tip.value, image:img.src }
      }, {once:true})
      emit('previewImage',img)
    }
    detail = img.alt
  } else if (kind === 'chart' && node.querySelector('.mermaid-chart svg')) {
    const svg = node.querySelector('.mermaid-chart svg')
    image = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  } else if (kind === 'heading') {
    detail = node.nextElementSibling?.textContent.slice(0,130) || ''
  } else if (kind === 'table') {
    detail = Array.from(node.querySelectorAll('th')).map(th => th.textContent).join('  ·  ').slice(0,140)
  } else detail = (node.querySelector('code') || node).textContent.slice(0,180)
  tip.value = { ...mark, label:labels[kind]+(props.visited?.has(node.dataset.outlineId)?' · 已浏览':''), title, detail, image }
  if (!keepLens) {
    // A rail pixel can represent many distinct blocks. Magnify neighbours
    // without turning every block into a DOM element in the rail itself.
    const dense=[targets[mark.index-1],targets[mark.index+1]].some(m=>m && Math.abs(m.y-mark.y)<15)
    const start=Math.max(0,Math.min(mark.index-2,targets.length-5))
    nearby.value=dense && !dragging.value ? targets.slice(start,start+5) : []
    if (nearby.value.length) {
      // Align the selected row with the pointer even at the bottom of the rail.
      // Anchoring the list keeps it still as the preview changes height.
      const row=mark.index-start, count=nearby.value.length
      const top=mark.y-23-row*30
      const bottom=height-mark.y-23-(count-row-1)*30
      tipPosition.value=bottom<130 && mark.y>height/2
        ? {bottom:Math.max(0,bottom)+'px'} : {top:Math.max(0,top)+'px'}
    } else tipPosition.value={top:Math.max(0,Math.min(mark.y-64,height-183))+'px'}
  }
}
function leave() {
  active = tip.value = null
  nearby.value=[]
}
function pointerLeave(e) {
  if (e.pointerType!=='mouse' || !e.currentTarget.querySelector('button:focus')) leave()
}
function focusOut(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) leave()
}
function jumpTo(mark,event) {
  if (event.shiftKey && !['heading','match','bookmark'].includes(mark.kind)) emit('filter',mark.kind)
  else emit('jump',mark.node)
  leave()
}
function browse(e) {
  if (active && e.deltaY) show(targets[active.index+Math.sign(e.deltaY)] || active)
}
function focusStep(by) {
  if (!active) return
  const next=targets[active.index+by]
  if (!next) return
  show(next)
  nextTick(()=> (rail.value?.parentElement.querySelector('button[aria-current]') || rail.value)?.focus({preventScroll:true}))
}
function locate(e) {
  const y = Math.max(0, Math.min(height, e.clientY - rail.value.getBoundingClientRect().top))
  let nearest, distance = 10
  for (const mark of marks.value) {
    const d = Math.max(0, mark.y - y, y - mark.y - mark.height)
    if (d <= distance) { nearest = mark; distance = d }
  }
  // The last few blocks can round to a pixel below the visible track.
  if (y>=height-3 && targets.at(-1)?.y>=height-4) nearest=targets.at(-1)
  else if (y<=3 && targets[0]?.y<=4) nearest=targets[0]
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
  if (e.shiftKey && active && !['heading','match','bookmark'].includes(active.kind)) {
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
  if (e.key === 'Escape') { e.stopPropagation(); leave(); props.root.focus(); return }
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
  const mark = active ? targets[active.index+(down?1:-1)] :
    down ? targets.find(m => m.y > pos) : targets.findLast(m => m.y < pos)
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
.map-rail{position:absolute;inset:0}
.map-rail:focus-visible {outline:2px solid var(--accent-line);border-radius:5px}
.map-track {position:absolute;inset:0 2px;border-radius:4px;background:color-mix(in srgb,var(--text-primary) 4%,transparent);overflow:hidden}
.map-track i {position:absolute;right:2px;width:9px;border-radius:1.5px;background:var(--accent-line)}
.map-track .map-heading {width:11px;background:var(--text-secondary)}
.map-track .map-code {width:6px;background:var(--accent-indigo)}
.map-track .map-image {width:7px;background:var(--success);border-radius:5px}
.map-track .map-chart {background:var(--success)}
.map-track .map-table {background:repeating-linear-gradient(var(--warning) 0 2px,transparent 2px 3px)}
.map-track .map-task,.map-track .map-match {background:var(--warning);width:6px}
.map-window {position:absolute;left:0;right:0;pointer-events:none;background:var(--reading-tint);border-inline-start:2px solid var(--reading-accent);border-radius:3px}
.map-track i:not(.map-bookmark){opacity:.45;transition:opacity .15s}
.content-map:is(:hover,:focus-within) .map-track i{opacity:1}
.map-track .map-bookmark,.map-lens .lens-bookmark{width:12px;min-height:5px;background:var(--reading-accent)}
.map-track i.map-visited{border-left:3px solid var(--success);background:var(--success);opacity:.85}
.map-track i.map-match{width:10px;opacity:.9}
.map-track i.active-result{z-index:2;right:0;width:100%;height:6px;background:var(--reading-accent);opacity:1;pointer-events:none}
.map-pop {
  animation:peek .14s ease-out;
  position:absolute;right:25px;width:min(276px,68vw);background:var(--menu-bg);color:var(--text-primary);
  box-shadow:var(--dialog-shadow);border:1px solid var(--border-color-strong);border-radius:10px;
  padding:12px 14px;pointer-events:none;font:13px/1.55 var(--font-family-ui);max-height:100%;overflow:hidden;
}
.map-pop small {font-size:12px;color:var(--text-muted)}
.map-pop strong {display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;margin:3px 0}
.map-detail div {display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;color:var(--text-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.map-pop .mono {font-family:Consolas,monospace}
.map-pop img {max-height:98px;max-width:100%;display:block;margin:5px auto 0;object-fit:contain}
.map-pop.magnified{pointer-events:auto;overflow:visible;cursor:default;padding:7px;width:min(314px,68vw);touch-action:auto}
.magnified::after{content:'';position:absolute;left:100%;width:12px;top:-2px;bottom:-2px}
.map-lens{max-height:min(150px,35vh);overflow:auto;overscroll-behavior:contain}
.map-lens button{display:grid;align-items:center;grid-template-columns:5px 3.8em minmax(0,1fr) auto;text-align:left;
  width:100%;height:30px;gap:7px;padding:0 7px;border-radius:6px;font-size:12px;color:var(--text-secondary)}
.map-lens button[aria-current],.map-lens button:hover{background:var(--reading-tint);color:var(--reading-accent)}
.map-lens button[aria-current] strong{font-weight:650}
.map-lens button strong{font-weight:400;font-size:13px;margin:0}
.map-lens button small{color:inherit;font-variant-numeric:tabular-nums}
.map-lens i{width:4px;height:12px;border-radius:3px;background:var(--text-muted)}
.map-lens .lens-code{background:var(--accent-indigo)}
.map-lens :is(.lens-image,.lens-chart){background:var(--success)}
.map-lens :is(.lens-task,.lens-table,.lens-match){background:var(--warning)}
.magnified .map-detail{border-top:1px solid var(--border-color);margin:6px 4px 0;padding:7px 4px 4px}
.magnified.above{display:flex;flex-direction:column-reverse}
.magnified.above .map-detail{border-top:none;border-bottom:1px solid var(--border-color);margin:0 4px 6px;padding:4px 4px 7px}
.magnified .map-detail div{-webkit-line-clamp:3}
.magnified img{max-height:74px}
@media(max-height:460px){.magnified .map-detail{display:none}}
@keyframes peek{from{opacity:0;transform:translateX(5px)}}
</style>
