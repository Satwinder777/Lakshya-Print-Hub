import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initFirebaseAnalytics } from './firebase/config';
import App from './App';
import './index.css';

registerSW({ immediate: true });
void initFirebaseAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
