import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

export const firebaseConfig = {
  apiKey: 'AIzaSyBfIpDgiPfcuewml1B3v8lQqI0KPC0ejXA',
  authDomain: 'lakshya-print-hub.firebaseapp.com',
  projectId: 'lakshya-print-hub',
  storageBucket: 'lakshya-print-hub.firebasestorage.app',
  messagingSenderId: '429691493438',
  appId: '1:429691493438:web:4520beebac8646ea88056f',
  measurementId: 'G-NKBMNTBKZS',
};

export const firebaseApp: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth: Auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let analyticsPromise: Promise<Analytics | null> | null = null;

/**
 * Initializes Firebase Analytics safely only when supported by the browser
 * (skips SSR, jsdom tests, and environments where cookies/analytics are blocked).
 */
export function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!analyticsPromise) {
    analyticsPromise = isSupported()
      .then((supported) => (supported ? getAnalytics(firebaseApp) : null))
      .catch(() => null);
  }
  return analyticsPromise;
}
