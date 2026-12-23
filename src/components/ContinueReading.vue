<template>
  <span v-if="files.length" class="resume" role="group" aria-label="继续阅读" @click.stop>
    <span class="resume-title"><History :size="15"/>继续阅读</span>
    <button v-for="{entry,label,progress} in files" :key="entry.fileKey || entry.path"
      :data-tip="entry.path" @click="$emit('open',entry)">
      <FileText :size="18" aria-hidden="true"/>
      <span class="details">
        <span class="name">{{label}}</span>
        <span v-if="progress?.section || entry.path!==entry.name" class="chapter">{{progress?.section || entry.path}}</span>
      </span>
      <span v-if="progress" class="completion">
        <span class="track"><span :style="{width:progress.percent+'%'}"></span></span>
        <span>{{ progress.percent }}%</span>
      </span>
      <ArrowUpRight :size="16" aria-hidden="true"/>
    </button>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { ArrowUpRight, FileText, History } from '@lucide/vue'

const props = defineProps({ items:Array, limit:{type:Number,default:5} })
defineEmits(['open'])
const files = computed(() => props.items.filter(item=>!item.entry.folder).slice(0,props.limit))
</script>

<style scoped>
.resume {
  display:block;container-type:inline-size;margin-top:28px;text-align:left;
  color:var(--text-secondary);font:13px/1.5 var(--font-family-ui);text-shadow:none
}
.resume-title {display:flex;align-items:center;gap:7px;margin:0 0 8px;font-weight:600}
.resume button {
  display:flex;align-items:center;gap:14px;width:100%;min-height:54px;padding:10px 9px;
  text-align:left;border-top:1px solid var(--border-color);transition:background .14s
}
.resume button:is(:hover,:focus-visible) {background:var(--hover-bg);color:var(--reading-accent)}
.details {flex:1;min-width:0}
.details span {display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.name {font-size:14px;color:var(--text-primary);font-weight:550}
.chapter {font-size:12px;margin-top:1px;color:var(--text-secondary)}
.completion {display:flex;align-items:center;gap:9px;text-align:right;font-variant-numeric:tabular-nums;font-size:12px}
.completion > span:last-child {min-width:34px}
.track {width:84px;height:4px;background:var(--hover-bg-strong);border-radius:4px;overflow:hidden}
.track span {display:block;height:100%;background:var(--reading-accent)}
@container (max-width:435px) {
  .resume button {gap:9px;padding-inline:3px}
  .track {display:none}
}
</style>
