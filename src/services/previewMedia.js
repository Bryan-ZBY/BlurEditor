import { imageFile } from './documentCodec.js'
import { imageBlob } from './disk.js'
import { diagramSvg } from './diagrams.js'

// Reuse one URL per source across edits. Offscreen images can also be
// requested explicitly by the gallery or a content-map preview.
export function previewImages(root, entry, onLoad) {
  const urls = new Map(), waiting = new Set()
  let active = true, running = 0
  const observer = new IntersectionObserver(records => {
    for (const { target, isIntersecting } of records) {
      if (isIntersecting) waiting.add(target)
      else waiting.delete(target)
    }
    pump()
  }, { root, rootMargin:'600px 0px' })

  function pump() {
    for (const img of waiting) {
      if (!active || running >= 4) break
      waiting.delete(img)
      if (root.contains(img)) load(img)
    }
  }
  async function load(img) {
    const src = img.dataset.local
    if (!active || !src || !imageFile.test(src.split(/[?#]/)[0]) || img.hasAttribute('src')) return
    observer.unobserve(img)
    waiting.delete(img)
    if (!urls.has(src)) {
      running++
      urls.set(src,imageBlob(entry,src).then(blob=>URL.createObjectURL(blob))
        .finally(()=>{ running--; pump() }))
    }
    const task = urls.get(src)
    try {
      const url = await task
      if (!active || urls.get(src)!==task || !root.contains(img)) return
      img.onload = onLoad
      img.src = url
    } catch {
      if (urls.get(src)===task) urls.delete(src)
      if (active && root.contains(img)) img.dataset.tip ='无法读取图片，请检查路径或打开文件夹'
    }
  }
  function prune(live) {
    for (const [src,task] of urls) if (!live.has(src)) {
      urls.delete(src)
      task.then(URL.revokeObjectURL).catch(()=>{})
    }
  }
  function refresh() {
    observer.disconnect()
    waiting.clear()
    const live = new Set()
    for (const img of root.querySelectorAll('img[data-local]')) {
      live.add(img.dataset.local)
      if (!img.hasAttribute('src')) observer.observe(img)
    }
    prune(live)
  }
  function dispose() {
    active=false
    observer.disconnect()
    waiting.clear()
    prune(new Set())
  }
  return { refresh, load, dispose }
}

// Secondary reading surfaces own their URLs independently of the main editor.
export function observeMedia(page, root, entry, theme) {
  let active = true
  const urls = []
  const observer = new IntersectionObserver(records => {
    for (const { target, isIntersecting } of records) {
      if (!active || !isIntersecting) continue
      observer.unobserve(target)
      if (target.tagName === 'IMG') {
        const src = target.dataset.local
        if (!entry || !imageFile.test(src.split(/[?#]/)[0])) continue
        imageBlob(entry, src).then(blob => {
          if (!active) return
          target.src = URL.createObjectURL(blob)
          urls.push(target.src)
        }).catch(() => { target.dataset.tip = '无法读取本地图片' })
      } else {
        const code = target.querySelector('pre code')
        if (!code) continue
        diagramSvg(code.textContent, theme).then(svg => {
          if (active) target.innerHTML = svg
        }).catch(() => { /* Preserve the source on render failure. */ })
      }
    }
  }, { root, rootMargin: '180px' })
  page.querySelectorAll('img[data-local],.mermaid-source').forEach(n => observer.observe(n))
  return () => {
    active = false
    observer.disconnect()
    urls.forEach(url => URL.revokeObjectURL(url))
  }
}
