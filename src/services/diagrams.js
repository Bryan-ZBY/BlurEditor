import mermaid from 'mermaid'
import { diagramTheme } from '../utils/diagramTheme.js'
import { zipSync, strToU8 } from 'fflate'

let sequence = 0,
  bytes = 0
const cache = new Map()
let queue = Promise.resolve()

export async function diagramSvg(text, theme) {
  const color = diagramTheme(getComputedStyle(document.documentElement))
  const key = JSON.stringify([theme, color, text])
  let task = cache.get(key)
  if (!task) {
    task = queue.then(async () => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: ['neutral', 'dark'].includes(theme) ? theme : 'base',
        suppressErrorRendering: true,
        themeVariables: ['neutral', 'dark'].includes(theme) ? {} : color,
        htmlLabels: false,
        flowchart: {
          useMaxWidth: false,
          htmlLabels: false,
          curve: 'basis',
          nodeSpacing: 100,
          rankSpacing: 60
        }
      })
      const id = 'mdvChart' + ++sequence
      let { svg } = await mermaid.render(id, text)
      if (/<title[ >]|\stitle=/i.test(svg)) {
        const tpl = document.createElement('template')
        tpl.innerHTML = svg
        for (const el of tpl.content.querySelectorAll('title')) {
          el.parentElement.dataset.tip = el.textContent
          el.parentElement.setAttribute('aria-label',el.textContent)
          el.remove()
        }
        for (const el of tpl.content.querySelectorAll('[title]')) {
          el.dataset.tip = el.getAttribute('title')
          el.removeAttribute('title')
        }
        svg = tpl.innerHTML
      }
      const size = key.length + svg.length
      task.size = size
      if (cache.get(key) === task) bytes += size
      while (cache.size && (bytes > 5000000 || cache.size > 96)) {
        const first = cache.keys().next().value
        bytes -= cache.get(first).size || 0
        cache.delete(first)
      }
      return { svg, id }
    })
    cache.set(key, task)
    queue = task.catch(() => {
      if (cache.get(key) === task) cache.delete(key)
    })
  }
  const { svg, id } = await task
  // Identical diagrams can occur on the same page. Keep SVG references local.
  return svg.replaceAll(id, 'mdvInstance' + ++sequence)
}

export function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

export function vector(svg) {
  const copy = svg.cloneNode(true)
  const box = copy.viewBox.baseVal
  copy.removeAttribute('style')
  copy.setAttribute('width', box.width || 800)
  copy.setAttribute('height', box.height || 600)
  return new XMLSerializer().serializeToString(copy)
}

export async function png(svg, scale = 2, white = false) {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(vector(svg))
  await img.decode()
  const canvas = document.createElement('canvas')
  if (
    Math.max(img.naturalWidth, img.naturalHeight) * scale > 16384 ||
    img.naturalWidth * img.naturalHeight * scale * scale > 40000000
  )
    throw new Error('图表过大，请降低倍率或导出 SVG。')
  canvas.width = img.naturalWidth * scale
  canvas.height = img.naturalHeight * scale
  const ctx = canvas.getContext('2d')
  if (white) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败，请导出 SVG。'))))
  )
}

export async function chartAction(action, svg, source, filename, scale, white) {
  if (action === 'svg') download(new Blob([vector(svg)], { type: 'image/svg+xml' }), filename + '.svg')
  if (action === 'source') await navigator.clipboard.writeText(source)
  if (action === 'png') download(await png(svg, scale, white), filename + '.png')
  if (action === 'copy')
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(svg, scale, white) })])
}

export async function allCharts(blocks, theme) {
  const files = {}
  for (const [i, block] of blocks.entries()) {
    if (block.lang?.trim().split(/\s+/,1)[0].toLowerCase() !== 'mermaid') continue
    files['diagram-' + (i + 1) + '.svg'] = strToU8(await diagramSvg(block.text, theme))
  }
  if (!Object.keys(files).length) throw new Error('当前文档没有 Mermaid 图表。')
  download(new Blob([zipSync(files)], { type: 'application/zip' }), 'Mermaid.zip')
}
