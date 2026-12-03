import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, query, where, limit } from "firebase/firestore";
import * as fs from 'fs';
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

const configStr = fs.readFileSync('firebase-applet-config.json', 'utf-8');
const conf = JSON.parse(configStr);

const firebaseConfig = {
  apiKey: conf.apiKey,
  authDomain: conf.authDomain,
  projectId: conf.projectId,
  storageBucket: conf.storageBucket,
  messagingSenderId: conf.messagingSenderId,
  appId: conf.appId
};

const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  options = options || {};
  options.headers = { ...options.headers, 'Origin': 'https://ais-dev-l3zbuqaqbrbqdh64uj2kl6-921972112722.asia-southeast1.run.app' };
  return originalFetch(url, options);
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, conf.firestoreDatabaseId);

async function run() {
  const auth = getAuth(app);
  // Log in as player (we need a way)
  // Let's just create an anonymous user? Oh wait, email/password or something?
}
run();
