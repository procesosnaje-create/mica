# Compartir la agenda con el equipo (Firebase)

Se hace una sola vez y lleva unos 10 minutos. Necesitás una cuenta de Google.
Firebase es gratis para este uso (plan Spark).

## 1. Crear el proyecto

1. Entrá a https://console.firebase.google.com y tocá **Crear un proyecto**
   (o **Agregar proyecto**).
2. Nombre: por ejemplo `agenda-equipo`. Tocá **Continuar**.
3. Google Analytics: desactivalo (no hace falta) y tocá **Crear proyecto**.

## 2. Activar el ingreso con Google

1. En el menú de la izquierda: **Compilación (Build) → Authentication → Comenzar**.
2. En la pestaña **Método de acceso**, elegí **Google**, activalo, elegí tu mail
   como correo de asistencia y tocá **Guardar**.
3. En la pestaña **Configuración → Dominios autorizados**, tocá **Agregar dominio**
   y escribí `procesosnaje-create.github.io`.

## 3. Crear la base de datos

1. En el menú: **Compilación → Firestore Database → Crear base de datos**.
2. Ubicación: la que viene por defecto (o `southamerica-east1`). Elegí
   **Comenzar en modo de producción** y tocá **Crear**.
3. Andá a la pestaña **Reglas**, borrá todo lo que hay y pegá el contenido del
   archivo `firestore.rules` de esta carpeta.
4. En la lista de mails, poné los de tu equipo (el tuyo incluido), entre comillas
   simples, en minúsculas y separados por comas. Tocá **Publicar**.

   Los mails quedan solo en Firebase, no en el repo (que es público).
   Para sumar o sacar a alguien más adelante, editás esa lista y volvés a publicar.

## 4. Conectar la agenda

1. Tocá el engranaje ⚙️ al lado de **Descripción general del proyecto →
   Configuración del proyecto**.
2. Abajo, en **Tus apps**, tocá el ícono **`</>`** (Web). Ponele un nombre
   (`agenda`), **no** marques Hosting y tocá **Registrar app**.
3. Va a aparecer un bloque de código con `const firebaseConfig = { ... }`.
   Copiá solo lo que está entre las llaves, incluidas las llaves.
4. En GitHub, abrí `agenda/firebase-config.js`, tocá el lápiz ✏️ para editar y
   reemplazá `null` en la línea `window.FIREBASE_CONFIG = null;` por lo que copiaste.
   Tiene que quedar así:

   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "AIza...",
     authDomain: "agenda-equipo.firebaseapp.com",
     projectId: "agenda-equipo",
     storageBucket: "agenda-equipo.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abc123"
   };
   ```

5. Tocá **Commit changes**. En 1–2 minutos GitHub Pages publica el cambio.

   Estos datos no son secretos: quién entra lo controlan las reglas del paso 3.

## 5. Usarla

- Abrí https://procesosnaje-create.github.io/mica/agenda/ y tocá **Entrar con Google**.
- Pasale el link al equipo: cada uno entra con su cuenta de Google y ve las mismas
  tareas, que se actualizan al instante.
- Si alguien ve "no tiene permiso", falta agregar su mail en las reglas (paso 3).
- Si tenías tareas guardadas en tu navegador, la agenda te ofrece pasarlas a la
  compartida la primera vez que entrás.
- La hora del informe diario y las notificaciones se configuran por persona.
