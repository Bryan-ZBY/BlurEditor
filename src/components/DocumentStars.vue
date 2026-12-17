<template>
  <dialog ref="panel" class="star-map" aria-label="文档星图" @close="emit('close')" @click.self="panel.close()" @keydown="shortcut">
    <div class="shell" @pointerdown="dismissSearch">
      <header>
        <Orbit class="orbit"/><strong>文档星图</strong>
        <span v-if="folder" class="scope" :title="folder.path">{{folder.name}}</span>
        <small v-if="folder" role="status">{{ scanning ? '索引中 · '+catalog.files.value.length+' 篇' : graph.list.length+' 篇文档 · '+graph.edges.length+' 条连线' }}</small>
        <div class="lookup" v-if="graph.list.length" ref="lookup" @focusout="blurSearch">
          <Search/>
          <input ref="search" v-model="term" type="text" autocomplete="off" role="combobox"
            aria-label="搜索星图" placeholder="搜索文档、标题或目录" aria-controls="star-options"
            :aria-expanded="searching" :aria-activedescendant="searching && results.length?'star-option-'+cursor:null"
            @focus="showResults" @click="showResults" @keydown="searchKey"/>
          <button v-if="term" aria-label="清空星图搜索" @click="clear"><X/></button>
          <kbd v-else>/</kbd>
          <div v-if="searching" id="star-options" role="listbox" class="results custom-scrollbar" @pointerdown.prevent>
            <small v-if="!results.length">没有匹配的文档</small>
            <button v-for="(node,i) in results.slice(0,limit)" :key="node.path" :id="'star-option-'+i"
              tabindex="-1" role="option" :aria-selected="i===cursor" @click="choose(node.path)">
              <i :style="{background:node.group.color}"/><span>{{node.file.name}}</span><small>{{node.group.folder || '根目录'}}</small>
            </button>
            <button v-if="results.length>limit" @click="limit+=40">显示更多 · 共 {{results.length}} 篇</button>
          </div>
        </div>
        <button class="close" autofocus aria-label="关闭文档星图" title="关闭  Esc" @click="panel.close()"><X/></button>
      </header>
      <div class="space" v-if="node">
        <StarField ref="field" :list="visible" :edges="graph.edges" :selected="node.path" :matches="matches"
          @select="choose" @open="open(node.file)" @preview="preview">
          <div class="filters">
            <button title="上一个选中的文档" aria-label="返回上一个节点" :disabled="!history.length" @click="back"><ArrowLeft/></button>
            <button v-for="(name,id) in modes" :key="id" :aria-pressed="mode===id" :disabled="id==='alone' && !alone.length"
              @click="filter(id)">{{name}}<span v-if="id==='alone'">{{alone.length}}</span></button>
          </div>
          <div class="match-count" v-if="term.trim()">{{palettePaths ? '全局搜索 · ' : ''}}{{results.length}} 篇匹配</div>
        </StarField>
        <aside class="custom-scrollbar" ref="detail">
          <section class="description" aria-live="polite">
            <div class="folder" :style="{'--dot':node.group.color}"><i/><span :title="node.group.folder">{{node.group.folder || '根目录'}}</span>
              <small v-if="node.path===current">正在阅读</small>
            </div>
            <h2 :title="node.path">{{node.name}}</h2>
            <p>{{summary || '正在读取摘要…'}}</p>
            <div class="actions">
              <button class="open" @click="open(node.file)">打开文档<ArrowUpRight/></button>
              <button @click="preview"><Eye/>预览</button>
            </div>
          </section>
          <div class="network">
            <div class="switches">
              <button v-for="(name,id) in directions" :key="id" :aria-pressed="side===id"
                @click="side=id; relationLimit=30">{{name}} <b>{{node[id].size}}</b></button>
            </div>
            <p v-if="!relations.length" class="hint">{{node.neighbors.size ? '此方向没有引用' : '这篇文档尚未与目录内其他文档相连。'}}</p>
            <div class="connection" v-for="link in relations.slice(0,relationLimit)" :key="link.other.path">
              <button class="neighbor" :title="link.other.path" @click="choose(link.other.path)">
                <i :style="{background:link.other.group.color}"/>
                <span>{{link.other.name}}</span>
                <small v-if="link.count>1">×{{link.count}}</small>
                <ChevronRight/>
              </button>
              <button class="source" :aria-label="'查看引用位置 · '+link.source.name+' 第 '+(link.line+1)+' 行'"
                :title="'在 '+link.source.file.name+' 第 '+(link.line+1)+' 行查看引用'" @click="open({entry:link.source.file.entry,line:link.line})"><CornerUpRight/></button>
            </div>
            <button v-if="relations.length>relationLimit" @click="relationLimit+=30">显示更多</button>
          </div>
        </aside>
        <footer>
          <small v-if="graph.edges.length>overviewLimit && mode==='all'" title="悬停或选中任意文档，查看它的所有连线">概览已简化</small>
          <span v-for="group in graph.folders.slice(0,folderLimit)" :key="group.folder" :title="group.folder || '根目录'">
            <i :style="{background:group.color}"/>{{group.folder || '根目录'}} <small>{{group.count}}</small>
          </span>
          <button v-if="graph.folders.length>folderLimit" @click="folderLimit+=30">另 {{graph.folders.length-folderLimit}} 个目录</button>
          <small v-if="catalog.skipped.value">已跳过 {{catalog.skipped.value}} 项</small>
          <small class="legend">箭头指向被引用的文档</small>
        </footer>
      </div>
      <div v-else class="blank">
        <Orbit :size="66" :stroke-width="1.1"/>
        <h2>{{scanning ? '正在绘制星图' : folder ? '目录中还没有可显示的文档' : '打开文件夹，探索文档之间的联系'}}</h2>
        <p>{{scanning ? '已索引 '+catalog.files.value.length+' 篇文档' : '星图识别 Markdown 相对链接和 [[双链]]。文件只在本机读取。'}}</p>
        <button v-if="!scanning" class="open" @click="emit('folder')"><FolderOpen/>选择文件夹</button>
      </div>
    </div>
  </dialog>
  <QuickLook ref="peek" :theme="theme" :catalog="catalog" @open="open"/>
