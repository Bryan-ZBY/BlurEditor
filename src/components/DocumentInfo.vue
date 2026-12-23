<template>
  <dialog ref="panel" class="document-info" aria-label="文档信息" @close="$emit('close')" @click.self="panel.close()">
    <div>
      <header><FileText :size="18"/>文档信息<button aria-label="关闭文档信息" @click="panel.close()"><X :size="17"/></button></header>
      <h2>{{doc.name}}</h2>
      <p v-if="doc.entry">{{doc.entry.path}}</p>
      <p>{{model.source.length.toLocaleString()}} 字符 · {{model.source.split('\n').length.toLocaleString()}} 行 · 预计阅读 {{minutes}} 分钟</p>
      <dl><div v-for="(count,label) in counts" :key="label"><dt>{{label}}</dt><dd>{{count}}</dd></div></dl>
      <p>阅读足迹 · 本次打开后已浏览 {{seen}} / {{model.headings.length}} 个标题</p>
      <p>时长按每分钟 400 个非空白字符估算。任务按清单项统计。</p>
    </div>
  </dialog>
</template>
<script setup>
import {ref,onMounted,computed} from 'vue'
import {FileText,X} from '@lucide/vue'
import {markdown} from '../services/structure.js'
const props=defineProps({doc:Object,model:Object,visited:Set})
defineEmits(['close'])
const panel=ref(null)
onMounted(()=>panel.value.showModal())
const minutes=computed(()=>Math.ceil(props.model.source.replace(/\s/g,'').length/400))
const seen=computed(()=>props.model.headings.filter(h=>props.visited.has(h.id)).length)
const counts=computed(()=>{
  const count={'标题':props.model.headings.length,'代码块':0,'图表':0,'表格':0,'图片':0,'未完成任务':0}
  for(const block of props.model.blocks){
    markdown.walkTokens([block.token],t=>{
      if(t.type==='code')count[/^mermaid(?:\s|$)/i.test(t.lang)?'图表':'代码块']++
      if(t.type==='image')count.图片++
      if(t.type==='table')count.表格++
      if(t.type==='list_item' && t.task && !t.checked)count.未完成任务++
    })
  }
  return count
})
</script>
<style scoped>
dialog{margin:auto;width:min(436px,100vw - 24px);border:1px solid var(--border-color);box-shadow:var(--dialog-shadow);border-radius:14px;background:var(--menu-bg);color:var(--text-primary);padding:0;font:14px/1.6 var(--font-family-ui)}
dialog::backdrop{background:var(--backdrop)}
dialog>div{padding:18px 22px;overflow-wrap:anywhere}
header{display:flex;gap:8px;align-items:center;font-weight:600}
button{margin-left:auto;padding:6px;border-radius:6px}
button:hover{background:var(--reading-tint)}
h2{margin:15px 0 4px;font-size:18px;font-weight:600}
p{font-size:13px;color:var(--text-secondary);margin:6px 0}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;padding:15px 0;margin:16px 0;border-block:1px solid var(--border-color)}
dt{font-size:12px;color:var(--text-secondary)}
dd{font-size:21px;font-weight:600}
</style>
