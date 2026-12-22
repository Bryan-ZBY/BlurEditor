import { test, expect } from '@playwright/test'

async function fixture(page) {
  await page.emulateMedia({ reducedMotion:'reduce' })
  await page.goto('/')
  await page.locator('.preview-content h1').waitFor()
  await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('项目', {create:true})
    const dir = await root.getDirectoryHandle('代码 1', {create:true})
    async function write(folder, name, text) {
      const stream = await (await folder.getFileHandle(name, {create:true})).createWritable()
      await stream.write(text)
      await stream.close()
    }
    await write(root, '分析.md', '# 镜像特征\n\n[查看 Mirror.cpp，第1038行]\\(./代码%201/Mirror.cpp#L1038)\n\n'+
      '[查看定义](./代码%201/Mirror.cpp#L1036-L1037)\n\n[头文件](./Mirror.h#L2)\n\n'+
      '[绝对路径](E:/src/Mirror.cpp#L1038)\n\n[网页](https://example.com/Mirror.cpp#L2)\n\n[不存在](./lost.py)')
    await write(dir, 'Mirror.cpp', '// 前文\r\n'.repeat(1035)+
      'void Mirror::Execute() {\r\n    auto body = GetBody();\r\n    if (!body) return;\r\n    update(body);\r\n}\r\n'+
      '// <img src=x onerror=alert(1)>\r\n'.repeat(30))
    await write(root, 'Mirror.h', 'class Mirror {\n    void Execute();\n};')
    window.showDirectoryPicker = async () => root
    window.open = url => { window.opened = url }
  })
  await page.getByLabel('打开文件夹',{exact:true}).click()
  await page.locator('.tree-row').getByRole('button',{name:'分析.md',exact:true}).click()
  const doc = page.locator('.preview-content')
  await expect(doc.locator('h1')).toHaveText('镜像特征')
  await doc.getByText('查看 Mirror.cpp，第1038行').click()
  const pane = page.locator('.source-pane')
  await expect(pane).toBeVisible()
  return { pane, doc }
}

test('read-only source pane jumps, folds, searches, reuses tabs and preserves the Markdown', async ({page}) => {
  const { pane, doc } = await fixture(page)
  const target = pane.locator('.source-row.target')
  await expect(target).toHaveAttribute('data-source-line','1038')
  await expect(target.locator('.hljs-keyword').first()).toHaveText('if')
  await expect(pane.locator('img,textarea,[contenteditable]')).toHaveCount(0)
  const row = await target.boundingBox(), area = await pane.locator('code').boundingBox()
  expect(Math.abs(row.y+row.height/2 - area.y-area.height/2)).toBeLessThan(3)
  expect(area.x).toBeGreaterThan((await doc.boundingBox()).x)
  await pane.getByLabel('折叠或展开第 1036 行').click()
  await expect(target).toBeHidden()
  await page.keyboard.press('Control+f')
  const find = pane.getByLabel('查找当前源码')
  await find.fill('if (!body)')
  await expect(target).toBeVisible()
  await expect(target.locator('.preview-search-current').first()).toHaveText('if')
  await find.fill('前文')
  await expect(pane.locator('.find-strip')).toContainText('1 / 1035')
  await find.press('Shift+Enter')
  await expect(pane.locator('.find-strip')).toContainText('1035 / 1035')
  await find.press('Escape')
  await doc.getByText('查看定义').click()
  await expect(target).toHaveCount(2)
  await expect(pane.getByRole('tab')).toHaveCount(1)
  await doc.getByText('头文件').click()
  await expect(pane.getByRole('tab')).toHaveCount(2)
  await expect(target).toHaveText('    void Execute();')
  await page.keyboard.press('Control+a')
  expect(await page.evaluate(() => getSelection().toString().trim())).toBe('class Mirror {\n    void Execute();\n};')
  await page.keyboard.press('Alt+n')
  await expect(pane).toHaveClass(/light/)
  await expect(target.locator('.hljs-type').first()).not.toHaveCSS('color','rgb(255, 123, 114)')
  await pane.getByLabel('重新读取源码').click()
  await page.keyboard.press('Control+w')
  await expect(pane.getByRole('tab')).toHaveText('Mirror.cpp')
  await expect(target).toHaveCount(2)
  await doc.getByText('绝对路径').click()
  await expect(page.getByText(/浏览器无法读取绝对路径/)).toBeVisible()
  await doc.getByText('网页').click()
  expect(await page.evaluate(() => window.opened)).toBe('https://example.com/Mirror.cpp#L2')
  await doc.getByText('不存在').click()
  await expect(page.getByText(/找不到链接中的源码文件/)).toBeVisible()
  await pane.getByLabel('关闭源码分屏').click()
  await expect(pane).toHaveCount(0)
  await page.keyboard.press('Alt+v')
  await expect(page.locator('.editor-textarea:visible')).toHaveValue(/\\\(\.\/代码%201\/Mirror.cpp#L1038\)/)
})

test('narrow screens stack the code below the readable preview', async ({page}) => {
  const { pane, doc } = await fixture(page)
  await page.setViewportSize({width:820,height:720})
  await expect(pane).toBeInViewport()
  const a = await doc.boundingBox(), b = await pane.boundingBox()
  expect(b.y).toBeGreaterThanOrEqual(a.y+a.height)
  await pane.getByText('第 1038 行').click()
  await expect(pane.locator('.target')).toBeInViewport()
})
