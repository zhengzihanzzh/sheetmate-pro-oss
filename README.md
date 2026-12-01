# SheetMate Pro

飞书电子表格的纯本地 Chrome 侧边栏扩展。在表格里选中单元格，扩展把该单元格的内容按 Markdown、JSON、XML、HTML、图表、对话、图片/音频/视频、表格等类型渲染出来，并提供多窗口并行预览、跨窗口搜索、内容对比、标注和本地草稿编辑。

- 当前版本：v1.3.1，历史变更见 [CHANGELOG.md](CHANGELOG.md)
- 技术栈：TypeScript + React + Vite，Manifest V3

## 安装

源码仓库不包含预构建的 `dist/`，需要先在本机构建：

```bash
npm ci            # 安装依赖
npm run build     # 类型检查 + 产出 dist/
```

1. Chrome 地址栏打开 `chrome://extensions`，开启右上角「开发者模式」（若浏览器受企业策略管理，未打包扩展的加载可能被策略禁止，需联系管理员放行）。
2. 点「加载已解压的扩展程序」，选择构建产出的 `dist/` 文件夹（该目录内含 `manifest.json`）。
3. 打开飞书电子表格页面，点浏览器工具栏上的 SheetMate Pro 图标，侧边栏出现。
4. 在表格里点选单元格，内容进入当前激活的窗口。

预构建包见 Releases：<https://github.com/zhengzihanzzh/sheetmate-pro-oss/releases>（文件名 `SheetMate-Pro-v1.3.1-chrome.zip`）；解压后加载其中含 `manifest.json` 的 `dist/` 目录，即可跳过本地构建。

扩展无需单独登录飞书；若打开的表格需要登录，先在浏览器中完成飞书登录，并确认拥有该表格的打开权限。

> 本扩展沿用固定扩展公钥（固定扩展 ID）。同一 Chrome 配置下，同 ID 扩展的本地草稿、标注等存储是共享的；若本机已加载同 ID 的其他版本，替换或重新加载前请先从标注面板导出 JSON，避免覆盖或冲突。

确认装好：侧边栏出现 A–F 窗口与工具栏，激活窗口显示刚选中的单元格文本。若提示未检测到表格，刷新页面，或点侧边栏底部的「重新检测」。

## 工作原理

一条单向、本地优先的链路：

| 环节 | 文件 | 作用 |
| --- | --- | --- |
| 内容脚本 | `public/content.js` | 注入所有 `https` 页面（`document_idle`），读取飞书表格页面 DOM 中选中单元格的坐标、文本与页面元信息，经 `chrome.runtime` 消息发出 |
| 后台 | `public/background.js` | service worker，打开侧边栏、转发消息 |
| 侧边栏 UI | `sidepanel.html` + `src/` | React 应用：类型识别、渲染、多窗口布局、搜索、对比、标注、本地草稿 |
| 本地状态 | `chrome.storage.local`（键前缀 `sm:`） | 窗口布局、设置、草稿、标注、渲染类型记忆 |

## 权限与联网边界

- 扩展没有业务后端，也没有遥测；不调用飞书 OpenAPI，不主动上传表格数据、草稿或标注，也没有写回表格的能力。
- 内容脚本和侧边栏之间只通过 `chrome.runtime` 消息通信；状态保存在浏览器扩展本地存储中。
- **预览会加载单元格内容里引用的远程资源。** 当单元格内容是网页地址、HTML、远程图片/音频/视频链接时，预览 iframe、`<img>`、`<video>`、`<audio>` 会按这些地址请求对应资源；沙箱 HTML 中的脚本可以按其自身逻辑发起网络请求，扩展不会把本地草稿或标注附加到这些请求上。不要预览来源不可信的单元格内容；可在 Chrome 站点权限中限制扩展可访问的网站范围。
- 权限范围（见 `public/manifest.json`）：`sidePanel`、`scripting`、`tabs`、`storage`、`unlimitedStorage`、`clipboardWrite`；主机权限为 `https://*/*`，内容脚本匹配 `https://*/*`，未按租户或域名做白名单限制。
- HTML 预览运行在扩展沙箱页内，沙箱 CSP 允许 `https:`、`data:`、`blob:` 来源及内联脚本/脚本求值；沙箱内页面的行为取决于被预览的 HTML 本身。

## 想改什么，去哪改

