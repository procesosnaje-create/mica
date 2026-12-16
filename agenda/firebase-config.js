// Configuración de Firebase para compartir la agenda con el equipo.
//
// Mientras esté en null, la agenda guarda las tareas solo en tu navegador.
// Para compartirla, reemplazá null por el objeto "firebaseConfig" que te da
// la consola de Firebase (ver COMPARTIR.md). Estos datos no son secretos:
// quién puede ver y editar se controla con las reglas de firestore.rules.
window.FIREBASE_CONFIG = null;

// Ejemplo de cómo queda:
// window.FIREBASE_CONFIG = {
//   apiKey: "AIza...",
//   authDomain: "mi-agenda.firebaseapp.com",
//   projectId: "mi-agenda",
//   storageBucket: "mi-agenda.appspot.com",
//   messagingSenderId: "123456789",
//   appId: "1:123456789:web:abc123"
// };
