// Capa de datos de la agenda.
// - Si firebase-config.js tiene la configuración, las tareas se comparten en Firebase
//   (Firestore) y cada persona entra con su cuenta de Google.
// - Si no, se guardan solo en este navegador (localStorage).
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
      iniciar(cb) { alCambiar = cb; cb(leerLocal()); },
      agregar(t) { escribir([...leerLocal(), { id: nuevoId(), ...t }]); },
      actualizar(id, cambios) { escribir(leerLocal().map((t) => (t.id === id ? { ...t, ...cambios } : t))); },
      borrar(id) { escribir(leerLocal().filter((t) => t.id !== id)); },
    };
  }

  // ---------- Modo compartido (Firebase) ----------
  function almacenFirebase() {
    let fb = null;          // módulos de Firebase cargados
    let usuario = null;
    let cancelar = null;    // deja de escuchar cambios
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
      ? 'tu cuenta no tiene permiso para editar esta agenda.' : e.message));

    async function cargar() {
      const base = `https://www.gstatic.com/firebasejs/${VERSION_FIREBASE}/`;
      const [app, auth, store] = await Promise.all([
        import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js'),
      ]);
      const appFb = app.initializeApp(config);
      fb = { ...auth, ...store, auth: auth.getAuth(appFb), db: store.getFirestore(appFb) };
      fb.col = fb.collection(fb.db, 'tareas');
    }

    async function subirTareasLocales() {
      const locales = leerLocal();
      if (!locales.length || localStorage.getItem('agenda.migrada') === '1') return;
      if (confirm(`Tenés ${locales.length} tarea(s) guardadas solo en este navegador. ¿Las paso a la agenda compartida?`)) {
        for (const { id, ...t } of locales) await fb.addDoc(fb.col, { ...t, creadaPor: usuario.displayName || usuario.email });
      }
      localStorage.setItem('agenda.migrada', '1');
    }

    function escuchar() {
      cancelar = fb.onSnapshot(fb.col, (snap) => {
        login.hidden = true;
        alCambiar(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }, (e) => {
        mostrarLogin(e.code === 'permission-denied'
          ? `La cuenta ${usuario.email} no tiene permiso para ver esta agenda. Pedile a quien la administra que la agregue.`
          : 'No se pudo conectar con la agenda: ' + e.message, true);
      });
    }

    return {
      compartida: true,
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
          if (cancelar) { cancelar(); cancelar = null; }
          $('#usuario').hidden = !u;
          if (!u) { alCambiar([]); mostrarLogin('Entrá con tu cuenta de Google para ver la agenda del equipo.', false); return; }
          $('#usuario-nombre').textContent = u.displayName || u.email;
          try { await subirTareasLocales(); } catch (e) { /* sin permiso: lo informa escuchar() */ }
          escuchar();
        });
      },
      agregar(t) { fb.addDoc(fb.col, { ...t, creadaPor: usuario.displayName || usuario.email }).catch(avisarError); },
      actualizar(id, cambios) { fb.updateDoc(fb.doc(fb.db, 'tareas', id), cambios).catch(avisarError); },
      borrar(id) { fb.deleteDoc(fb.doc(fb.db, 'tareas', id)).catch(avisarError); },
    };
  }

  window.AgendaDatos = config && config.apiKey ? almacenFirebase() : almacenLocal();
})();
