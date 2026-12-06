import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { installCapacitorApiFetchBridge } from './utils/apiBridge.ts';
import './index.css';

const isCapacitorNative =
  typeof window !== 'undefined' &&
  typeof (window as any).Capacitor?.isNativePlatform === 'function' &&
  Boolean((window as any).Capacitor.isNativePlatform());

if (typeof window !== 'undefined') {
  installCapacitorApiFetchBridge();
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !isCapacitorNative) {
  registerSW({
    immediate: true,
    onRegisterError(error) {
      console.warn('Service worker registration notice:', error);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
