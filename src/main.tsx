import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Gate from './components/vault/Gate';
import { ThemeProvider } from './theme';
// Polices embarquées dans l'appli (pas de requête à Google Fonts, marche hors ligne).
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './index.css';

const root = createRoot(document.getElementById('root')!);
/** The app itself loads once the data can be read: its files read them as soon as they load. */
async function openApp() {
  const { default: App } = await import('./App');
  root.render(<StrictMode><App /></StrictMode>);
}
root.render(<StrictMode><ThemeProvider><Gate onOpen={openApp} /></ThemeProvider></StrictMode>);

// Installable app: the service worker only runs on the built version (npm run build + preview),
// never in development, where files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
