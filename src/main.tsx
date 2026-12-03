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
import { initAuth } from './auth/store';
import { waitAtDoor } from './auth/arrival';

async function boot() {
  // Check the front-door key in parallel with everything else.
  void initAuth();
  // Load preferences and the last location before the first frame so the
  // house opens exactly as it was left, once you are through the door.
  await Promise.race([Promise.all([hydratePrefs(), restoreLocation()]), new Promise((r) => setTimeout(r, 1500))]);
  waitAtDoor();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  registerServiceWorker();
}

void boot();