</template>
<script setup>
import { ref, shallowRef, computed, watch, onMounted, nextTick } from 'vue'
import { ArrowLeft, ArrowUpRight, ChevronRight, CornerUpRight, Eye, FolderOpen, Orbit, Search, X } from '@lucide/vue'
import { makeStarMap, searchStars } from '../services/starMap.js'
import { overviewLimit } from '../services/starScene.js'
import { parseDocument, plain } from '../services/structure.js'
import StarField from './StarField.vue'
import QuickLook from './QuickLook.vue'

const props=defineProps({ catalog:Object, folder:Object, current:String, theme:String, initialSearch:Object })
const emit=defineEmits(['folder','close','visit'])
const panel=ref(null), field=ref(null), search=ref(null), lookup=ref(null), detail=ref(null), peek=ref(null)
const scanning=computed(()=>props.catalog.scanning.value)
const graph=shallowRef(makeStarMap([],new Map(),''))
const modes={all:'全部', near:'只看相邻', alone:'独立'}
const directions={outgoing:'引用',incoming:'被引用'}
const mode=ref('all'), side=ref('outgoing'), selected=ref(''), history=ref([])
const palettePaths=shallowRef(props.initialSearch.paths)
const term=ref(props.initialSearch.query || ''), cursor=ref(0), limit=ref(40), searching=ref(false)
const summary=ref(''), relationLimit=ref(30), folderLimit=ref(12)
const node=computed(()=>graph.value.nodes.get(selected.value))
const alone=computed(()=>graph.value.list.filter(n=>!n.neighbors.size))
const visible=computed(()=>{
  if (mode.value==='alone') return alone.value
  if (mode.value==='near' && node.value)
    return [node.value,...Array.from(node.value.neighbors,path=>graph.value.nodes.get(path))]
  return graph.value.list
})
const results=computed(()=>palettePaths.value
  ? palettePaths.value.map(path=>graph.value.nodes.get(path)).filter(Boolean)
  : searchStars(graph.value.list,term.value))
