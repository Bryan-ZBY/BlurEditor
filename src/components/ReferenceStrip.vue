<template>
  <aside class="reference-strip" aria-label="对读参照区" @keydown.esc.stop="$emit('close')">
    <div class="bar">
      <BookOpenCheck :size="16" />
      <strong>对读</strong>
      <span>{{ section }}</span>
      <button data-tip="上一段" aria-label="上一段参照" :disabled="index===0" @click="step(-1)"><ChevronUp/></button>
      <button data-tip="下一段" aria-label="下一段参照" :disabled="index===model.blocks.length-1" @click="step(1)"><ChevronDown/></button>
      <button data-tip="转到这段原文" @click="$emit('jump',block.line)">第 {{ block.line+1 }} 行 <ArrowUpRight/></button>
      <button data-tip="与正在阅读的内容交换" @click="$emit('swap',block.line)"><ArrowDownUp/>交换</button>
      <button data-tip="关闭对读  Esc" aria-label="关闭对读" @click="$emit('close')"><X/></button>
    </div>
    <div ref="body" class="text custom-scrollbar" tabindex="0">
      <ReadBlock :blocks="[block]" :entry="entry" :theme="theme"/>
    </div>
  </aside>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowDownUp, ArrowUpRight, BookOpenCheck, ChevronDown, ChevronUp, X } from '@lucide/vue'
import ReadBlock from './ReadBlock.vue'
const props=defineProps({model:Object,index:Number,entry:Object,theme:String})
const emit=defineEmits(['close','swap','jump','move'])
const body=ref(null)
const block=computed(()=>props.model.blocks[props.index])
const section=computed(()=>props.model.headings.findLast(h=>h.line<=block.value.line)?.text || '文档开头')
function step(delta) {
  emit('move',props.index+delta)
}
watch(block,()=>{ body.value.scrollTop=0 })
</script>
<style scoped>
.reference-strip{display:flex;flex-direction:column;resize:vertical;overflow:hidden;height:clamp(124px,23vh,300px);max-height:45%;min-height:92px;flex:none;
  border-bottom:2px solid var(--accent-line);background:var(--preview-bg);color:var(--text-primary)}
.bar,button{display:flex;gap:5px;align-items:center;white-space:nowrap}
.bar{font:12px/1.5 var(--font-family-ui);padding:4px 12px;color:var(--reading-accent);background:var(--reading-tint)}
.bar span{margin-left:6px;flex:1;overflow:hidden;text-overflow:ellipsis;color:var(--text-secondary)}
button{padding:5px 7px;border-radius:6px}
button svg{width:14px;height:14px}
button:hover:not(:disabled){background:var(--hover-bg-strong)}
button:disabled{opacity:.35}
.text{flex:1;overflow:auto;padding:10px max(22px,(100% - min(54em,var(--reading-width,80%))) / 2);user-select:text}
@container editor (max-width:440px){.bar{gap:1px;padding:4px}.bar>svg,.bar strong{display:none}}
</style>
