// Configuración de Firebase para compartir la agenda con el equipo.
//
// Mientras esté en null, la agenda guarda las tareas solo en tu navegador.
// Para compartirla, reemplazá null por el objeto "firebaseConfig" que te da
// la consola de Firebase (ver COMPARTIR.md). Estos datos no son secretos:
// quién puede ver y editar se controla con las reglas de firestore.rules.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDqcMP3Ngb6WOEZ5LJr2rJyVH9eKJkBRvw",
  authDomain: "agenda-equipo-e12a1.firebaseapp.com",
  projectId: "agenda-equipo-e12a1",
  storageBucket: "agenda-equipo-e12a1.firebasestorage.app",
  messagingSenderId: "262418094802",
  appId: "1:262418094802:web:50eb7e02cf0cd11075eb0b",
  measurementId: "G-WZ9QNV4S53"
};

// Ejemplo de cómo queda:
// window.FIREBASE_CONFIG = {
//   apiKey: "AIza...",
//   authDomain: "mi-agenda.firebaseapp.com",
//   projectId: "mi-agenda",
//   storageBucket: "mi-agenda.appspot.com",
//   messagingSenderId: "123456789",
//   appId: "1:123456789:web:abc123"
// };
