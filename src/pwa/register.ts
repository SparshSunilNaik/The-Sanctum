import { useSession } from '../state/session';

/** Register the Workbox service worker in production builds only. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      registerSW({
        immediate: true,
        onOfflineReady() {
          useSession.getState().notify('Sanctum is ready to open offline.');
        },
      });
    })
    .catch(() => undefined);
}
