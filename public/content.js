// SheetMate Pro content script: watches the Feishu / Lark sheet formula bar and reports the selected cell.
(() => {
  if (window.__sheetmateProInjected) return;
  window.__sheetmateProInjected = true;

  const isCandidate = () => /\/(sheets|wiki|sheet)\//.test(location.pathname);

  function textOf(el) {
    if (!el) return '';
    if (!el.querySelector('br,div,p')) return el.textContent || '';
    let out = '';
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) out += child.nodeValue;
        else if (child.nodeType === 1) {
          const tag = child.tagName;
          if (tag === 'BR') { out += '\n'; continue; }
          const block = tag === 'DIV' || tag === 'P';
          if (block && out.length && !out.endsWith('\n')) out += '\n';
          walk(child);
        }
      }
    };
    walk(el);
    return out;
  }

  function readSheetName() {
    const sels = [
      '.sheet-tab-item.active', '.sheet-tab.active', '[class*="sheet-tab"][class*="active"]',
      '[class*="sheetTab"][class*="active"]', '[class*="tab-item"][class*="selected"]', '[role="tab"][aria-selected="true"]'
    ];
    for (const s of sels) {
      try {
        const el = document.querySelector(s);
        const t = el && (el.getAttribute('title') || el.textContent || '').trim();
        if (t && t.length < 80) return t;
      } catch (e) { /* ignore */ }
    }
    return '';
  }

  function read() {
    let cell = '';
    const mapEl = document.querySelector('.formulabar__map.layout-row') || document.querySelector('[class*="formulabar__map"]');
    if (mapEl) cell = (mapEl.textContent || '').trim();
    if (!cell) {
      const nameBox = document.querySelector('[class*="formulabar"] input, [class*="name-box"] input');
      if (nameBox) cell = (nameBox.value || '').trim();
    }
    const contentEl = document.querySelector('.gcsj-func-normal-text');
    const content = contentEl ? textOf(contentEl) : '';
    const url = new URL(location.href);
    const m = url.pathname.match(/\/(sheets|wiki|sheet)\/([A-Za-z0-9]+)/);
    return {
      isSheet: !!(contentEl || mapEl),
      content,
      cell,
      token: m ? m[2] : '',
      tokenType: m ? m[1] : '',
      sheetId: url.searchParams.get('sheet') || '',
      sheetName: readSheetName(),
      url: location.href,
      title: document.title
    };
  }

  function start() {
    let last = '';
    const send = (force) => {
      let data;
      try { data = read(); } catch (e) { return; }
      const sig = JSON.stringify([data.isSheet, data.cell, data.sheetId, data.content]);
      if (!force && sig === last) return;
      last = sig;
      try { chrome.runtime.sendMessage({ type: 'sm:cell', data }).catch(() => {}); } catch (e) { /* extension reloaded */ }
    };
    setInterval(() => send(false), 300);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) send(true); });
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === 'sm:get') {
        try { sendResponse({ ok: true, data: read() }); } catch (e) { sendResponse({ ok: false }); }
        return true;
      }
      return false;
    });
    send(true);
  }

  if (isCandidate()) {
    start();
  } else {
    // SPA navigation: re-check for a while
    let checks = 0;
    const t = setInterval(() => {
      checks++;
      if (isCandidate()) { clearInterval(t); start(); } else if (checks > 600) clearInterval(t);
    }, 1000);
  }
})();
