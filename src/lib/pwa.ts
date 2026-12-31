import { useSyncExternalStore } from 'react';
import { create } from 'zustand';

/** Chrome's own install question. It can be shown once, and only after a tap. */
interface InstallEvent extends Event { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
interface PwaState { install: InstallEvent | null; waiting: ServiceWorker | null }
export const usePwa = create<PwaState>(() => ({ install: null, waiting: null }));

export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPhones and iPads never ask. An iPad calls itself a Mac, but has a touch screen. */
export const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export const install = async () => {
  const event = usePwa.getState().install;
  if (!event) return;
  usePwa.setState({ install: null });
  await event.prompt();
};

const listen = (change: () => void) => {
  window.addEventListener('online', change);
  window.addEventListener('offline', change);
  return () => { window.removeEventListener('online', change); window.removeEventListener('offline', change); };
};
export const useOnline = () => useSyncExternalStore(listen, () => navigator.onLine);

let updating = false;
/** Starts the new version and reloads into it. */
export const update = () => {
  updating = true;
  usePwa.getState().waiting?.postMessage('update');
};

const HOUR = 3_600_000;
export const startPwa = () => {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); usePwa.setState({ install: e as InstallEvent }); });
  window.addEventListener('appinstalled', () => usePwa.setState({ install: null }));
  // Needs HTTPS or localhost. The development server has no kept files, so changes show at once.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) window.location.reload(); });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      // Without a controller this is the first visit, not an update.
      const found = () => { if (reg.waiting && navigator.serviceWorker.controller) usePwa.setState({ waiting: reg.waiting }); };
      found();
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', found));
      // An installed app stays open for days, so it also looks when somebody comes back to it.
      let last = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - last < HOUR) return;
        last = Date.now();
        void reg.update().catch(() => undefined);
      });
    }).catch((err) => console.error('The app could not be prepared for offline use:', err));
  });
};
