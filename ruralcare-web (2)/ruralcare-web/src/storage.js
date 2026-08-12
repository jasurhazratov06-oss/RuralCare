// A tiny key-value wrapper around Firestore, shaped to match the old
// window.storage API used during the Claude-artifact prototype
// ({ key, value } | null). This keeps App.jsx's storage calls almost
// unchanged — only the import differs.
import { db } from './firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const COLLECTION = 'kv';

export const storage = {
  async get(key) {
    const ref = doc(db, COLLECTION, key);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return { key, value: snap.data().value };
  },
  async set(key, value) {
    const ref = doc(db, COLLECTION, key);
    await setDoc(ref, { value, updatedAt: Date.now() });
    return { key, value };
  },
};
