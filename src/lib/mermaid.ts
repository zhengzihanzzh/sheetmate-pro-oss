let mermaidPromise: Promise<typeof import('mermaid')['default']> | null = null;
let counter = 0;

function load() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((m) => {
      m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default', fontFamily: 'inherit' });
      return m.default;
    });
  }
  return mermaidPromise;
}

let chain: Promise<unknown> = Promise.resolve();

/** Render mermaid code to an SVG string. Calls are serialized because mermaid uses global state. */
export function renderMermaid(code: string): Promise<string> {
  const run = async () => {
    const mermaid = await load();
    const id = `sm-mermaid-${++counter}`;
    try {
      const { svg } = await mermaid.render(id, code.trim());
      return svg;
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById('d' + id)?.remove();
    }
  };
  const p = chain.then(run, run);
  chain = p.catch(() => undefined);
  return p;
}
