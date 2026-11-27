import { handleIncoming, useStore } from '../src/lib/store';
import { resolveContent } from '../src/lib/detect';

(window as any).__sm = { handleIncoming, useStore, resolveContent };
(window as any).feed = (cell: string, content: string, sheetName = 'Sheet1') =>
  handleIncoming({
    isSheet: true,
    content,
    tabId: 1,
    cell: { token: 'shtTEST', tokenType: 'sheets', sheetId: 's1', sheetName, cell, url: 'https://example.com/sheets/shtTEST', title: '测试表格' }
  });
