import { initializeApp } from 'firebase/app';
import { getFirestore, enableIndexedDbPersistence } from 'firebase/firestore';

// These values come from your Firebase project settings.
// Locally: put them in a .env file (see .env.example).
// On Vercel: add them as Environment Variables in the project settings.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Firestore caches data on the device and queues writes made while offline,
// syncing automatically once connectivity returns. This is what gives the
// real deployed site genuine offline-first behaviour (not a simulation).
enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === 'failed-precondition') {
    // Multiple tabs open at once — persistence can only run in one.
    console.warn('Offline persistence disabled: another tab already has it open.');
  } else if (err.code === 'unimplemented') {
    console.warn('This browser does not support offline persistence.');
  }
});
