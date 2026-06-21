// ============================================================
// FIREBASE CONFIGURATION
// ------------------------------------------------------------
// Replace the values below with YOUR Firebase project's config.
// Get this from: Firebase Console → Project Settings → General
//   → "Your apps" → Web app → SDK setup and configuration
// (Full step-by-step instructions are in README.md)
// ============================================================

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase (uses the compat SDK loaded via <script> tags in the HTML)
firebase.initializeApp(firebaseConfig);

const db = firebase.firestore();
const auth = firebase.auth();
const storage = firebase.storage();
