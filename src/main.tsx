import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root is missing from index.html.');
}

createRoot(rootEl).render(<App />);
(window as Window & { __SOCIALPULSE_MOUNTED__?: boolean }).__SOCIALPULSE_MOUNTED__ = true;
