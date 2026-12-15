/* Notas editables con candado: lo comparten las páginas de diapositivas (QR 8 y, cuando se conecte, QR 1).
 *
 * Qué hace:
 *  - El candado pide la clave de Juan. La clave NO se comprueba aquí (el repo es público):
 *    viaja con el envío y la comprueba quien recibe los cambios. Sin clave buena no se envía nada.
 *  - Con el candado abierto, cada nota se edita en su desplegable. Los borradores se guardan en
 *    este navegador (localStorage) para que no se pierdan si se cierra la página.
 *  - «Enviar cambios» manda POST a la URL de comun/envio-notas.json con:
 *      { canva, pagina, clave, cambios: [{ n, page_id, antes, despues }] }
 *    y espera { ok: true } (401 = clave mala). Quien lo recibe escribe las notas en la ORIGINAL de
 *    Canva (nunca una copia) y en el diapositivas.json de la página.
 *  - Si esa URL está vacía (aún no hay envío), los cambios se quedan guardados aquí y se copian
 *    al portapapeles para pasárselos a Claude.
 */
(function () {
  var CONFIG = '/guias/comun/envio-notas.json';
  var CLAVE = 'notas-clave';

  function borradores(id) {
    try { return JSON.parse(localStorage.getItem('notas-borrador:' + id) || '{}'); } catch (e) { return {}; }
  }
  function guardarBorradores(id, b) { localStorage.setItem('notas-borrador:' + id, JSON.stringify(b)); }

  function destino() {
    return fetch(CONFIG + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (c) { return /^https:\/\//.test(c.url || '') ? c.url : ''; })
      .catch(function () { return ''; });
  }

  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto).then(function () { return true; }, function () { return false; });
    return Promise.resolve(false);
  }

  window.NotasEditables = {
    clave: function () { return sessionStorage.getItem(CLAVE) || ''; },
    abrir: function (clave) { sessionStorage.setItem(CLAVE, clave); },
    cerrar: function () { sessionStorage.removeItem(CLAVE); },
    borradores: borradores,
    guardarBorradores: guardarBorradores,
    /* paquete = { id, canva, pagina, cambios: [...] } → Promise<{ estado, mensaje }>
       estado: 'enviado' | 'clave' | 'sin-conectar' | 'error' */
    enviar: function (paquete) {
      var cuerpo = { canva: paquete.canva, pagina: paquete.pagina, clave: this.clave(), cambios: paquete.cambios };
      return destino().then(function (url) {
        if (!url) {
          var texto = 'Cambios de notas para Canva ' + paquete.canva + ' (' + paquete.pagina + '):\n\n' +
            paquete.cambios.map(function (c) { return '— Diapositiva ' + c.n + ' (' + c.page_id + '):\n' + c.despues; }).join('\n\n');
          return copiar(texto).then(function (ok) {
            return { estado: 'sin-conectar', mensaje: 'El envío a Canva todavía no está conectado. Tus cambios quedan guardados en este teléfono' + (ok ? ' y copiados: pégaselos a Claude.' : '.') };
          });
        }
        return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
          .then(function (r) {
            if (r.status === 401 || r.status === 403) return { estado: 'clave', mensaje: 'La clave no es correcta. No se envió nada.' };
            if (!r.ok) return { estado: 'error', mensaje: 'No se pudo enviar (' + r.status + '). Tus cambios siguen guardados aquí.' };
            return r.json().catch(function () { return {}; }).then(function (j) {
              if (j && j.ok === false) return { estado: 'error', mensaje: j.mensaje || 'No se pudo enviar. Tus cambios siguen guardados aquí.' };
              return { estado: 'enviado', mensaje: (j && j.mensaje) || 'Enviado. En unos minutos las notas quedan iguales en Canva y aquí.' };
            });
          })
          .catch(function () { return { estado: 'error', mensaje: 'Sin conexión. Tus cambios siguen guardados aquí.' }; });
      });
    }
  };
})();
