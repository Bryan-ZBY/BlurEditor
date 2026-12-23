import DOMPurify from 'dompurify'

// Only allow document markup. Resolve images separately so relative URLs never
// default to the directory containing the app, or to a Tauri IPC endpoint.
export function cleanHtml(html, local = false) {
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'iframe', 'video', 'audio', 'source', 'object', 'embed', 'base', 'link'],
    FORBID_ATTR: ['style', 'srcset', 'formaction', 'autofocus', 'contenteditable', 'ping']
  })
  const div = document.createElement('div')
  div.append(fragment)
  for (const node of div.querySelectorAll('[title]')) {
    node.dataset.tip = node.getAttribute('title')
    node.removeAttribute('title')
  }
  for (const img of div.querySelectorAll('img')) {
    const src = img.getAttribute('src') || ''
    img.removeAttribute('data-local')
    if (/^data:image\/(png|jpeg|webp|gif);/i.test(src)) continue
    if (!local && !/^(file|javascript|blob):/i.test(src)) continue
    img.removeAttribute('src')
    if (src && !/^([a-z]+:|[\\/])/i.test(src)) img.dataset.local = src
    else img.alt ||= '已阻止外部图片'
  }
  return div.innerHTML
}
