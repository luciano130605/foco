import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  // Chrome / Android avisa que se puede instalar; lo guardamos para usarlo con un botón.
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
  });
}

export type InstallState = 'instalada' | 'disponible' | 'ios' | 'no-disponible';

/** Si la app se puede instalar y cómo. */
export function useInstall() {
  const [state, setState] = useState<InstallState>('no-disponible');

  useEffect(() => {
    const standalone =
      matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const update = () =>
      setState(standalone ? 'instalada' : deferred ? 'disponible' : ios ? 'ios' : 'no-disponible');
    update();
    const onPrompt = () => setTimeout(update);
    const onInstalled = () => setState('instalada');
    addEventListener('beforeinstallprompt', onPrompt);
    addEventListener('appinstalled', onInstalled);
    return () => {
      removeEventListener('beforeinstallprompt', onPrompt);
      removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    setState(outcome === 'accepted' ? 'instalada' : 'no-disponible');
  }

  return { state, install };
}
