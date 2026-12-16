# Agenda

Agenda web para anotar pendientes con fecha de vencimiento, verlos en un calendario
y recibir cada mañana un informe de lo que queda por hacer.

## Archivos

- `index.html`: estructura de la app (informe, calendario, lista y formulario).
- `estilos.css`: diseño.
- `app.js`: lógica de tareas, calendario, informe diario, notificaciones y exportación `.ics`.

No necesita instalación ni servidor: abrí `index.html` en el navegador. Las tareas se
guardan en ese navegador (`localStorage`).

## Qué hace

- **Informe del día**: muestra las tareas **vencidas**, las que **vencen hoy**, las de los
  **próximos 7 días** y los **pendientes sin fecha**, con un resumen en números.
- **Calendario**: vista mensual con todas las tareas en su día. Las atrasadas se marcan en
  rojo. Tocá un número de día para crear una tarea con esa fecha, o una tarea para editarla.
- **Pendientes**: lista completa con buscador y filtro (pendientes / hechas / todas).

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
