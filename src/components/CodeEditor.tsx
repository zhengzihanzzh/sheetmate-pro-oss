import { useEffect, useRef } from 'react';
import { EditorState, Compartment, StateEffect, StateField, ChangeSet, Transaction, Annotation as CMAnnotation } from '@codemirror/state';
import { EditorView, Decoration, DecorationSet, keymap, lineNumbers, highlightActiveLine, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle, HighlightStyle, bracketMatching, foldGutter } from '@codemirror/language';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import { markdown } from '@codemirror/lang-markdown';
import { searchKeymap } from '@codemirror/search';
import { useStore } from '../lib/store';

export interface DecoSpec {
  from: number;
  to: number;
  cls: string;
}

export interface CodeEditorProps {
  value: string;
  editable: boolean;
  wrap: boolean;
  lineNumbers: boolean;
  lang: 'json' | 'xml' | 'markdown' | 'none';
  fontSize: number;
  decos: DecoSpec[];
  scrollTo?: { from: number; to: number; seq: number } | null;
  onChange?: (text: string, changes: ChangeSet) => void;
  onSelectionEnd?: (from: number, to: number, rect: DOMRect | null) => void;
  onHoverPos?: (pos: number | null, x: number, y: number) => void;
  onView?: (view: EditorView | null) => void;
}

const setDecos = StateEffect.define<DecorationSet>();
const decoField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    value = value.map(tr.changes);
    for (const e of tr.effects) if (e.is(setDecos)) value = e.value;
    return value;
  },
  provide: (f) => EditorView.decorations.from(f)
});

const external = CMAnnotation.define<boolean>();

function langExt(lang: CodeEditorProps['lang']) {
  if (lang === 'json') return json();
  if (lang === 'xml') return xml();
  if (lang === 'markdown') return markdown();
  return [];
}

const darkSyntaxColors: Record<string, string> = { '#708': '#bc9cff', '#219': '#80aaff', '#164': '#9cdaac', '#a11': '#ffae32', '#e40': '#ff936b', '#00f': '#80aaff', '#30a': '#bc9cff', '#940': '#ffae32', '#085': '#9cdaac', '#a50': '#ff936b', '#c00': '#ff8c86' };
const darkHighlights = HighlightStyle.define(defaultHighlightStyle.specs.map(spec => ({ ...spec, ...(spec.color ? { color: darkSyntaxColors[spec.color] || '#cbd4e4' } : {}) })));

function themeExt(fontSize: number, dark: boolean) {
  return [EditorView.theme({
    '&': { fontSize: `${fontSize}px`, height: '100%', color: 'var(--text)', backgroundColor: 'var(--panel)' },
    '.cm-scroller': { fontFamily: 'SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace', lineHeight: '1.55' },
    '.cm-content': { padding: '6px 0' },
    '.cm-gutters': { fontSize: `${Math.max(6, fontSize - 2)}px`, backgroundColor: 'var(--subtle)', color: 'var(--text-3)', borderColor: 'var(--border)' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: dark ? '#ffffff08' : '#00000005' },
    '.cm-cursor': { borderLeftColor: 'var(--text)' }
  }, { dark }), syntaxHighlighting(dark ? darkHighlights : defaultHighlightStyle, { fallback: true })];
}

function buildDecos(decos: DecoSpec[], len: number): DecorationSet {
  const ranges = decos
    .filter((d) => d.to > d.from && d.from >= 0 && d.to <= len)
    .map((d) => Decoration.mark({ class: d.cls }).range(d.from, d.to));
  return Decoration.set(ranges, true);
}

export default function CodeEditor(props: CodeEditorProps) {
  const theme = useStore(s => s.settings.theme);
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const comps = useRef({ editable: new Compartment(), wrap: new Compartment(), lines: new Compartment(), lang: new Compartment(), theme: new Compartment() });

  useEffect(() => {
    const c = comps.current;
    const p = propsRef.current;
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: p.value,
        extensions: [
          history(),
          drawSelection(),
          highlightActiveLine(),
          bracketMatching(),
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap.filter((k) => k.key !== 'Mod-f'), indentWithTab]),
          decoField,
          c.editable.of([EditorView.editable.of(p.editable), EditorState.readOnly.of(!p.editable)]),
          c.wrap.of(p.wrap ? EditorView.lineWrapping : []),
          c.lines.of(p.lineNumbers ? [lineNumbers(), foldGutter()] : []),
          c.lang.of(langExt(p.lang)),
          c.theme.of(themeExt(p.fontSize, theme === 'dark')),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((t) => t.annotation(external))) {
              propsRef.current.onChange?.(u.state.doc.toString(), u.changes);
            }
          }),
          EditorView.domEventHandlers({
            mouseup: (_e, v) => {
              setTimeout(() => {
                const sel = v.state.selection.main;
                if (sel.empty) {
                  propsRef.current.onSelectionEnd?.(sel.from, sel.to, null);
                  return;
                }
                const a = v.coordsAtPos(sel.from);
                const b = v.coordsAtPos(sel.to);
                const rect = a && b ? new DOMRect(Math.min(a.left, b.left), a.top, Math.abs(b.right - a.left) || 1, b.bottom - a.top) : null;
                propsRef.current.onSelectionEnd?.(sel.from, sel.to, rect);
              }, 0);
              return false;
            },
            mousemove: (e, v) => {
              const pos = v.posAtCoords({ x: e.clientX, y: e.clientY }, false);
              propsRef.current.onHoverPos?.(pos, e.clientX, e.clientY);
              return false;
            },
            mouseleave: (e) => {
              propsRef.current.onHoverPos?.(null, e.clientX, e.clientY);
              return false;
            }
          })
        ]
      })
    });
    viewRef.current = view;
    propsRef.current.onView?.(view);
    return () => {
      propsRef.current.onView?.(null);
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // external value sync
  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    const cur = v.state.doc.toString();
    if (cur !== props.value) {
      v.dispatch({ changes: { from: 0, to: cur.length, insert: props.value }, annotations: [external.of(true), Transaction.addToHistory.of(false)] });
    }
  }, [props.value]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: comps.current.editable.reconfigure([EditorView.editable.of(props.editable), EditorState.readOnly.of(!props.editable)])
    });
  }, [props.editable]);
  useEffect(() => {
    viewRef.current?.dispatch({ effects: comps.current.wrap.reconfigure(props.wrap ? EditorView.lineWrapping : []) });
  }, [props.wrap]);
  useEffect(() => {
    viewRef.current?.dispatch({ effects: comps.current.lines.reconfigure(props.lineNumbers ? [lineNumbers(), foldGutter()] : []) });
  }, [props.lineNumbers]);
  useEffect(() => {
    viewRef.current?.dispatch({ effects: comps.current.lang.reconfigure(langExt(props.lang)) });
  }, [props.lang]);
  useEffect(() => {
    viewRef.current?.dispatch({ effects: comps.current.theme.reconfigure(themeExt(props.fontSize, theme === 'dark')) });
  }, [props.fontSize, theme]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({ effects: setDecos.of(buildDecos(props.decos, v.state.doc.length)) });
  }, [props.decos, props.value]);

  useEffect(() => {
    const v = viewRef.current;
    const s = props.scrollTo;
    if (!v || !s) return;
    const len = v.state.doc.length;
    const from = Math.min(s.from, len);
    v.dispatch({ effects: EditorView.scrollIntoView(from, { y: 'center' }) });
  }, [props.scrollTo?.seq]);

  return <div className="cm-host" ref={host} />;
}
