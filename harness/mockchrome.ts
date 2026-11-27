// Minimal chrome.* mock so the local-only side panel can run as a normal web page.
const store: Record<string, unknown> = JSON.parse(localStorage.getItem('mock-chrome-storage') || '{}');
const save = () => localStorage.setItem('mock-chrome-storage', JSON.stringify(store));

(window as any).chrome = {
  runtime: {
    getURL: (path: string) => '/' + path,
    onMessage: { addListener() {} },
    sendMessage: () => Promise.resolve()
  },
  storage: {
    local: {
      async get(key: string | string[] | null) {
        if (key === null) return { ...store };
        if (Array.isArray(key)) return Object.fromEntries(key.filter(item => item in store).map(item => [item, store[item]]));
        return key in store ? { [key]: store[key] } : {};
      },
      async set(value: Record<string, unknown>) {
        Object.assign(store, value);
        save();
      },
      async remove(key: string | string[]) {
        (Array.isArray(key) ? key : [key]).forEach((item) => delete store[item]);
        save();
      }
    }
  },
  tabs: {
    query: async () => [],
    sendMessage: async () => undefined,
    onActivated: { addListener() {} },
    onUpdated: { addListener() {} }
  },
  windows: { onFocusChanged: { addListener() {} } },
  scripting: { executeScript: async () => [] }
};
