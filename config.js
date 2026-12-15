// Firebase баптауы.
// Firebase консоліндегі (Project settings → Your apps) мына блокты көшіріп,
// төмендегі «const firebaseConfig = null;» жолының орнына қойыңыз:
//
const firebaseConfig = {
  apiKey: "AIzaSyCpEZT8sHdTeOTZRgVWW3j-4FmpC_ARXCs",
  authDomain: "unsiz-un.firebaseapp.com",
  databaseURL: "https://unsiz-un-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "unsiz-un",
  storageBucket: "unsiz-un.firebasestorage.app",
  messagingSenderId: "1017546514485",
  appId: "1:1017546514485:web:84cf52089764a2d2a7d17c"
};
//
// Бос (null) қалса, сайт ДЕМО режимде жұмыс істейді.
const firebaseConfig = null;

window.FIREBASE_CONFIG = firebaseConfig;