const matches=computed(()=>term.value.trim() ? new Set(results.value.map(n=>n.path)) : null)
const relations=computed(()=>Array.from(node.value[side.value].values(),link=>({
  ...link,other:side.value==='outgoing' ? link.target : link.source
})))

watch([()=>props.folder,()=>props.catalog.files.value,scanning],([folder,files,busy],old)=>{
  if (folder!==old?.[0]) {
    selected.value=''
    history.value=[]
    mode.value='all'
    graph.value=makeStarMap([],new Map(),'')
  }
  // During a background rescan the catalog publishes many partial snapshots.
  // Keep the current camera and selection until the new index is complete.
  if (!folder || busy) return
  const oldGraph=graph.value
  if (oldGraph.list.length===files.length && files.every(f=>oldGraph.nodes.get(f.entry.path)?.file===f)) return
  const next=makeStarMap(files,props.catalog.references.value,folder.path)
  graph.value=next
  history.value=history.value.filter(path=>next.nodes.has(path))
  if (!next.nodes.has(selected.value)) {
    const match=palettePaths.value?.find(path=>next.nodes.has(path))
    selected.value=match || (next.nodes.has(props.current) ? props.current : next.list[0]?.path)
  }
  if (mode.value==='alone' && node.value?.neighbors.size) mode.value='all'
},{immediate:true})

watch(node,(value,_,cleanup)=>{
  if (!value) return
  side.value=value.outgoing.size || !value.incoming.size ? 'outgoing' : 'incoming'
  relationLimit.value=30
  if (detail.value) detail.value.scrollTop=0
  summary.value=''
  let active=true
  const timer=setTimeout(async()=>{
    try {
      const text=await props.catalog.read(value.file.entry)
      if (!active) return
      const block=parseDocument(text.slice(0,4096)).blocks.find(b=>b.token.type==='paragraph')
      const lead=block && plain(block.token.tokens).trim()
      summary.value=lead?.slice(0,180) || value.file.headings.slice(0,4).map(h=>h.text).join(' · ') ||
        (text.trim() ? '点击预览查看文档内容' : '空白文档')
    } catch { if (active) summary.value='无法读取摘要，请检查文件是否仍然可用。' }
  },75)
  cleanup(()=>{active=false;clearTimeout(timer)})
},{immediate:true})

