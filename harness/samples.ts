const md = `# 标题一\n\n这是一段 **Markdown** 文本，包含 \`行内代码\` 和[链接](https://example.com)。\n\n- 列表项 A\n- 列表项 B\n\n> 引用内容：模型输出质量评估\n\n| 列1 | 列2 |\n|---|---|\n| 甲 | 乙 |\n\n公式：$E=mc^2$\n\n\`\`\`python\nprint("hello")\n\`\`\`\n\n\`\`\`mermaid\ngraph TD\n  A[开始] --> B{判断}\n  B -->|是| C[结束]\n\`\`\``;
const md2 = md.replace('模型输出质量评估', '模型输出质量对比').replace('列表项 B', '列表项 C');
const json = JSON.stringify({ id: 1, name: '测试', tags: ['a', 'b'], nested: JSON.stringify({ inner: true, msg: '嵌套 JSON 字符串' }), text: '第一行\n第二行 **加粗**', score: 9.5, ok: null });
const json2 = JSON.stringify({ name: '测试2', id: 1, tags: ['a', 'c'], score: 8.5, ok: true });
const escaped = '# 转义的 Markdown\\n\\n第一段文字\\n\\n- 项目一\\n- 项目二\\n\\n**结束**';
const xml = '<?xml version="1.0"?><root><item id="1">苹果</item><item id="2"><name>香蕉</name><price>3.5</price></item><!-- 注释 --></root>';
const dialog = JSON.stringify([{ role: 'system', content: '你是一个助手' }, { role: 'user', content: '你好，请介绍一下自己' }, { role: 'assistant', content: '<think>用户在打招呼</think>你好！我是 **AI 助手**。' }]);
const mermaid = 'sequenceDiagram\n  Alice->>Bob: 你好\n  Bob-->>Alice: 收到';
const html = '<!DOCTYPE html><html><body><h2 id="t">HTML 预览</h2><button onclick="document.getElementById(\'t\').textContent=\'脚本可运行\'">点我</button></body></html>';
const video = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
const audio = 'https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3';
const images = 'https://interactive-examples.mdn.mozilla.net/media/cc0-images/grapefruit-slice-332-332.jpg';
const tsv = '姓名\t分数\t备注\n张三\t90\t良好\n李四\t85\t一般';
const samples: [string, string][] = [
  ['B2 Markdown', md], ['B3 Markdown(改)', md2], ['C2 JSON', json], ['C3 JSON2', json2], ['D2 转义文本', escaped], ['D3 XML', xml],
  ['E2 对话', dialog], ['E3 Mermaid', mermaid], ['F2 HTML', html], ['F3 视频', video], ['F4 音频', audio], ['F5 图片', images], ['G2 TSV', tsv]
];
const side = document.getElementById('side')!;
(window as any).samples = samples;
samples.forEach(([label, content]) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => (window as any).feed(label.split(' ')[0], content);
  side.appendChild(b);
});
const w = document.createElement('div');
w.innerHTML = '<hr>宽度 <input id="w" type="range" min="320" max="1400" value="520">';
side.appendChild(w);
(document.getElementById('w') as HTMLInputElement).oninput = (e) => document.documentElement.style.setProperty('--w', (e.target as HTMLInputElement).value + 'px');
