import { createRoot } from 'react-dom/client';
import App from './App';
import { hydrate } from './lib/store';
import { startBridge } from './lib/bridge';
import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github.css';
import './styles.css';
import './theme.css';
import './components/renderers/dialog.css';

hydrate().then(() => {
  createRoot(document.getElementById('root')!).render(<App />);
  startBridge();
});
