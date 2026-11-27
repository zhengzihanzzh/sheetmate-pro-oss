import { useStore } from './store';
import type { PaneId } from './types';

export const scrollRegistry = new Map<PaneId, HTMLElement>();
let syncing = false;

export function onPaneScroll(id: PaneId, el: HTMLElement) {
  if (syncing) return;
  const { compare } = useStore.getState();
  if (!compare.syncScroll || !compare.result) return;
  const { a, b } = compare.result;
  if (id !== a && id !== b) return;
  const other = scrollRegistry.get(id === a ? b : a);
  if (!other) return;
  const max = el.scrollHeight - el.clientHeight;
  const ratio = max > 0 ? el.scrollTop / max : 0;
  syncing = true;
  other.scrollTop = ratio * (other.scrollHeight - other.clientHeight);
  requestAnimationFrame(() => (syncing = false));
}
