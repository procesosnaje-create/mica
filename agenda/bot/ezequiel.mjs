// Bot de Telegram para Ezequiel. Lo corre GitHub Actions cada 10 minutos.
// 1) Lee las respuestas de Ezequiel: botón "✅ Listo" o "listo" respondiendo al mensaje de una tarea.
// 2) Le manda las tareas nuevas que se marcaron con "Mandar a Ezequiel" en la agenda.
// 3) Todos los días a partir de las 8 (hora de Argentina) le recuerda lo que tiene pendiente.
// Secretos del repositorio: TELEGRAM_TOKEN y FIREBASE_SERVICE_ACCOUNT (opcional: TELEGRAM_CHAT_ID).
import admin from 'firebase-admin';

const TOKEN = process.env.TELEGRAM_TOKEN;
const CUENTA = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!TOKEN || !CUENTA) {
  console.log('Faltan los secretos TELEGRAM_TOKEN o FIREBASE_SERVICE_ACCOUNT: no hago nada.');
  process.exit(0);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(CUENTA)) });
const db = admin.firestore();
const { FieldValue } = admin.firestore;
const tareas = db.collection('tareas');
const cfgRef = db.doc('config/telegram');

async function tg(metodo, datos) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${metodo}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${metodo}: ${j.description}`);
  return j.result;
}

const ZONA = 'America/Argentina/Buenos_Aires';
const ahora = new Date();
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(ahora); // AAAA-MM-DD
const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23' }).format(ahora));
const fecha = (f) => (f ? f.split('-').reverse().slice(0, 2).join('/') : '');
const recortar = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const botonListo = (id, texto = '✅ Listo') => [{ text: texto, callback_data: 'listo:' + id }];

const cfg = (await cfgRef.get()).data() || {};
let chatId = process.env.TELEGRAM_CHAT_ID || cfg.chatId || null;
let offset = cfg.offset || 0;

async function marcarListo(doc) {
  const t = doc.data();
  if (t.ezListo) return;
  await doc.ref.update({ ezListo: true, hecha: true, ezListoEn: FieldValue.serverTimestamp() });
  await tg('sendMessage', { chat_id: chatId, text: `✅ Anotado como listo: ${t.titulo}` });
}

// ---------- 1. Respuestas ----------
const novedades = await tg('getUpdates', { offset, timeout: 0, allowed_updates: ['message', 'callback_query'] });
for (const u of novedades) {
  offset = u.update_id + 1;
  try {
    if (u.message) {
      const m = u.message;
      const texto = (m.text || '').trim();
      if (!chatId && texto.startsWith('/start')) {
        chatId = m.chat.id;
        await cfgRef.set({ chatId }, { merge: true });
        await tg('sendMessage', { chat_id: chatId, text: 'Hola 👋 Desde ahora te llegan acá las tareas de la agenda. ' +
          'Cuando termines una, tocá "✅ Listo" debajo de su mensaje o respondé "listo" a ese mensaje. ' +
          'Todos los días a las 8 te recuerdo lo pendiente.' });
        continue;
      }
      if (String(m.chat.id) !== String(chatId)) continue; // solo Ezequiel
      if (/^listo\b/i.test(texto)) {
        const original = m.reply_to_message && m.reply_to_message.message_id;
        const snap = original ? await tareas.where('ezMsgIds', 'array-contains', original).limit(1).get() : null;
        if (snap && !snap.empty) await marcarListo(snap.docs[0]);
        else await tg('sendMessage', { chat_id: chatId,
          text: 'Para marcar una tarea, respondé "listo" al mensaje de esa tarea o tocá su botón ✅.' });
      }
    }
    if (u.callback_query) {
      const q = u.callback_query;
      const valido = String(q.message?.chat?.id) === String(chatId) && (q.data || '').startsWith('listo:');
      if (valido) {
        const doc = await tareas.doc(q.data.slice(6)).get();
        if (doc.exists) await marcarListo(doc);
      }
      await tg('answerCallbackQuery', { callback_query_id: q.id, text: valido ? '✅ Listo' : '' }).catch(() => {});
    }
  } catch (e) {
    console.error('Error con una respuesta:', e.message);
  }
}
await cfgRef.set({ offset }, { merge: true });

if (!chatId) {
  console.log('Ezequiel todavía no abrió el bot (/start). No mando nada.');
  process.exit(0);
}

// ---------- 2. Tareas nuevas ----------
const nuevas = await tareas.where('paraEzequiel', '==', true).where('ezEnviada', '==', false).get();
for (const doc of nuevas.docs) {
  const t = doc.data();
  const lineas = ['📌 Nueva tarea', '', t.titulo];
  if (t.fecha) lineas.push(`Vence: ${fecha(t.fecha)}${t.hora ? ' a las ' + t.hora : ''}`);
  if (t.prioridad === 'alta') lineas.push('Prioridad alta');
  if (t.notas) lineas.push(`Notas: ${t.notas}`);
  if (t.creadaPor) lineas.push(`De: ${t.creadaPor}`);
  const msg = await tg('sendMessage', { chat_id: chatId, text: lineas.join('\n'),
    reply_markup: { inline_keyboard: [botonListo(doc.id)] } });
  await doc.ref.update({ ezEnviada: true, ezEnviadaEn: FieldValue.serverTimestamp(), ezMsgIds: FieldValue.arrayUnion(msg.message_id) });
}

// ---------- 3. Recordatorio de las 8 ----------
if (hora >= 8 && hora < 12 && cfg.ultimoRecordatorio !== hoy) {
  const snap = await tareas.where('paraEzequiel', '==', true).where('ezListo', '==', false).get();
  const pendientes = snap.docs.filter((d) => !d.data().hecha && d.data().ezEnviada)
    .sort((a, b) => (a.data().fecha || '9999').localeCompare(b.data().fecha || '9999'));
  if (pendientes.length) {
    const lista = pendientes.map((d, i) => {
      const t = d.data();
      const vence = t.fecha ? (t.fecha < hoy ? ` (vencida ${fecha(t.fecha)})` : t.fecha === hoy ? ' (vence hoy)' : ` (vence ${fecha(t.fecha)})`) : '';
      return `${i + 1}. ${t.titulo}${vence}`;
    });
    await tg('sendMessage', { chat_id: chatId,
      text: `⏰ Buen día, Ezequiel. Tenés ${pendientes.length} tarea(s) pendiente(s):\n\n${lista.join('\n')}\n\nTocá la que ya terminaste:`,
      reply_markup: { inline_keyboard: pendientes.map((d, i) => botonListo(d.id, `✅ ${i + 1}. ${recortar(d.data().titulo, 30)}`)) } });
  }
  await cfgRef.set({ ultimoRecordatorio: hoy }, { merge: true });
}
console.log(`Listo: ${novedades.length} respuesta(s), ${nuevas.size} tarea(s) nueva(s).`);
