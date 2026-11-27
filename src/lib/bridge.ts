import { handleIncoming, useStore } from './store';
import type { CellRef } from './types';

interface RawData {
  isSheet: boolean;
  content: string;
  cell: string;
  token: string;
  tokenType: string;
  sheetId: string;
  sheetName: string;
  url: string;
  title: string;
}

let activeTabId: number | null = null;

function onData(tabId: number, d: RawData) {
  if (tabId !== activeTabId) return;
  const cell: CellRef | null = d.isSheet
    ? { token: d.token, tokenType: d.tokenType, sheetId: d.sheetId, sheetName: d.sheetName, cell: d.cell, url: d.url, title: d.title }
    : null;
  handleIncoming({ isSheet: d.isSheet, cell, content: d.content ?? '', tabId });
}

async function refreshActive() {
  let tab: chrome.tabs.Tab | undefined;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch {
    return;
  }
  activeTabId = tab?.id ?? null;
  if (!tab?.id || !tab.url || !/^https:\/\//.test(tab.url)) {
    useStore.setState({ live: { isSheet: false, cell: null, content: '', tabId: tab?.id ?? null } });
    return;
  }
  const tabId = tab.id;
  const ask = async () => {
    const r = (await chrome.tabs.sendMessage(tabId, { type: 'sm:get' })) as { ok: boolean; data: RawData } | undefined;
    if (r?.ok) onData(tabId, r.data);
  };
  try {
    await ask();
  } catch {
    // Content script not present (tab opened before install / extension reloaded): inject it.
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      setTimeout(() => ask().catch(() => {}), 400);
    } catch {
      useStore.setState({ live: { isSheet: false, cell: null, content: '', tabId } });
    }
  }
}

export function startBridge() {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (msg && msg.type === 'sm:cell' && sender.tab?.id != null) onData(sender.tab.id, msg.data as RawData);
    return false;
  });
  chrome.tabs.onActivated.addListener(() => refreshActive());
  chrome.tabs.onUpdated.addListener((id, info) => {
    if (id === activeTabId && (info.status === 'complete' || info.url)) refreshActive();
  });
  chrome.windows?.onFocusChanged?.addListener(() => refreshActive());
  refreshActive();
}

export function refreshNow() {
  refreshActive();
}
