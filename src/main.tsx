import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { startFileMirror } from './fileStore';
// Polices embarquées dans l'appli (pas de requête à Google Fonts, marche hors ligne).
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './index.css';

// Noobtrack.exe: data copied to the "donnees" folder; put back first if this browser is empty.
startFileMirror().then((m) => {
  if (m === 'restored') { window.location.reload(); return; }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});

// Installable app: the service worker only runs on the built version (npm run build + preview),
// never in development, where files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
