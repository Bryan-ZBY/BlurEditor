<template>
  <Teleport to="body">
    <aside v-if="card" :id="tooltipId" ref="panel" class="link-hover" :class="[card.kind, { large }]" role="tooltip">
      <header>
        <component :is="icons[card.kind]" :size="16"/>
        <strong>{{ card.title }}</strong>
        <span v-if="card.info">{{ card.info }}</span>
      </header>
      <img v-if="card.url" :src="card.url" :alt="card.title" @load="imageSize" @error="failedImage" />
      <div v-else-if="card.rows" class="markdown-preview">
        <div class="hljs" :style="{ '--gutter': String(card.rows.at(-1).line).length+'ch' }">
          <div v-for="row in visibleLines" :key="row.line" class="snippet-line" :class="{target:row.active}">
            <span>{{ row.line }}</span><code v-html="row.html"></code>
          </div>
        </div>
      </div>
      <p v-else>{{ card.text }}</p>
      <footer v-if="card.kind!=='error'"><kbd>Ctrl</kbd>{{ large ? '松开还原' : '按住放大' }}</footer>
    </aside>
  </Teleport>
</template>

<script setup>
import { computed, ref, shallowRef, watch, useId, nextTick } from 'vue'
import { FileCode2, FileText, Image as Picture, ListTree, CircleAlert } from '@lucide/vue'
import { previewFor } from '../services/hoverPreview.js'

const props = defineProps({ root:Object, outline:Object, model:Object, doc:Object, catalog:Object })
const tooltipId = useId()
const icons = { source:FileCode2, document:FileText, section:ListTree, image:Picture, error:CircleAlert }
const card = shallowRef(null), panel = ref(null), large = ref(false)
const visibleLines = computed(() => {
  const {rows, at} = card.value
  const start = Math.max(0, Math.min(at-2, rows.length-5))
  return large.value ? rows : rows.slice(start, start+5)
})
let active, timer, objectUrl, title

function hide() {
  clearTimeout(timer)
  if (active?.getAttribute('aria-describedby') === tooltipId) active.removeAttribute('aria-describedby')
  if (title && active && !active.title) active.title = title
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  active = objectUrl = title = card.value = null
}

function place() {
  if (!panel.value || !active) return
  const r = active.getBoundingClientRect()
  const {width, height} = panel.value.getBoundingClientRect()
  let x = r.left, y = r.bottom + 8
  if (props.outline?.contains(active)) {
    x = r.left > innerWidth/2 ? r.left-width-12 : r.right+12
    y = r.top-6
  } else if (y + height > innerHeight-8 && r.top > innerHeight-r.bottom) y = r.top-height-8
  panel.value.style.left = Math.max(8, Math.min(x, innerWidth-width-8))+'px'
  panel.value.style.top = Math.max(8, Math.min(y, innerHeight-height-8))+'px'
}

function imageSize(event) {
  const img=event.target
  if (card.value) card.value={...card.value, info:img.naturalWidth+' × '+img.naturalHeight}
  nextTick(place)
}
function failedImage() {
  card.value={kind:'error', title:'图片不可用', text:'请检查图片格式和文件权限。'}
  nextTick(place)
}

