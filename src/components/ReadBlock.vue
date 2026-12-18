<template>
  <div ref="el" class="markdown-preview read-block" @click="act" @auxclick.prevent></div>
</template>
<script setup>
import { ref, watch } from 'vue'
import { searchPreview } from '../services/previewSearch.js'
import { parseDocument } from '../services/structure.js'
import { documentHtml } from '../services/renderer.js'
import { observeMedia } from '../services/previewMedia.js'
import { toggleCode, copyCode } from '../utils/codeBlock.js'

const props = defineProps({ text: String, blocks: Array, entry: Object, theme: String, omitHeading: Boolean, highlight:String })
const el = ref(null)
function act(e) {
  if (e.target.closest('a')) e.preventDefault()
  const button = e.target.closest('button')
  if (button?.dataset.codeAction) toggleCode(button)
  if (button?.classList.contains('copy-btn')) copyCode(button)
}
watch(() => [el.value, props.text, props.blocks, props.theme, props.entry, props.highlight], (_, old, cleanup) => {
  if (!el.value) return
  const blocks = props.omitHeading && props.blocks?.[0]?.token.type === 'heading' ? props.blocks.slice(1) : props.blocks
  const model = blocks ? { blocks } : parseDocument(props.text)
  const page = documentHtml(model)
  // Avoid duplicate heading anchors on the main document and side panel.
  page.querySelectorAll('[data-outline-id]').forEach(node => node.removeAttribute('id'))
  if (props.highlight) searchPreview(page, props.highlight, true)
  el.value.replaceChildren(page)
  cleanup(observeMedia(page, null, props.entry, props.theme))
}, { flush:'post' })
</script>
<style scoped>
.read-block {font-size:14px;line-height:1.75;overflow-wrap:anywhere;overflow:auto;user-select:text}
.read-block :deep(svg),.read-block :deep(img){max-width:100%;height:auto}
.read-block :deep(.mermaid-source > svg){display:block;margin:auto}
.read-block :deep(div > :first-child){margin-top:0}
</style>