function choose(path,remember=true) {
  if (!graph.value.nodes.has(path)) return
  if (remember && selected.value!==path) {
    history.value.push(selected.value)
    if (history.value.length>80) history.value.shift()
  }
  const fromSearch=searching.value
  if (fromSearch || term.value) mode.value='all'
  if (mode.value==='alone' && graph.value.nodes.get(path).neighbors.size) mode.value='all'
  selected.value=path
  clear()
  nextTick(()=>{
    field.value?.center(path)
    if (fromSearch) field.value?.focus()
  })
}
function back() {
  if (history.value.length) choose(history.value.pop(),false)
}
function filter(id) {
  clear()
  mode.value=id
  if (id==='alone' && node.value.neighbors.size) choose(alone.value[0].path)
  nextTick(()=>field.value?.reset())
}
function open(item) {
  panel.value.close()
  emit('visit',item)
}
function preview() {
  if (node.value) peek.value.show([node.value.file],0)
}
function clear() {
  searching.value=false
  term.value=''
  search.value?.blur()
}
function dismissSearch(e) {
  if (!lookup.value?.contains(e.target)) searching.value=false
}
function blurSearch(e) {
  if (!lookup.value?.contains(e.relatedTarget)) searching.value=false
}
function showResults() { searching.value=true }
watch(term,q=>{
  palettePaths.value=null
  limit.value=40
  cursor.value=0
  if (q) {
    searching.value=true
    mode.value='all'
    field.value?.reset()
  }
})
function searchKey(e) {
  if (e.isComposing) return
  if (e.key==='Escape' && (term.value || searching.value)) {
    e.preventDefault()
    clear()
    field.value?.focus()
  } else if (e.key==='Enter') {
    e.preventDefault()
    if (results.value[cursor.value]) choose(results.value[cursor.value].path)
  } else if (e.key==='ArrowUp' || e.key==='ArrowDown') {
    e.preventDefault()
    searching.value=true
    cursor.value=Math.max(0,Math.min(results.value.length-1,cursor.value+(e.key==='ArrowDown'?1:-1)))
    if (cursor.value>=limit.value) limit.value+=40
    nextTick(()=>document.getElementById('star-option-'+cursor.value)?.scrollIntoView({block:'nearest'}))
  }
}
function shortcut(e) {
  if (e.isComposing || e.altKey) return
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase()==='k') { e.preventDefault(); search.value?.focus(); search.value?.select() }
    return
  }
  if (e.key==='/' && e.target!==search.value) { e.preventDefault(); search.value?.focus() }
}
onMounted(()=>panel.value.showModal())
</script>
<style scoped>
.star-map{margin:auto;padding:0;background:var(--preview-bg);color:var(--text-primary);border:1px solid var(--border-color-strong);border-radius:18px;box-shadow:var(--dialog-shadow);width:min(94vw,1550px);height:min(89dvh,1050px);overflow:hidden;font:14px/1.55 var(--font-family-ui)}
.star-map::backdrop{background:var(--backdrop);backdrop-filter:blur(5px)}
.shell{height:100%;display:flex;flex-direction:column}
header,footer,.lookup,.folder,.actions,.switches,.connection,.filters,button,footer span{display:flex;align-items:center;gap:8px}
header{padding:12px 18px;gap:12px;border-bottom:1px solid var(--border-color);background:var(--top-bar-bg);flex:none}
header strong{font-size:17px;white-space:nowrap}
header .orbit{color:var(--reading-accent);width:23px;height:23px}
.scope,.folder span,.neighbor span,.results span,.results small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scope{padding-left:16px;margin-left:6px;border-left:1px solid var(--border-color-strong);max-width:24%;color:var(--text-secondary)}
small,kbd,.folder{font-size:12px;color:var(--text-muted);white-space:nowrap}
.lookup{margin-left:auto;position:relative;padding:0 10px;min-width:0;width:min(31%,340px);height:36px;background:var(--menu-bg);border:1px solid var(--border-color);border-radius:9px;color:var(--text-muted);z-index:4}
.lookup:focus-within{border-color:var(--reading-accent);box-shadow:0 0 0 3px var(--reading-tint)}
input{flex:1;min-width:0;outline:none;background:none;color:var(--text-primary);font-size:13px}
kbd{border:1px solid var(--border-color-strong);border-radius:4px;padding:0 6px}
.results{position:absolute;top:43px;left:0;width:100%;background:var(--menu-bg);padding:6px;box-shadow:var(--dialog-shadow);border:1px solid var(--border-color);border-radius:10px;max-height:min(54vh,440px);overflow:auto}
.results button{width:100%;padding:8px;justify-content:flex-start;color:var(--text-primary)}
.results small{max-width:45%;margin-left:auto}
.results button[aria-selected=true]{background:var(--reading-tint)}
button{border-radius:8px;justify-content:center;color:inherit;padding:7px;white-space:nowrap;transition:background-color .14s,color .14s}
button:hover{background:var(--hover-bg-strong)}
button:disabled{opacity:.4;cursor:default}
header svg,button svg{width:17px;height:17px;flex:none}
header .close{margin-left:auto}
.lookup+.close{margin-left:0}
.lookup>button{padding:1px}
.space{display:grid;min-height:0;flex:1;grid-template-columns:minmax(0,1fr) clamp(286px,24vw,345px);grid-template-rows:1fr auto}
.filters{position:absolute;top:18px;left:18px;gap:3px;padding:4px;background:#11192fee;border:1px solid #abbcf831;border-radius:11px}
.filters button{height:30px;color:#c3ccef;font-size:13px;padding:5px 10px;gap:5px}
.filters button[aria-pressed=true],.filters button:hover{color:white;background:#909af636}
.filters button:focus-visible{outline-color:#b9afff}
.filters button:first-child{padding:5px}
.filters span{font-size:11px}
.match-count{position:absolute;right:20px;top:28px;color:#e1e6ff;font-size:13px}
aside{grid-area:1/2/3/3;overflow:auto;border-left:1px solid var(--border-color);background:var(--preview-bg);min-height:0}
.description{padding:24px 21px;border-bottom:1px solid var(--border-color)}
i{display:block;flex:none;background:var(--dot);width:8px;height:8px;border-radius:50%}
.folder small{color:var(--reading-accent);margin-left:auto}
h2{font-size:22px;line-height:1.38;font-weight:650;color:var(--heading);margin:12px 0;overflow-wrap:anywhere}
p{color:var(--text-secondary);line-height:1.85;overflow-wrap:anywhere;font-size:13.5px}
.description p{display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;user-select:text}
.actions{margin-top:20px}
.actions button,.open{height:36px;border:1px solid var(--border-color);padding:0 13px;font-size:13px;font-weight:600}
.open,.actions .open{background:var(--reading-fill);color:var(--reading-ink);border-color:transparent}
.open:hover{background:color-mix(in srgb,var(--reading-fill) 89%,var(--reading-ink))}
.actions .open{flex:1}
.network{padding:14px}
.switches{gap:4px;padding:4px;border-radius:10px;background:var(--hover-bg);margin-bottom:12px}
.switches button{flex:1;font-size:13px;color:var(--text-secondary)}
.switches button[aria-pressed=true]{background:var(--reading-tint);color:var(--reading-accent);font-weight:600}
.neighbor{min-width:0;flex:1;justify-content:flex-start;text-align:left;padding:9px}
.neighbor svg{margin-left:auto}
.source,.neighbor svg{color:var(--text-muted)}
.source:hover{color:var(--reading-accent)}
.hint{padding:6px 10px;color:var(--text-muted)}
footer{display:flex;gap:16px;overflow:auto;white-space:nowrap;background:var(--top-bar-bg);color:var(--text-secondary);font-size:12px;border-top:1px solid var(--border-color);padding:12px 18px}
footer span{gap:6px;flex:none}
footer button{padding:0 4px;color:var(--reading-accent)}
.legend{margin-left:auto}
.blank{flex:1;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;padding:16px;overflow:auto;background:radial-gradient(ellipse at 50% 42%,var(--reading-tint),transparent 62%)}
.blank>svg{color:var(--reading-accent);margin-bottom:8px}
.blank .open{margin-top:22px}
@media(max-width:950px){.scope{display:none}.lookup{width:38%}.legend{display:none}}
@media(max-width:740px){
 .star-map{width:96vw;max-width:none;height:95dvh;max-height:none;border-radius:12px}
 header{padding:9px 12px;gap:8px}
 header strong{font-size:15px}
 header>small,.match-count,kbd{display:none}
 .lookup{flex:1;width:auto;padding:0 6px;gap:5px}
 .results{left:auto;right:-34px;width:min(84vw,360px)}
 .filters{top:9px;left:9px}
 .space{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto minmax(0,39%)}
 aside{grid-area:3/1;border-left:none}
 footer{padding:6px 12px;gap:10px;border-bottom:1px solid var(--border-color);font-size:11px}
 footer small{font-size:11px}
 .description{padding:13px 16px}
 h2{font-size:18px;margin:5px 0}
 .description p{-webkit-line-clamp:2}
 .actions{margin-top:10px}
 .network{padding:9px 14px}
}
</style>