function enter(event) {
  if (event.pointerType==='touch' || event.buttons || event.target.closest('button,.mermaid-chart')) return
  const node = event.currentTarget === props.outline
    ? event.target.closest('.outline-item')
    : event.target.closest('a') || event.target.closest('img[src]')
  if (!node || node === active || (event.type==='focusin' && !node.matches(':focus-visible'))) return
  hide()
  active = node
  large.value = event.ctrlKey
  if (node.dataset.sourceLink && node.title) {
    title = node.title
    node.removeAttribute('title')
  }
  const request = timer = setTimeout(async () => {
    let data
    try {
      data = await previewFor(node, props.doc, props.model, props.catalog)
    } catch (error) {
      data = {kind:'error', title:'引用不可用', text:error.name === 'NotFoundError'
        ? '找不到目标文件，请检查相对路径。' : error.message || String(error)}
    }
    if (request !== timer || active !== node || !node.isConnected || !data) return
    if (data.blob) data.url = objectUrl = URL.createObjectURL(data.blob)
    card.value = data
    if (!node.hasAttribute('aria-describedby')) node.setAttribute('aria-describedby', tooltipId)
    nextTick(place)
  }, 320)
}
function leave(event) {
  const next = event.relatedTarget
  if (!(next instanceof Element) || !active?.contains(next) || next.closest('button')) hide()
}
function key(event) {
  if (!active) return
  if (event.key==='Control') {
    large.value = event.type==='keydown'
    nextTick(place)
  } else if (event.type==='keydown') {
    if (card.value && event.key==='Escape') event.stopPropagation()
    hide()
  }
}

watch([()=>props.root,()=>props.outline,()=>props.model,()=>props.doc], ([root, outline],_,cleanup)=>{
  const controller=new AbortController()
  const options={signal:controller.signal}
  for (const el of [root,outline]) {
    if (!el) continue
    for (const type of ['pointerover','focusin']) el.addEventListener(type,enter,options)
    for (const type of ['pointerout','focusout']) el.addEventListener(type,leave,options)
    el.addEventListener('scroll',hide,{...options,capture:true})
  }
  for (const type of ['blur','resize','pointerdown']) window.addEventListener(type,hide,{...options,capture:true})
  for (const type of ['keydown','keyup']) window.addEventListener(type,key,{...options,capture:true})
  cleanup(()=>{ controller.abort(); hide() })
},{immediate:true})
</script>

<style scoped>
.link-hover {position:fixed;z-index:1200;pointer-events:none;box-sizing:border-box;overflow:hidden;
  width:min(370px,calc(100vw - 16px));max-height:calc(100vh - 16px);padding:13px 15px;border-radius:12px;
  background:var(--menu-bg);color:var(--text-primary);border:1px solid var(--border-color);
  box-shadow:var(--overlay-shadow);font:13px/1.6 var(--font-family-ui)}
.source {width:min(490px,calc(100vw - 16px))}
.large {width:min(690px,calc(100vw - 16px));font-size:15px}
header,footer {display:flex;align-items:center;gap:8px}
header svg {color:var(--reading-accent);flex:none}
strong {white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
header span {margin-left:auto;white-space:nowrap;color:var(--text-secondary);font-variant-numeric:tabular-nums}
p {margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;
  -webkit-line-clamp:5;overflow:hidden;color:var(--text-secondary)}
.large p {-webkit-line-clamp:14}
footer {margin-top:10px;font-size:12px;color:var(--text-secondary);gap:6px}
kbd {border:1px solid var(--border-color-strong);border-radius:4px;padding:0 5px;font:inherit}
img {display:block;margin:10px auto 0;max-width:100%;max-height:min(220px,45vh);object-fit:contain;border-radius:6px}
.large img {max-height:65vh;width:100%}
.markdown-preview {margin-top:9px}
.hljs {background:var(--code-bg);color:var(--code-fg);border-radius:7px;
  padding:7px 0;overflow:hidden;font:13px/1.7 var(--code-font)}
.large .hljs {font-size:15px}
.snippet-line {display:flex;align-items:baseline;gap:12px;padding:0 12px}
.snippet-line>span {flex:none;color:var(--code-muted);min-width:max(3ch,var(--gutter));text-align:right;user-select:none}
.snippet-line.target {background:color-mix(in srgb,var(--code-name) 14%,transparent);box-shadow:inset 3px 0 var(--code-name)}
.target>span {color:var(--code-name)}
.snippet-line code {font:inherit;color:inherit;background:none;padding:0;margin:0;white-space:pre;overflow:hidden;text-overflow:ellipsis;tab-size:4}
</style>
