import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import './styles/global.css';
import App from './App';
import { hydratePrefs } from './state/prefs';
import { restoreLocation } from './state/location';
import { registerServiceWorker } from './pwa/register';

async function boot() {
  // Load preferences and the last location before the first frame so the
  // house opens exactly as it was left.
  await Promise.race([Promise.all([hydratePrefs(), restoreLocation()]), new Promise((r) => setTimeout(r, 1500))]);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  registerServiceWorker();
}

void boot();
