<template>
  <section class="preview-settings custom-scrollbar" aria-label="阅读排版">
    <header>
      <strong>阅读排版</strong>
      <span>{{ layout.size }} px · {{ layout.line }} 倍行高</span>
      <button aria-label="关闭排版" @click="emit('close')"><X :size="16"/></button>
    </header>
    <div class="presets" role="group" aria-label="排版预设">
      <button v-for="(item,i) in layouts" :key="item.name" :aria-pressed="matches(item)"
        @click="apply(item)">
        <component :is="icons[i]" :size="18"/>{{ item.name }}
      </button>
    </div>
    <div class="row" role="group" aria-label="字体">
      <span>字体</span>
      <button v-for="(name,key) in labels" :key="key" :aria-pressed="layout.font===key"
        @click="layout.font=key">{{ name }}</button>
    </div>
    <div class="row" role="group" aria-label="字号">
      <span>字号</span>
      <button v-for="size in ['14','15','16','17','18']" :key="size" :aria-pressed="layout.size===size"
        @click="layout.size=size">{{ size }}</button>
    </div>
    <div class="row" role="group" aria-label="行高">
      <span>行高</span>
      <button v-for="height in lineHeights" :key="height" :aria-pressed="layout.line===height"
        @click="layout.line=height">{{ height }}</button>
    </div>
    <div class="measure">
      <div class="row" role="group" aria-label="页面宽度">
        <span>行宽</span>
        <button :aria-pressed="layout.smart" @click="layout.smart=true">智能</button>
        <button :aria-pressed="!layout.smart" @click="layout.smart=false">百分比</button>
        <button v-if="!layout.smart" @click="layout.width=100">铺满</button>
        <output>{{ layout.smart ? '约 '+layout.columns+' 字' : layout.width+'%' }}</output>
      </div>
      <input v-if="layout.smart" class="setting-slider" aria-label="每行汉字上限" type="range"
        min="32" max="60" v-model.number="layout.columns"/>
      <input v-else class="setting-slider" aria-label="页面宽度百分比" type="range"
        min="40" max="100" v-model.number="layout.width"/>
      <p>{{ layout.smart ? '三列以内的表格与正文对齐，宽表、代码和图表可加宽。' : '正文和内容块共用宽度，100% 铺满可用空间。' }}</p>
    </div>
    <div class="options">
      <label>代码外观
        <select aria-label="代码外观" v-model="layout.code">
          <option value="dark">始终深色</option>
          <option value="follow">跟随正文</option>
          <option value="contrast">高对比度</option>
        </select>
      </label>
      <label>大纲布局
        <select aria-label="大纲布局" :value="outlineLayout" @change="emit('outline-layout',$event.target.value)">
          <option value="auto">按文档与窗口自动调整</option>
          <option value="shared">与文件共用侧栏</option>
          <option value="separate">独立右栏</option>
        </select>
      </label>
    </div>
    <details>
      <summary>文字效果与图表设置</summary>
      <label>{{ dark ? '文字质感' : '文字阴影' }}
        <input type="checkbox" v-model="layout.shadow"/>
      </label>
      <label v-if="layout.shadow">强度 {{ layout.strength }}
        <input type="range" min="1" max="7" v-model.number="layout.strength"/>
      </label>
      <label>图表主题
        <select aria-label="图表主题" v-model="chartTheme">
          <option value="current">跟随正文</option><option value="dark">暗色</option><option value="neutral">中性</option>
        </select>
      </label>
      <label>PNG 倍率
        <select v-model.number="chartScale" aria-label="PNG 倍率">
          <option v-for="n in [1,2,4]" :key="n" :value="n">{{ n }}×</option>
        </select>
      </label>
      <label>PNG 白色背景<input type="checkbox" v-model="chartWhite"/></label>
    </details>
  </section>
</template>

<script setup>
import { BookOpen, CodeXml, AlignJustify, Maximize, X } from '@lucide/vue'
import { layouts, lineHeights } from '../composables/useReadingLayout.js'

const props = defineProps({ layout:Object, outlineLayout:String, dark:Boolean })
const emit = defineEmits(['outline-layout','close'])
const chartTheme = defineModel('chartTheme')
const chartScale = defineModel('chartScale')
const chartWhite = defineModel('chartWhite')
const labels = { system:'默认', serif:'衬线', kai:'楷体', mono:'等宽' }
const icons = [BookOpen,CodeXml,AlignJustify,Maximize]
function matches({size,line,columns}) {
  const l=props.layout
  return l.smart && l.size===size && l.line===line && l.columns===columns
}
function apply({size,line,columns}) {
  Object.assign(props.layout,{ smart:true, size, line, columns })
}
</script>

<style scoped>
.preview-settings {
  position:absolute;top:calc(100% + 6px);right:10px;z-index:22;
  width:min(342px,100% - 20px);max-height:calc(100dvh - 110px);overflow:auto;
  display:grid;gap:12px;padding:16px;
  color:var(--text-primary);background:var(--menu-bg);border:1px solid var(--menu-border);
  border-radius:14px;box-shadow:var(--overlay-shadow);font:13px/1.5 var(--font-family-ui);
  font-variant-numeric:tabular-nums;
}
header,.row,label,.presets {display:flex;align-items:center;gap:4px;min-width:0}
header {gap:9px}
header strong {font-size:15px;margin-right:auto}
header span,.measure p {color:var(--text-secondary);font-size:12px}
header button {display:grid;place-items:center;width:26px}
button {border-radius:6px;min-height:30px;transition:background .14s}
button:hover,summary:hover {background:var(--menu-hover)}
.row button,.presets button {flex:1;min-width:0;font-size:12px}
.presets {gap:6px}
.presets button {display:grid;justify-items:center;gap:6px;padding:9px 0;border:1px solid var(--border-color);font-size:13px}
.row span {color:var(--text-secondary);width:38px}
.row button {background:var(--hover-bg)}
.row button:hover {background:var(--hover-bg-strong)}
.preview-settings button[aria-pressed=true] {background:var(--reading-tint);color:var(--reading-accent);font-weight:600}
.presets button[aria-pressed=true] {border-color:var(--reading-accent)}
.measure,.options,details {border-top:1px solid var(--border-color);padding-top:12px}
output {min-width:66px;text-align:right}
input {accent-color:var(--reading-fill);cursor:pointer}
.setting-slider {width:100%;display:block;margin:10px 0 6px}
.options {display:grid;gap:8px}
label {justify-content:space-between;min-height:30px}
select {background:var(--top-bar-bg);color:var(--text-primary);padding:5px;border-radius:6px;width:166px;font-size:12px}
summary {cursor:pointer;color:var(--text-secondary);border-radius:5px;padding:3px}
details label {margin-top:6px}
@media (pointer:coarse) {button,label,select,summary {min-height:40px}}
</style>
