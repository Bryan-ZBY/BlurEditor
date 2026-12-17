import { expect, test } from '@playwright/test'

async function setup(page) {
  await page.emulateMedia({ reducedMotion:'reduce' })
  await page.goto('/')
  await page.locator('.preview-content h1').waitFor()
  await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('资料库',{create:true})
    for (const [name,content,folder] of [
      ['首页.md','# 首页\n\n从这里开始阅读。\n\n[详情](./说明.md) [[说明]] [[重名]] [本页](#首页)\n\n~~~\n[[草稿]]\n~~~'],
      ['说明.md','# 说明\n\n这段包含独特正文。\n\n## 使用方法\n\n[[首页]]'],
      ['草稿.md','# 草稿\n\n还没有链接。'],
      ['重名.md','# 第一篇','甲'],
      ['重名.md','# 第二篇','乙']
    ]) {
      const dir = folder ? await root.getDirectoryHandle(folder,{create:true}) : root
      const file = await dir.getFileHandle(name,{create:true})
      const stream = await file.createWritable()
      await stream.write(content)
      await stream.close()
    }
    window.showDirectoryPicker = async () => root
  })
  const map = page.locator('.star-map[open]')
  await page.keyboard.press('Alt+m')
  await map.getByRole('button',{name:'选择文件夹'}).click()
  await expect(map.getByRole('status')).toHaveText('5 篇文档 · 1 条连线')
  return map
}

test('discover linked documents, filter isolated notes and preview without adding tabs', async ({page}) => {
  const map = await setup(page)
  const tabs = await page.locator('.tab-item').count()
  await page.keyboard.press('/')
  await map.getByLabel('搜索星图').fill('sy')
  await page.keyboard.press('Enter')
  await expect(map.locator('h2')).toHaveText('首页')
  await expect(map.locator('.description p')).toHaveText('从这里开始阅读。')
  await expect(map.locator('.neighbor')).toHaveText('说明×2')
  await map.getByText('只看相邻').click()
  await map.locator('.neighbor').click()
  await expect(map.locator('h2')).toHaveText('说明')
  await map.getByLabel('返回上一个节点').click()
  await expect(map.locator('h2')).toHaveText('首页')
  await map.getByRole('button',{name:/独立.*3/}).click()
  await expect(map.locator('.hint')).toContainText('尚未')
  await page.keyboard.press('Control+k')
  await map.getByLabel('搜索星图').fill('使用方法')
  await expect(map.getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(map.getByText('全部')).toHaveAttribute('aria-pressed','true')
  await map.getByRole('button',{name:'预览',exact:true}).click()
  await expect(page.locator('.quick-look[open]')).toContainText('独特正文')
  await page.keyboard.press('Escape')
  await expect(map.locator('h2')).toHaveText('说明')
  await expect(page.locator('.tab-item')).toHaveCount(tabs)
  await map.getByRole('button',{name:/被引用/}).click()
  await map.getByLabel('查看引用位置 · 首页 第 5 行').click()
  await expect(page.locator('.preview-content h1')).toHaveText('首页')
})

test('palette body hits light up, and opening a hit preserves navigation history and unsaved links', async ({page}) => {
  const map = await setup(page)
  await page.keyboard.press('Escape')
  await page.locator('.tree-row .tree-link').filter({hasText:'首页'}).click()
  await expect(page.locator('.preview-content h1')).toHaveText('首页')
  await page.keyboard.press('Control+k')
  await page.locator('.command-search input').fill('独特正文')
  await page.getByRole('button',{name:/在星图中查看 1 篇/}).click()
  await expect(map.locator('.match-count')).toContainText('全局搜索 · 1 篇匹配')
  await expect(map.locator('h2')).toHaveText('说明')
  await map.getByRole('button',{name:'打开文档'}).click()
  await expect(page.locator('.preview-content h1')).toHaveText('说明')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.locator('.preview-content h1')).toHaveText('首页')
  await page.keyboard.press('Alt+v')
  await page.locator('.editor-textarea:visible').fill('# 首页\n\n没有保存的段落。\n\n[[草稿]]')
  await page.locator('.star-toggle').click()
  await expect(map.getByRole('status')).toHaveText('5 篇文档 · 2 条连线')
  await expect(map.locator('.description p')).toHaveText('没有保存的段落。')
  await expect(map.locator('.neighbor')).toHaveText('草稿')
  await expect(map.locator('.folder')).toContainText('正在阅读')
})

test('canvas supports mouse picking, zoom, keyboard and small screens', async ({page}) => {
  const map = await setup(page)
  const canvas = map.locator('canvas.stars')
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await painted()
  const box = await canvas.boundingBox()
  const x = box.x+box.width/2, y = box.y+box.height/2
  const title = await map.locator('h2').textContent()
  await page.mouse.move(x,y)
  await expect(canvas).toHaveCSS('cursor','pointer')
  await page.mouse.click(x,y)
  await expect(map.locator('.ratio')).toHaveText('105%')
  await page.mouse.wheel(0,-300)
  await expect(map.locator('.ratio')).not.toHaveText('105%')
  await canvas.press('0')
  await expect(map.locator('.ratio')).toHaveText('100%')
  // The percentage is updated synchronously, the canvas in the next frame.
  await painted()
  const hasCenterStar = () => canvas.evaluate(c => {
    const rgba = c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data
    return rgba[3]===255 && rgba[0]>160 && rgba[1]>160
  })
  await expect.poll(hasCenterStar).toBe(true)
  const initial = await canvas.evaluate(c=>c.toDataURL())
  await page.mouse.down()
  await page.mouse.move(x+80,y+40,{steps:5})
  await page.mouse.up()
  await painted()
  expect(await canvas.evaluate((c,previous)=>c.toDataURL()!==previous,initial)).toBe(true)
  await expect(map.locator('h2')).toHaveText(title)
  await page.keyboard.down('Shift')
  await page.mouse.down()
  await page.mouse.move(x+175,y+125,{steps:4})
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect.poll(hasCenterStar).toBe(false)
  await map.getByLabel('适应画布').click()
  await expect.poll(hasCenterStar).toBe(true)
  await canvas.press('ArrowRight')
  await expect(map.locator('h2')).not.toHaveText(title)
  await page.setViewportSize({width:390,height:760})
  await expect(map.getByRole('button',{name:'打开文档'})).toBeInViewport()
  await canvas.press('Space')
  await expect(page.locator('.quick-look[open]')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(map).toHaveCount(0)
})