| 改动目标 | 位置 |
| --- | --- |
| 读取单元格的选择器、注入时机 | `public/content.js`、`manifest.json` 的 `content_scripts` |
| 侧边栏入口、权限、图标 | `public/manifest.json`、`public/icons/`、`public/background.js` |
| 内容类型自动识别（CSV/TSV、Markdown、JSON、XML、对话…） | `src/lib/detect.ts` |
| 各类型的渲染实现 | `src/components/renderers/`（`Basic.tsx`、`Structured.tsx`、`Media.tsx`、`Dialog.tsx`、`FrameViewport.tsx`） |
| 窗口布局、分栏、最大化 | `src/components/Layout.tsx`、`src/components/Pane.tsx` |
| 工具栏、字号与缩放 | `src/components/Toolbar.tsx`、`src/lib/appearance.ts` |
| 搜索与跨窗口定位 | `src/lib/textindex.ts` |
| 窗口对比（按字/词/行） | `src/components/CompareBar.tsx`、`src/lib/diff.ts`、`src/lib/scrollsync.ts` |
| 飘色标注与备注 | `src/components/AnnotationPanel.tsx`、`src/lib/annotate.ts` |
| 草稿编辑与持久化 | `src/components/CodeEditor.tsx`、`src/lib/store.ts` |
| 主题与配色 | `src/theme.css`、`src/styles.css` |
| 主界面装配与消息桥 | `src/App.tsx`、`src/lib/bridge.ts` |

## 本地开发

环境：Node.js 22 或更高（测试脚本用 `node --experimental-strip-types`）、Chrome 桌面版。

```bash
npm ci            # 安装依赖
npm run build     # 类型检查 + 产出 dist/
npm run dev       # vite build --watch，改动后自动重建 dist/
```

让 Chrome 生效：在 `chrome://extensions` 点该扩展的「重新加载」，再刷新飞书页面。只改了 `content.js` 时也必须刷新页面。

## 调试

- 侧边栏 UI：侧边栏空白处右键 →「检查」，或用 `chrome://extensions` 中该扩展的「检查视图」。
- 内容脚本：在飞书页面打开 DevTools Console，`content.js` 的日志在这里输出。
- 后台 service worker：`chrome://extensions` 中该扩展的「service worker」链接。
- 读不到单元格：确认当前页面是飞书电子表格（不是文档或多维表格）、单元格在可视区域、没有处于编辑态；必要时点「重新检测」。

## 测试与验证

```bash
npm test                    # 自测：DOM incoming、草稿、标注、搜索、对比
npm run typecheck           # 仅类型检查
npm run harness             # 生成 harness-dist/ 本地测试页（http://127.0.0.1:8765）
```

`harness/` 是纯本地测试工具，用模拟的 Chrome API 与单元格输入跑回归，不模拟 OAuth 或 OpenAPI。`verification/` 保留本地浏览器自动化的检查脚本与结果记录；仓库内样例数据均为合成 fixture，不包含真实表格内容；含真实评测资料的私有回归样例不随公开仓库发布。

## 隐私与数据边界

- 扩展无需单独登录；访问受限表格前，需在浏览器中完成飞书登录并有打开该表格的权限。
- 扩展没有业务后端或遥测，也不主动上传表格数据；不调用飞书 OpenAPI。
- 沙箱 HTML 中嵌入的脚本可以发出其自身的网络请求（见「权限与联网边界」），这部分行为取决于被预览的内容本身。
- 不修改飞书电子表格；扩展没有任何写回能力。
- 飘色和备注只保存在浏览器扩展的本地存储中，可从标注面板导出 JSON。
- 编辑内容是插件本地草稿，可复制到剪贴板，但不会写回表格。

## 当前限制

- **依赖页面 DOM**：单元格内容、坐标和工作表信息来自页面 DOM。飞书页面结构变化后，内容脚本的选择器可能需要更新。
- **只读工作流**：插件无法把编辑草稿、飘色或备注同步到飞书表格，也不会读取接口中的富文本、备注或公式信息。
- **页面可见内容**：读取结果以当前页面公式栏/编辑区域暴露的文本为准，可能与服务端完整富文本结构不同。
- **公式预览**：Markdown/LaTeX 公式仅作文本渲染预览；扩展不计算飞书原生表格公式，也不读取公式在服务端的计算结果。
- **本地范围**：标注和草稿不会跨浏览器或跨 Chrome 配置自动同步；标注可通过 JSON 手动导出。
- **音视频**：需要网页登录的资源或禁止跨域的视频可能无法截图；未检测到帧率时按 30fps 估算。

## 目录速览

- `public/`：`manifest.json`、`content.js`、`background.js`、`sandbox.js`、图标，以及随构建带入产物的许可证文件。
- `src/`：React 侧边栏源码（`components/`、`lib/`、样式）。
- `harness/`、`verification/`：本地测试工具与验证记录。
- `dist/`：`npm run build` 产出的可加载扩展目录，不随源码仓库提交。

## 许可证

- 项目源码以 MIT 许可证发布，见 [LICENSE](LICENSE)。
- 第三方组件的许可证与署名见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，各组件许可证文本归档在 `licenses-final/`。
- 许可证文件同时放在 `public/` 下；`npm run build` 会将其复制进 `dist/`，发布包不会遗漏许可证声明。
