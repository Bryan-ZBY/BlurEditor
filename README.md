# MDViewer

MDViewer 是一款本地 Markdown 编辑阅读器，提供 Windows 桌面版和可离线使用的单文件 HTML。两版共用 Vue 3 编辑器，支持多标签、编辑与阅读切换、分栏预览、文档大纲、代码高亮、Mermaid、全文搜索和八套外观主题。

## 选择版本

| 文件 | 适用场景 |
| --- | --- |
| `release/MDViewer.exe` 或 `release/MDViewer-1.2.2.exe` | Windows x64 便携版。可直接运行或把文件拖到程序图标上，需要 WebView2 运行时 |
| `release/MDViewer-Setup.exe` | Windows x64 安装版。注册 `.md` 和 `.markdown` 打开方式，可在系统设置中选择默认应用 |
| `release/MDViewer.html` 或 `dist/index.html` | Chrome 或 Edge 单文件版，直接读写需要浏览器文件访问权限。浏览器可能会在下次使用时重新请求权限 |

如果旧版便携程序正在运行，可用 `npm run build:installer -- --versioned` 生成带版本号的便携程序。启动新版前请先保存文档并退出旧版。

打包文件位于本机构建目录，不随源码提交。使用安装版前请核对来源，当前安装包与便携版均未签名。

## 开始使用

1. 点击左上角「打开文件」选择本机 Markdown 或纯文本。打开非空文档后默认进入阅读模式，按 `Alt+V` 开始编辑。
2. 按 `Ctrl+S` 保存到原件。新文档和工作区笔记首次写入磁盘时选择目标位置。工作区原笔记保留，后续编辑磁盘标签不会同步回原笔记。
3. 点击文件夹图标打开目录，在左侧展开子目录，输入关键词查找文件名和正文。搜索递归遍历目录，每篇显示首个命中，最多显示 200 篇。默认跳过 `.git`、`.svn` 和 `node_modules`。点击刷新可重新读取目录。
4. 在目录树的「…」菜单中新建文件、文件夹或创建副本。桌面版还可以重命名、移动、定位和移入系统回收站。移动及重命名前请先关闭相关文档。为保护未显示的文件，只能删除空目录。跨磁盘移动可能失败。
5. 用 `![示例](./images/example.png)` 引用图片，用 `[设计说明](./设计说明.md)` 打开关联文档。在编辑区域粘贴 PNG 截图，会立即在文档旁的 `images` 文件夹中创建图片并插入相对路径。放弃正文修改不会自动删除图片。
6. HTML 版请通过「打开文件夹」授权访问相对路径图片、关联文档和截图目录。桌面版单独打开文件时可以读取同目录及其下级的关联文档和图片，修改关联文档时请打开所在目录或通过另存为选择文件。桌面版外部网页链接点击后复制到剪贴板。

## 外观主题

点击工具栏里的调色板图标，可以预览八套配色。点击缩略图应用主题，或用方向键移动焦点、按 Enter 选中。按 Esc 可退出选择。没有打开文档时，调色板位于空白页右上角。

首次打开时默认使用墨黑。已经选过主题会保留原设置，旧版的竹青和松夜分别切换至素纸和石墨。大屏下可按 `Alt+Z` 进入禅模式，正文每行最多约 46 个汉字。普通阅读和分栏模式沿用你设置的页面宽度。

| 配色 | 深色 | 浅色 |
| --- | --- | --- |
| 黑白 | 墨黑 | 素纸 |
| 灰阶 | 石墨 | 银灰 |
| 淡紫强调 | 薰衣草 | 雾白 |
| 蓝色强调 | 深海 | 云蓝 |

按 `Alt+N` 或 `Alt+L` 可以按表格从左到右逐行切换，按 `Ctrl+K` 可直接搜索主题名。主题选择保存在本机。切换后代码高亮和 Mermaid 图表会同步变化，导出的 HTML 也沿用当前配色。

## 磁盘和工作区

