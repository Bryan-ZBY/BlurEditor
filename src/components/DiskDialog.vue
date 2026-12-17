<template>
  <dialog ref="dialog" class="disk-dialog" :class="{ comparing: !!options?.comparison }" aria-labelledby="disk-question" @cancel.prevent="finish('cancel')">
    <form v-if="options" @submit.prevent="finish('ok')">
      <h2 id="disk-question">{{ options.title }}</h2>
      <p>{{ options.message }}</p>
      <div v-if="options.comparison" class="comparison custom-scrollbar">
        <ChangesView v-bind="options.comparison" />
      </div>
      <input v-if="options.initial != null" ref="field" v-model.trim="value" required aria-label="名称" />
      <footer>
        <button v-if="!options.readonly" type="button" @click="finish('cancel')">取消</button>
        <button v-if="options.other" type="button" @click="finish('other')">{{ options.other }}</button>
        <button type="submit" :class="options.danger ? 'danger' : 'primary'">{{ options.ok || '确定' }}</button>
      </footer>
    </form>
  </dialog>
</template>
<script setup>
import { ref, nextTick } from 'vue'
import ChangesView from './ChangesView.vue'

const dialog = ref(null)
const options = ref(null)
const field = ref(null)
const value = ref('')
let resolve
function finish(choice) {
  dialog.value.close()
  resolve?.(choice === 'ok' && field.value ? value.value : choice)
  options.value = null
  resolve = null
}
async function ask(settings) {
  if (resolve) return 'cancel'
  options.value = settings
  value.value = settings.initial ?? ''
  await nextTick()
  dialog.value.showModal()
  field.value?.select()
  return new Promise(done => { resolve = done })
}
defineExpose({ ask })
</script>
<style scoped>
.disk-dialog { margin:auto; width:min(400px,90vw); background:var(--menu-bg); color:var(--text-primary); border:1px solid var(--border-color); border-radius:16px; padding:24px; box-shadow:var(--overlay-shadow) }
.disk-dialog::backdrop { background:var(--backdrop); backdrop-filter:blur(4px) }
.disk-dialog.comparing {width:min(740px,94vw)}
.comparison {max-height:50vh;overflow:auto;user-select:text}
h2 { font-size:17px; font-weight:650; overflow-wrap:anywhere }
p { margin:10px 0; color:var(--text-secondary); font-size:14px; overflow-wrap:anywhere }
input { background:var(--editor-bg); width:100%; border:1px solid var(--border-color); border-radius:7px; padding:8px }
footer { margin-top:20px; display:flex; gap:8px; justify-content:flex-end }
button { padding:8px 14px; border-radius:8px; background:var(--hover-bg); font-size:14px }
button:hover { filter:brightness(.94) }
.primary { background:var(--brand); color:var(--on-brand) }
.danger { background:var(--danger-fill); color:var(--on-danger) }
</style>
