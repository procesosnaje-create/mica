// Capa de datos de la agenda.
// - Si firebase-config.js tiene la configuración, las tareas se comparten en Firebase
//   (Firestore) y cada persona entra con su cuenta de Google.
// - Si no, se guardan solo en este navegador (localStorage).
// Cada tarea guarda quién la creó (creadorEmail), a quién está asignada (responsable)
// y quién la ve: privada false = todo el equipo; privada true = quien la creó y los mails de visiblePara.
(function () {
  const CLAVE_LOCAL = 'agenda.tareas.v1';
  const VERSION_FIREBASE = '10.12.2';
  const config = window.FIREBASE_CONFIG;
  const $ = (s) => document.querySelector(s);

  const leerLocal = () => JSON.parse(localStorage.getItem(CLAVE_LOCAL) || '[]');
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- Modo local ----------
  function almacenLocal() {
    let alCambiar = () => {};
    const escribir = (lista) => { localStorage.setItem(CLAVE_LOCAL, JSON.stringify(lista)); alCambiar(lista); };
    return {
      compartida: false,
      yo: () => '',
      iniciar(cb) { alCambiar = cb; cb(leerLocal()); },
      agregar(t) { escribir([...leerLocal(), { id: nuevoId(), privada: false, ...t }]); },
      actualizar(id, cambios) { escribir(leerLocal().map((t) => (t.id === id ? { ...t, ...cambios } : t))); },
      borrar(id) { escribir(leerLocal().filter((t) => t.id !== id)); },
    };
  }

  // ---------- Modo compartido (Firebase) ----------
  function almacenFirebase() {
    let fb = null; // módulos de Firebase cargados
    let usuario = null;
    let cancelar = []; // funciones para dejar de escuchar cambios
    let alCambiar = () => {};

    const login = $('#login');
    const msg = $('#login-msg');
    const mostrarLogin = (texto, conSalir) => {
      msg.textContent = texto;
      $('#btn-login').hidden = !!conSalir;
      $('#btn-login-salir').hidden = !conSalir;
      login.hidden = false;
    };
    const avisarError = (e) => alert('No se pudo guardar el cambio: ' + (e.code === 'permission-denied'
      ? 'tu cuenta no tiene permiso para hacer ese cambio.' : e.message));
    const miEmail = () => (usuario && usuario.email ? usuario.email.toLowerCase() : '');
    const autoria = () => ({ creadorEmail: miEmail(), creadaPor: usuario.displayName || usuario.email });

    async function cargar() {
      const base = `https://www.gstatic.com/firebasejs/${VERSION_FIREBASE}/`;
      const [app, auth, store] = await Promise.all([
        import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js'),
      ]);
      const appFb = app.initializeApp(config);
      // Caché local: sin internet se ven las últimas tareas y los cambios se suben al volver la conexión.
      let db;
      try {
        db = store.initializeFirestore(appFb, {
          localCache: store.persistentLocalCache({ tabManager: store.persistentMultipleTabManager() }),
        });
      } catch (e) { db = store.getFirestore(appFb); }
      fb = { ...auth, ...store, auth: auth.getAuth(appFb), db };
      fb.col = fb.collection(fb.db, 'tareas');
    }

    async function subirTareasLocales() {
      const locales = leerLocal();
      if (!locales.length || localStorage.getItem('agenda.migrada') === '1') return;
      if (confirm(`Tenés ${locales.length} tarea(s) guardadas solo en este navegador. ¿Las paso a la agenda compartida?`)) {
        for (const { id, ...t } of locales) {
          await fb.addDoc(fb.col, { ...t, privada: !!t.privada, visiblePara: t.visiblePara || [], responsable: t.responsable || miEmail(), ...autoria() });
        }
      }
      localStorage.setItem('agenda.migrada', '1');
    }

    // Tres consultas: las tareas de todo el equipo, las que creé yo (incluidas las privadas)
    // y las privadas de otras personas que me eligieron para verlas.
    function escuchar() {
      const grupos = { publicas: [], mias: [], compartidas: [] };
      const unir = () => {
        const porId = new Map();
        [...grupos.publicas, ...grupos.mias, ...grupos.compartidas].forEach((t) => porId.set(t.id, t));
        alCambiar([...porId.values()]);
      };
      const alFallar = (e) => {
        mostrarLogin(e.code === 'permission-denied'
          ? `La cuenta ${usuario.email} no tiene permiso para ver esta agenda. Pedile a quien la administra que la agregue.`
          : 'No se pudo conectar con la agenda: ' + e.message, true);
      };
      const consultas = {
        publicas: fb.query(fb.col, fb.where('privada', '==', false)),
        mias: fb.query(fb.col, fb.where('creadorEmail', '==', miEmail())),
        compartidas: fb.query(fb.col, fb.where('visiblePara', 'array-contains', miEmail())),
      };
      cancelar = Object.entries(consultas).map(([nombre, q]) => fb.onSnapshot(q, (snap) => {
        login.hidden = true;
        grupos[nombre] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        unir();
      }, (e) => {
        // Si las reglas todavía no permiten "compartidas", el resto de la agenda sigue funcionando.
        if (nombre === 'compartidas') { console.warn('Tareas compartidas conmigo:', e.message); return; }
        alFallar(e);
      }));
    }

    return {
      compartida: true,
      yo: miEmail,
      async iniciar(cb) {
        alCambiar = cb;
        mostrarLogin('Conectando…', false);
        $('#btn-login').hidden = true;
        try { await cargar(); } catch (e) {
          mostrarLogin('No se pudo cargar Firebase. Revisá la conexión a internet y la configuración.', false);
          return;
        }
        $('#btn-login').onclick = () => fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider())
          .catch((e) => { if (e.code !== 'auth/popup-closed-by-user') msg.textContent = 'No se pudo entrar: ' + e.message; });
        const salir = () => fb.signOut(fb.auth);
        $('#btn-login-salir').onclick = salir;
        $('#btn-salir').onclick = salir;

        fb.onAuthStateChanged(fb.auth, async (u) => {
          usuario = u;
          cancelar.forEach((c) => c());
          cancelar = [];
          $('#usuario').hidden = !u;
          if (!u) { alCambiar([]); mostrarLogin('Entrá con tu cuenta de Google para ver la agenda del equipo.', false); return; }
          $('#usuario-nombre').textContent = u.displayName || u.email;
          try { await subirTareasLocales(); } catch (e) { /* sin permiso: lo informa escuchar() */ }
          escuchar();
        });
      },
      agregar(t) { fb.addDoc(fb.col, { ...t, privada: !!t.privada, visiblePara: t.visiblePara || [], ...autoria() }).catch(avisarError); },
      actualizar(id, cambios) { fb.updateDoc(fb.doc(fb.db, 'tareas', id), cambios).catch(avisarError); },
      borrar(id) { fb.deleteDoc(fb.doc(fb.db, 'tareas', id)).catch(avisarError); },
    };
  }

  window.AgendaDatos = config && config.apiKey ? almacenFirebase() : almacenLocal();
})();