- **磁盘** 面向原始文件。支持 `.md`、`.markdown`、`.mdown`、`.mdx` 和 `.txt`，均按文本读取并按 Markdown 预览，MDX 不执行组件代码。单文件读写上限为 32 MiB。桌面版支持本地盘路径，不支持 UNC 网络路径和符号链接。
- **工作区** 保留原有文件树、收藏、回收站、导入、导出和 JSON 备份。旧版笔记仍保存在原浏览器、原页面对应的本地存储里。迁移时请从原页面「导出工作区备份」，在新版「工作区」中导入。合并可以保留当前笔记。工作区备份不含磁盘原件。
- **最近打开与恢复** 使用本机 IndexedDB 缓存最近项目、未保存修改和桌面标签。桌面版还会在应用本地数据目录保存最近授权的文件和目录路径。重新启动桌面版时恢复上次目录，未指定打开目标时恢复磁盘标签。异常退出后可恢复的草稿将独立打开，请核对后另存为。草稿有短暂写入延迟，清理应用或浏览器数据可能丢失这些记录。重要文件仍应定期备份。
- **冲突保护** 自动保存默认关闭，打开后停止输入约 1.5 秒才保存已关联文件。每约 3 秒及窗口重新获得焦点时检查打开文件的变化，保存前再次比较磁盘字节。发现外部修改会暂停自动保存，手动保存可取消、重新加载或覆盖，建议先另存副本。桌面版通过同目录临时文件写入后替换，HTML 版使用浏览器可写文件流。
- **编码与换行** 优先按 UTF-8 或 UTF-8 BOM 读取，无法按 UTF-8 解码时尝试 GB18030 并验证字节往返，可处理常见 GBK 中文文本。无法无损解码的文件会被拒绝。纯 ASCII 文件和同时符合多种编码的内容无法可靠区分。修改后保存保留识别出的编码和首个换行样式，混合换行会按该样式统一。
- **预览** 使用 DOMPurify 清理 Markdown 生成的 HTML，Mermaid 使用严格模式。磁盘文档的预览阻止远程图片。导出的 HTML 内嵌当前主题的代码高亮样式。打开导出文件时，Mermaid 图表仍需联网加载渲染库。

## 常用快捷键

| 快捷键 | 功能 |
| --- | --- |
| Ctrl+N / Ctrl+O / Ctrl+Shift+O | 新建磁盘文档、打开文件、打开目录 |
| Ctrl+S / Ctrl+Shift+S | 保存、另存为 |
| Ctrl+F / Ctrl+Shift+F | 当前文档查找、目录搜索 |
| Ctrl+K 或 Alt+G | 全局命令与搜索 |
| Ctrl+B / Ctrl+W / Ctrl+Tab | 收起侧栏、关闭标签、切换标签 |
| Alt+V / Alt+S / Alt+Z | 阅读与编辑、分栏、禅模式 |
| Alt+H / Alt+N / Alt+L | 大纲、下一主题、上一主题 |
| Ctrl+Z / Ctrl+Y | 撤销、重做 |

部分组合键可能由浏览器或 Windows 优先接收，请使用对应按钮。阅读模式下按 `?` 查看完整说明。

## 开发、构建和测试

前端建议使用 Node.js 22 或更新版本和 npm。桌面构建还需要 Windows x64、Visual Studio C++ 生成工具及 Windows SDK、Rust stable MSVC 和 WebView2。首次构建需联网下载依赖和 NSIS 打包工具。

```powershell
npm ci
npm run dev
npm run build
npm run build:desktop
npm run build:installer
```

- `npm run build` 生成 `dist/index.html`。
- 网页标签和侧栏共用 `favicon.svg`。修改图标后运行 `npm run icons`，将生成的 `src-tauri/icons/icon.ico`、`src-tauri/icons/icon.png` 与 SVG 一起提交。桌面程序和安装包共用这份多尺寸 ICO。
- `npm run build:desktop` 构建 `release/MDViewer.exe` 与 `release/MDViewer.html`。
- `npm run build:installer` 同时生成两种便携文件和 `release/MDViewer-Setup.exe`。
- `npm test` 测试文件编码、换行及非法文件名。
- `npm run test:ui` 要求先构建 HTML，并安装 Chrome。使用隔离的浏览器文件系统测试原地写入、另存为、冲突、截图及预览。
- `cargo test --release --manifest-path src-tauri/Cargo.toml` 验证 Rust 路径授权和临时文件写入。
- `npm run test:desktop` 要求已构建桌面程序且未运行其他 MDViewer 实例。测试通过独立 WebView2 配置和临时目录操作真实磁盘文件。

## 代码入口

| 模块 | 职责 |
| --- | --- |
| `src/App.vue` | 工作区和磁盘标签切换、快捷键、关闭保护 |
| `src/components/DiskExplorer.vue` | 真实目录、搜索、文件操作和最近记录 |
| `src/components/Editor.vue` | 编辑、阅读、查找、相对资源和文件状态 |
| `src/composables/useDiskFiles.js` | 磁盘文档生命周期、外部修改、保存与恢复 |
| `src/composables/useFileSystem.js` | 工作区笔记、导入导出和备份 |
| `src/services/` | 文件访问适配、字符编码、IndexedDB 与预览净化 |
| `src-tauri/src/` | Windows 文件访问、路径校验、单实例和启动参数 |
