<template>
  <div class="review">
    <div class="review-bar">
      <span v-if="!review.current">来源不明确，已保留摘录</span>
      <button v-else-if="review.changed" :aria-expanded="expanded" @click="expanded=!expanded">
        <GitCompareArrows :size="14"/>原文已变化
        <ChevronDown :size="14" :class="{up:expanded}"/>
      </button>
      <span v-else>摘录已更新</span>
      <button v-if="review.changed || review.item.previous" class="action" @click="$emit('revise',review)">
        {{review.changed ? '更新摘录' : '撤销更新'}}
      </button>
    </div>
    <div v-if="expanded && review.changed" class="compare">
      <div v-if="context" class="hint">摘录时</div>
      <pre v-if="context">{{review.item.text.slice(0,600)}}</pre>
      <div class="hint">当前原文 · 第 {{review.current.line+1}} 行</div>
      <pre>{{review.current.text.slice(0,600)}}</pre>
      <span v-if="review.current.text.length>600 || (context && review.item.text.length>600)">仅预览前 600 个字符，更新会保留全文</span>
    </div>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { ChevronDown, GitCompareArrows } from '@lucide/vue'
const props=defineProps({ review:Object, context:Boolean })
defineEmits(['revise'])
const expanded=ref(props.context)
</script>
<style scoped>
.review{margin-top:10px;border-radius:8px;background:var(--reading-tint);font-size:12px;line-height:1.6;color:var(--reading-accent)}
.review-bar,button{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
.review-bar{padding:7px 9px}
button{padding:4px 0;border-radius:5px}
button:hover{text-decoration:underline}
.up{transform:rotate(180deg)}
.action{margin-left:auto;background:var(--reading-fill);color:var(--reading-ink);padding:5px 9px;font-weight:600}
.compare{padding:0 10px 10px;overflow-wrap:anywhere}
pre{white-space:pre-wrap;color:var(--text-primary);font:13px/1.7 var(--font-family-ui);user-select:text}
.hint{margin-top:4px}
</style>
