<template>
  <dialog ref="dialog" class="document-slices" aria-label="文档切片" @close="$emit('close')" @click.self="dialog.close()">
    <div class="sheet">
      <header>
        <ListFilter :size="18" />
        <strong :data-tip="query">只看「{{ query }}」</strong>
        <span>{{ count }} 处 · {{ matches.size }} 个内容块</span>
        <button aria-label="关闭文档切片" data-tip="返回原位  Esc" @click="dialog.close()"><X :size="17"/></button>
      </header>
      <div class="tools">
        <span class="file">{{ doc.name }}</span>
        <span>前后各 {{ context }} 段</span>
        <button aria-label="减少上下文" :disabled="!context" @click="resize(-1)"><Minus :size="15"/></button>
        <button aria-label="增加上下文" :disabled="context===4" @click="resize(1)"><Plus :size="15"/></button>
      </div>
      <div ref="body" class="body custom-scrollbar">
        <button v-if="start" class="more" @click="prepend">显示前面 {{ Math.min(40,start) }} 个内容块</button>
        <template v-for="(row,i) in visible" :key="row.index">
          <button v-if="row.gap && (i || !start)" class="gap" @click="expand(row)">
            省略 {{ row.gap }} 个内容块 · {{row.gap>10 ? '向前展开 10 个' : '展开'}}
          </button>
          <article :class="{match:row.hit}" :data-index="row.index">
            <div v-if="row.hit || !i || row.gap || visible[i-1].section!==row.section" class="row">
              <strong>{{ row.block.token.type==='heading' ? '' : row.section }}</strong>
              <button v-if="row.hit && !doc.guide" data-tip="固定到摘录" :aria-label="'摘录第 '+(row.block.line+1)+' 行'"
                @click="pin(row)"><Check v-if="saved.has(row.index)" :size="14"/><Pin v-else :size="14"/></button>
              <button data-tip="回到原文" @click="jump(row.block)">第 {{ row.block.line+1 }} 行 <ArrowUpRight :size="14"/></button>
            </div>
            <ReadBlock :blocks="row.blocks" :entry="doc.entry" :theme="theme" :highlight="row.hit ? query : ''"/>
          </article>
        </template>
        <button v-if="end<rows.length" class="more" @click="end+=40">继续显示 · 余下 {{ rows.length-end }} 个内容块</button>
        <button v-else-if="tail" class="gap" @click="revealTail">文末省略 {{ tail }} 个内容块 · 展开{{ tail>10 ? ' 10 个' : '' }}</button>
      </div>
    </div>
  </dialog>
</template>
<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { ArrowUpRight, Check, ListFilter, Minus, Pin, Plus, X } from '@lucide/vue'
import ReadBlock from './ReadBlock.vue'

const props = defineProps({ doc:Object, model:Object, query:String, count:Number, matches:Set, theme:String, anchor:Number })
const emit = defineEmits(['close','jump','pin'])
const dialog=ref(null), body=ref(null), context=ref(1), saved=ref(new Set())
const expanded=ref(new Set()), start=ref(0), end=ref(40)
const blocks=props.model.blocks
const rows=computed(()=>{
  const shown=new Set(expanded.value)
  blocks.forEach((block,i)=>{
    if (props.matches.has(block.offset))
      for (let j=i-context.value;j<=i+context.value;j++) shown.add(j)
  })
  const result=[]
  let last=-1, section='文档开头'
  blocks.forEach((block,index)=>{
    if (block.headings.length) section=block.headings[0].text
    if (!shown.has(index)) return
    result.push({ index, block, blocks:[block], section, gap:index-last-1, hit:props.matches.has(block.offset) })
    last=index
  })
  return result
})
const visible=computed(()=>rows.value.slice(start.value,end.value))
const tail=computed(()=>rows.value.length ? blocks.length-1-rows.value.at(-1).index : 0)

function locate(index) {
  const pos=Math.max(0,rows.value.findIndex(row=>row.index===index))
  start.value=Math.max(0,Math.min(pos-6,rows.value.length-40))
  end.value=start.value+40
  nextTick(()=>body.value?.querySelector('[data-index="'+index+'"]')?.scrollIntoView({block:'center'}))
}
function resize(delta) {
  const top=body.value.getBoundingClientRect().top
  const current=Array.from(body.value.querySelectorAll('.match')).find(el=>el.getBoundingClientRect().bottom>top)
  const index=Number(current?.dataset.index ?? rows.value.find(row=>row.hit)?.index ?? 0)
  context.value+=delta
  expanded.value.clear()
  locate(index)
}
function expand(row) {
  for (let n=1;n<=Math.min(row.gap,10);n++) expanded.value.add(row.index-n)
  end.value+=Math.min(row.gap,10)
}
function revealTail() {
  const from=blocks.length-tail.value
  for (let n=from;n<Math.min(from+10,blocks.length);n++) expanded.value.add(n)
  end.value+=10
}
async function prepend() {
  const height=body.value.scrollHeight
  start.value=Math.max(0,start.value-40)
  await nextTick()
  body.value.scrollTop+=body.value.scrollHeight-height
}
function pin(row) {
  emit('pin',row.block.token.raw.trimEnd(),row.block.line)
  saved.value.add(row.index)
}
function jump(block) {
  dialog.value.close()
  emit('jump',block.line)
}
onMounted(()=>{
  dialog.value.showModal()
  const index=blocks.findIndex(block=>block.offset===props.anchor)
  if (index>=0) locate(index)
})
</script>
<style scoped>
dialog{margin:auto;width:min(800px,95vw);padding:0;background:var(--preview-bg);color:var(--text-primary);border:1px solid var(--border-color-strong);border-radius:15px;box-shadow:var(--dialog-shadow)}
dialog::backdrop{background:var(--backdrop)}
.sheet{height:min(80vh,860px);display:flex;flex-direction:column;font:13px/1.6 var(--font-family-ui)}
header,.tools,.row,button{display:flex;align-items:center;gap:8px}
header,.tools{padding:9px 18px;border-bottom:1px solid var(--border-color);background:var(--top-bar-bg)}
header>svg,.match .row strong{color:var(--reading-accent)}
header strong,.file,.row strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
header strong{font-size:16px}
header span,.tools,.row{font-size:12px;color:var(--text-secondary)}
button{padding:6px 8px;border-radius:7px;white-space:nowrap}
button:disabled{opacity:.35}
button:hover:not(:disabled),.more{background:var(--reading-tint);color:var(--reading-accent)}
.body{overflow:auto;flex:1;padding:8px clamp(12px,4vw,40px);user-select:text;overflow-anchor:none}
article{padding:6px 14px;border-left:2px solid transparent;overflow-wrap:anywhere}
.match{border-color:var(--reading-accent);background:color-mix(in srgb,var(--reading-tint) 46%,transparent);border-radius:0 9px 9px 0}
.row button{color:var(--reading-accent)}
.gap,.more{margin:7px auto;font-size:12px}
.gap{color:var(--text-secondary);width:100%;justify-content:center}
.gap::before,.gap::after{content:'';height:1px;flex:1;background:var(--border-color)}
:deep(mark.preview-search-mark){background:var(--match);color:var(--text-primary)}
</style>
