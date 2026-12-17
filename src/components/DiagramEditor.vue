<template>
  <dialog ref="modal" class="diagram-dialog" @cancel.prevent="$emit('close')" aria-label="编辑 Mermaid">
    <header>
      <strong>Mermaid</strong>
      <button @click="fit = !fit" :aria-pressed="fit">{{fit ? '原始大小' : '适应窗口'}}</button>
      <select v-if="!readonly" @change="example" aria-label="插入模板">
        <option value="">选择模板</option>
        <option v-for="(_, name) of samples" :key="name">{{ name }}</option>
      </select>
      <button @click="$emit('close')">取消</button>
      <button v-if="!readonly" class="apply" @click="$emit('apply', text)" :disabled="pending || !!error">
        应用到原文
      </button>
    </header>
    <section>
      <textarea v-model="text" :readonly="readonly" spellcheck="false" aria-label="图表源码"></textarea>
      <div class="diagram-result">
        <pre v-if="error">{{ error }}</pre>
        <div v-else :class="{ fit }" v-html="image"></div>
      </div>
    </section>
  </dialog>
</template>
<script setup>
import { ref, watch, onMounted } from 'vue'
import { diagramSvg } from '../services/diagrams.js'
const props = defineProps({ source: String, theme: String, readonly: Boolean })
defineEmits(['close', 'apply'])
const fit = ref(true)
const modal = ref(null),
  text = ref(props.source),
  error = ref(''),
  image = ref(''),
  pending = ref(true)
const samples = {
  流程图: 'flowchart TD\n  A[开始] --> B[完成]',
  时序图: 'sequenceDiagram\n  A->>B: 请求\n  B-->>A: 响应',
  类图: 'classDiagram\n  Animal <|-- Cat',
  状态图: 'stateDiagram-v2\n  [*] --> Ready',
  'ER 图': 'erDiagram\n  BOOK ||--o{ PAGE : contains',
  甘特图: 'gantt\n  title 计划\n  开发 :2026-01-01, 7d',
  思维导图: 'mindmap\n  root((主题))\n    分支'
}
function example(e) {
  if (samples[e.target.value]) text.value = samples[e.target.value]
  e.target.value = ''
}
onMounted(() => modal.value.showModal())
watch(
  text,
  (next, _, cleanup) => {
    pending.value = true
    let active = true
    const timer = setTimeout(async () => {
      try {
        const svg = await diagramSvg(next, props.theme)
        if (active) {
          image.value = svg
          error.value = ''
        }
      } catch (e) {
        if (active) error.value = e.message
      } finally {
        if (active) pending.value = false
      }
    }, 220)
    cleanup(() => {
      active = false
      clearTimeout(timer)
    })
  },
  { immediate: true }
)
</script>
<style scoped>
dialog {
  margin: auto;
  width: 90vw;
  color: var(--text-primary);
  background: var(--preview-bg);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  overflow: hidden;
}
dialog::backdrop {
  background: #0008;
}
header {
  display: flex;
  align-items: center;
  padding: 12px;
  gap: 12px;
  flex-wrap: wrap;
}
strong {
  margin-right: auto;
}
button,
select {
  font-size: 13px;
  color: inherit;
  padding: 6px 12px;
  background: var(--top-bar-bg);
  border-radius: 6px;
}
button.apply {
  color: var(--on-brand);
  background: var(--brand);
}
button:disabled {
  opacity: 0.55;
}
section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: 70vh;
}
textarea,
.diagram-result {
  background: var(--preview-bg);
  min-width: 0;
  overflow: auto;
  padding: 20px;
  border: 1px solid var(--border-color);
  resize: none;
}
textarea {
  font: 400 14px/1.6 var(--code-font);
  color: inherit;
}
.diagram-result .fit {
  display: grid;
  width: 100%;
  height: 100%;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  place-items: center;
}
.fit :deep(svg) {
  width: 100%;
  height: 100%;
  max-width: 100% !important;
  max-height: 100%;
}
pre {
  white-space: pre-wrap;
}
@media (max-width: 650px) {
  section {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr 1fr;
  }
}
</style>
