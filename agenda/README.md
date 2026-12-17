# Agenda

Agenda web para anotar pendientes con fecha de vencimiento, verlos en un calendario
y recibir cada mañana un informe de lo que queda por hacer.

## Archivos

- `index.html`: estructura de la app (informe, calendario, lista y formulario).
- `estilos.css`: diseño.
- `app.js`: lógica de tareas, calendario, informe diario, notificaciones y exportación `.ics`.
- `datos.js`: dónde se guardan las tareas (Firebase compartido o el navegador).
- `firebase-config.js`: configuración de Firebase; en `null` la agenda no se comparte.
- `firestore.rules`: quién puede ver y editar la agenda compartida.
- `COMPARTIR.md`: guía paso a paso para compartirla con el equipo.
- `manifest.webmanifest`, `sw.js` e `iconos/`: lo necesario para instalarla como app y usarla sin internet.

Se usa en https://procesosnaje-create.github.io/mica/agenda/ (GitHub Pages).

Sin configurar Firebase, cada persona guarda sus tareas solo en su navegador. Con
Firebase configurado (ver `COMPARTIR.md`), el equipo entra con su cuenta de Google y
todos ven y editan las mismas tareas en tiempo real. Cada tarea puede tener un
responsable y muestra quién la creó.

## Qué hace

- **Informe del día**: muestra las tareas **vencidas**, las que **vencen hoy**, las
  **próximas** (los próximos 7 días, más las que tienen "avisarme antes" y ya entraron en
  su aviso) y los **pendientes sin fecha**, con un resumen en números.
- **Calendario**: vista **mensual** o **semanal** con todas las tareas en su día, coloreadas
  por categoría. Las atrasadas se marcan en rojo. **Arrastrá** una tarea a otro día para
  cambiarle la fecha (en computadora), tocá un número de día para crear una tarea con esa
  fecha, o una tarea para editarla.
- **Pendientes**: lista completa con buscador y filtro (pendientes / hechas / todas).
- **Ver** y **Categoría** (arriba): filtran todo por persona ("Mis tareas", todo el equipo o
  alguien en particular) y por categoría.

Cada tarea puede tener:

- **Categoría** (Obras, Casa, un proyecto…): se escribe libre, se sugieren las que ya
  existen y cada una tiene su color.
- **Repetición**: todos los días, días hábiles, cada semana, cada 2 semanas, cada mes o cada
  año. Al marcarla como hecha se crea sola la próxima (si estaba atrasada, salta a la primera
  fecha desde hoy). Las mensuales mantienen el día del mes; si el mes es más corto, usan el
  último día.
- **Avisarme antes**: 1, 2, 3 días, 1 o 2 semanas o 1 mes antes del vencimiento. Desde ese
  día aparece en "Próximos días", en la notificación diaria y como alarma en el `.ics`.
- **Quién la puede ver** (agenda compartida): todo el equipo, solo yo, o solo las personas
  que elijas de la lista del equipo. Las elegidas también pueden editarla y marcarla como
  hecha; solo quien la creó puede cambiar quién la ve. Lo controlan las reglas de
  `firestore.rules`, que hay que publicar en la consola de Firebase cada vez que cambian.
- **Subtareas**: pasos con su casilla; se ve el avance (por ejemplo ☑ 2/5).
- **Posponer**: los botones **Mañana** y **+1 sem** aparecen al pasar el mouse (en el celular,
  debajo de cada tarea).

## Instalarla como app

La agenda se puede instalar en el celular o la computadora: queda con su ícono, se abre sin
barra del navegador y funciona sin internet (los cambios se suben al volver la conexión).

- **Android / Chrome / Edge**: botón **📲 Instalar app** arriba, o menú ⋮ → *Instalar app*
  (*Agregar a la pantalla principal*).
- **iPhone (Safari)**: botón compartir → *Agregar a inicio*.

## Recordatorio de cada mañana

Hay dos formas, y se pueden usar juntas:

1. **Notificación del navegador**: en *Informe del día* tocá “Activar notificaciones” y
   elegí la hora (por defecto 08:00). Mientras la agenda esté abierta, aunque sea en una
   pestaña de fondo, llega una notificación diaria con el resumen de lo vencido y lo que
   vence hoy. Si la abrís después de esa hora, el informe llega al abrirla.
2. **Exportar a tu calendario (.ics)**: descarga las tareas con fecha como eventos, con un
   aviso a la hora del informe el día del vencimiento. Importalo en Google Calendar, Apple
   Calendar u Outlook para recibir los avisos en el teléfono aunque la agenda esté cerrada.
   Volvé a exportar cuando agregues tareas nuevas.
