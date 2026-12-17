import { imageFile } from './documentCodec.js'
import { imageBlob } from './disk.js'
import { diagramSvg } from './diagrams.js'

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
        }).catch(() => { target.title = '无法读取本地图片' })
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
