/**
 * Copy this file to js/firebase-config.js and fill in YOUR Firebase web app values.
 * js/firebase-config.js is gitignored so real project keys are not committed.
 *
 * 1. Firebase Console → Project settings → Your apps → Web app config
 * 2. Enable Email/Password Auth and create your user
 * 3. Create Firestore + deploy firestore.rules
 * 4. Admin → Seed or Upload CSV
 */
window.FIREBASE_CONFIG = {
  USE_FIREBASE: true,
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};
