import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.VITE_DEMO_MODE === 'true') {
  const bar = document.createElement('div');
  bar.textContent = 'Versi demo. Jangan isi data asli. Data direset berkala.';
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#FFC247;color:#12231F;font-size:11px;font-weight:700;text-align:center;padding:2px;pointer-events:none';
  document.body.appendChild(bar);
}
