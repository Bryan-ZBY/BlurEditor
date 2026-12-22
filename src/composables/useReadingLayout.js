import { reactive, watch } from 'vue'

export const fonts = {
  system: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', system-ui, sans-serif",
  serif: "FangSong, STFangSong, serif",
  kai: "'Kaiti SC', KaiTi, STKaiti, 楷体, serif",
  mono: "'Cascadia Code', Consolas, monospace"
}
export const lineHeights = ['1.35', '1.55', '1.75', '1.85', '1.95']
export const layouts = [
  { name:'舒适', size:'16', line:'1.85', columns:42 },
  { name:'技术', size:'16', line:'1.75', columns:52 },
  { name:'紧凑', size:'15', line:'1.55', columns:56 },
  { name:'沉浸', size:'18', line:'1.95', columns:36 }
]

// Keep the user's percentage and character limit independently when changing modes.
export function useReadingLayout() {
  const prefix = 'blur_editor_preview_'
  const read = key => localStorage.getItem(prefix + key)
  const number = (key, min, max, fallback) => {
    const n = Number(read(key))
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback
  }
  const customWidth = read('page_width') !== null
  const layout = reactive({
    font: Object.hasOwn(fonts,read('font')) ? read('font') : 'system',
    size: String(number('font_size',10,38,16)),
    line: lineHeights.includes(read('line_height')) ? read('line_height') : layouts[0].line,
    smart: read('smart') === null ? !customWidth : read('smart') === '1',
    columns: number('columns',32,60,layouts[0].columns),
    width: number('page_width',40,100,80),
    code: ['follow','contrast'].includes(read('code')) ? read('code') : 'dark',
    shadow: read('text_shadow_enabled') === '1',
    strength: number('text_shadow_level',1,7,3)
  })
  const keys = {
    font:'font', size:'font_size', line:'line_height', smart:'smart', columns:'columns',
    width:'page_width', code:'code', shadow:'text_shadow_enabled', strength:'text_shadow_level'
  }
  for (const [field,key] of Object.entries(keys)) {
    watch(() => layout[field], value => {
      localStorage.setItem(prefix + key, String(typeof value === 'boolean' ? Number(value) : value))
    })
  }
  return layout
}
