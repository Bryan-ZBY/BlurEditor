<template>
  <Teleport to="body">
    <aside v-if="card" class="fold-preview" role="tooltip" :style="card.position">
      <strong>{{card.title}}</strong>
      <div>{{card.text}}</div>
      <small>{{card.info}}</small>
    </aside>
  </Teleport>
</template>

<script setup>
import { shallowRef, watch } from 'vue'
import { blockSummary, kinds } from '../services/reading.js'
const props = defineProps({root:Object, model:Object})
const card = shallowRef(null)

watch([()=>props.root,()=>props.model], ([root,model],_,cleanup)=>{
  if (!root) return
  let timer, active
  function hide() {
    clearTimeout(timer)
    active = card.value = null
  }
  function enter(e) {
    if (e.pointerType==='touch' || e.buttons || e.target.closest('a,button:not(.heading-fold)')) return
    const node = e.target.closest('[data-outline-id]')
    if (!node?.querySelector(':scope > .heading-fold[aria-expanded=false]') || node===active) return
    hide()
    active = node
    timer = setTimeout(()=>{
      if (!node.matches(':hover') || !node.querySelector('.heading-fold[aria-expanded=false]')) return
      const h = model.headings.find(item=>item.id===node.dataset.outlineId)
      if (!h) return
      const counts = new Map()
      let text = '', total = 0
      for (const block of model.blocks) {
        if (block.line<=h.line) continue
        if (block.line>=h.end) break
        total++
        if (block.token.type==='heading') counts.set('小节',(counts.get('小节')||0)+1)
        else if (!text) text = blockSummary(block)
        for (const type of block.kinds) counts.set(kinds[type],(counts.get(kinds[type])||0)+1)
      }
      const r=node.getBoundingClientRect()
      const position={left:Math.max(8,Math.min(innerWidth-346,r.left))+'px'}
      if (innerHeight-r.bottom>170) position.top=r.bottom+5+'px'
      else position.bottom=innerHeight-r.top+5+'px'
      const info=[total+' 个内容块',...Array.from(counts,([name,n])=>name+' '+n)].join(' · ')
      card.value={title:h.text,text,info,position}
    },350)
  }
  const stop = new AbortController()
  const options = {signal:stop.signal}
  root.addEventListener('pointerover',enter,options)
  root.addEventListener('pointerout',e=>{
    const heading = e.target.closest('[data-outline-id]')
    if (!heading?.contains(e.relatedTarget) || e.relatedTarget?.closest?.('a')) hide()
  },options)
  root.addEventListener('scroll',hide,options)
  window.addEventListener('pointerdown',hide,{...options,capture:true})
  window.addEventListener('keydown',hide,{...options,capture:true})
  window.addEventListener('resize',hide,options)
  window.addEventListener('blur',hide,options)
  cleanup(()=>{hide();stop.abort()})
},{immediate:true})
</script>

<style scoped>
.fold-preview {position:fixed;z-index:1200;pointer-events:none;width:min(338px,calc(100vw - 16px));border-radius:10px;
  background:var(--menu-bg);color:var(--text-primary);border:1px solid var(--border-color);box-shadow:var(--overlay-shadow);
  padding:12px 15px;font:13px/1.6 var(--font-family-ui)}
strong,small {display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
div {margin:5px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;color:var(--text-secondary)}
small {font-size:12px;color:var(--reading-accent)}
</style>
