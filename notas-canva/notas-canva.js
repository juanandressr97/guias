/* Notas del orador editables, con envío a Canva. Común a todas las páginas de guías.
 * Cómo se conecta una página y qué hace por detrás: notas-canva/LEEME.md
 *
 *   <div data-nota="3"></div>        ← aquí van las notas de la página 3 del diseño de Canva
 *   <script src="../notas-canva/notas-canva.js" data-ruta="bienvenida/notas-canva.json" defer></script>
 */
(function () {
  'use strict';
  const yo = document.currentScript;
  const RUTA = yo.dataset.ruta;                       // ruta del notas-canva.json dentro del repo
  const REPO = yo.dataset.repo || 'juanandressr97/guias';
  const RAMA = yo.dataset.rama || 'main';
  const RAIZ = new URL('../', yo.src);                // raíz del sitio (carpeta de notas-canva/)
  const RUTA_ESTADO = RUTA.replace(/\.json$/, '.estado.json');
  const API = 'https://api.github.com/repos/' + REPO + '/contents/';
  const CLAVE_SESION = 'notas-canva-token';
  const FIN_NUMERO = /\n\s*\d+\s*$/;                  // número suelto al final (lo deja el .pptx): no se muestra ni se edita, se conserva

  let datos = null;       // {diseno, notas}
  let sha = null;         // sha del fichero en GitHub (para escribir encima)
  let token = null;
  let ultimoCommit = null;

  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const visible = t => (t || '').trim().replace(FIN_NUMERO, '');
  const sufijo = t => { const m = (t || '').trim().match(FIN_NUMERO); return m ? m[0] : ''; };

  // Texto → HTML: líneas que empiezan por «-» son lista; las demás, párrafos; una línea vacía corta la lista.
  function pintarPorDefecto(el, texto) {
    const t = visible(texto);
    if (!t) { el.innerHTML = '<p class="sin">Esta diapositiva aún no tiene notas en Canva.</p>'; return; }
    const out = []; let lista = [];
    const cierra = () => { if (lista.length) { out.push('<ul>' + lista.join('') + '</ul>'); lista = []; } };
    for (const linea of t.split('\n')) {
      const l = linea.trim();
      if (!l) { cierra(); continue; }
      if (l.startsWith('-')) lista.push('<li>' + esc(l.replace(/^-+/, '').trim()) + '</li>');
      else { cierra(); out.push('<p>' + esc(l) + '</p>'); }
    }
    cierra();
    el.innerHTML = out.join('');
  }
  const pintar = (el, texto) => ((window.NotasCanva && window.NotasCanva.pintar) || pintarPorDefecto)(el, texto);
  const huecos = () => Array.from(document.querySelectorAll('[data-nota]'));

  function pintarTodo() {
    for (const el of huecos()) pintar(el, datos.notas[el.dataset.nota]);
  }

  // ---------- base64 UTF-8 ----------
  const b64aTexto = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));
  const textoAb64 = s => { const by = new TextEncoder().encode(s); let bin = ''; for (const x of by) bin += String.fromCharCode(x); return btoa(bin); };
  const b64aBytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));

  // ---------- GitHub ----------
  async function gh(metodo, ruta, cuerpo) {
    const r = await fetch(ruta.startsWith('http') ? ruta : API + ruta, {
      method: metodo,
      headers: Object.assign({ Accept: 'application/vnd.github+json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      cache: 'no-store',
    });
    if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  async function leerDeGithub() {
    const f = await gh('GET', RUTA + '?ref=' + RAMA);
    sha = f.sha;
    datos = JSON.parse(b64aTexto(f.content));
  }

  // ---------- candado ----------
  async function abrirLlave(clave) {
    const llave = await (await fetch(new URL('notas-canva/llave.json', RAIZ), { cache: 'no-store' })).json();
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64aBytes(llave.salt), iterations: llave.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64aBytes(llave.iv) }, k, b64aBytes(llave.datos));
    return new TextDecoder().decode(claro);
  }

  // ---------- interfaz ----------
  const css = document.createElement('style');
  css.textContent = `
  #nc-candado{position:fixed;right:6px;bottom:6px;z-index:20;width:32px;height:32px;border-radius:999px;border:0;background:rgba(90,31,51,.85);color:#fff;font-size:15px;opacity:.4;cursor:pointer;padding:0}
  #nc-candado:hover{opacity:1}
  .nc-velo{position:fixed;inset:0;background:rgba(43,26,32,.6);z-index:30;display:flex;align-items:center;justify-content:center;padding:16px}
  .nc-caja{background:#fff;border-radius:12px;padding:18px;width:100%;max-width:340px;font-family:inherit}
  .nc-caja h2{margin:0 0 10px;font-size:1.05rem;color:#5a1f33}
  .nc-caja input{width:100%;font-size:16px;padding:10px;border:1px solid #c9a45c;border-radius:8px;box-sizing:border-box}
  .nc-caja .nc-fila{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
  .nc-btn{border:0;border-radius:999px;padding:10px 16px;font-weight:700;font-size:15px;cursor:pointer;background:#f1e6d6;color:#5a1f33}
  .nc-btn.nc-pri{background:#5a1f33;color:#fff}
  .nc-btn:disabled{opacity:.5;cursor:default}
  .nc-error{color:#a3122a;font-size:.9rem;margin-top:8px;min-height:1.2em}
  textarea.nc-edit{display:block;width:100%;box-sizing:border-box;min-height:120px;font:inherit;font-size:16px;line-height:1.45;padding:10px;border:2px solid #c9a45c;border-radius:8px;background:#fffdf8;resize:vertical}
  textarea.nc-edit.nc-cambiada{border-color:#5a1f33;background:#fff6ea}
  #nc-barra{position:fixed;left:0;right:0;bottom:0;z-index:25;background:#5a1f33;color:#f7efe3;padding:10px 12px calc(10px + env(safe-area-inset-bottom));display:flex;gap:8px;align-items:center;flex-wrap:wrap;box-shadow:0 -2px 10px rgba(0,0,0,.2)}
  #nc-barra .nc-msg{flex:1 1 180px;font-size:.92rem}
  body.nc-editando{padding-bottom:90px}
  body.nc-editando #nc-candado{display:none}`;
  document.head.appendChild(css);

  const candado = document.createElement('button');
  candado.id = 'nc-candado'; candado.type = 'button'; candado.textContent = '🔒';
  candado.setAttribute('aria-label', 'Editar notas (solo Juan)');
  candado.onclick = pedirClave;

  function pedirClave() {
    if (token) return entrarEdicion();
    const velo = document.createElement('div');
    velo.className = 'nc-velo';
    velo.innerHTML = '<form class="nc-caja"><h2>Editar notas</h2><input type="password" autocomplete="current-password" placeholder="Clave" aria-label="Clave"><div class="nc-error"></div><div class="nc-fila"><button type="button" class="nc-btn">Cancelar</button><button class="nc-btn nc-pri">Abrir</button></div></form>';
    document.body.appendChild(velo);
    const f = velo.querySelector('form'), inp = f.querySelector('input'), err = f.querySelector('.nc-error'), abrir = f.querySelector('.nc-pri');
    f.querySelector('button[type=button]').onclick = () => velo.remove();
    velo.onclick = e => { if (e.target === velo) velo.remove(); };
    inp.focus();
    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = ''; abrir.disabled = true; abrir.textContent = 'Abriendo…';
      try {
        token = await abrirLlave(inp.value);
        sessionStorage.setItem(CLAVE_SESION, token);
        velo.remove();
        entrarEdicion();
      } catch (x) {
        token = null;
        err.textContent = x && x.status ? 'No pude leer las notas (' + x.status + ').' : 'Clave incorrecta.';
        abrir.disabled = false; abrir.textContent = 'Abrir';
      }
    };
  }

  let barra = null;
  async function entrarEdicion() {
    try { await leerDeGithub(); }
    catch (x) {
      if (x.status === 401) { sessionStorage.removeItem(CLAVE_SESION); token = null; alert('La llave guardada ya no vale. Hace falta una nueva (ver notas-canva/LEEME.md).'); return; }
      alert('No pude leer las notas de GitHub (' + (x.status || x.message) + ').'); return;
    }
    document.body.classList.add('nc-editando');
    for (const el of huecos()) {
      const d = el.closest('details'); if (d) d.open = true;
      const ta = document.createElement('textarea');
      ta.className = 'nc-edit';
      ta.value = visible(datos.notas[el.dataset.nota]);
      ta.dataset.original = ta.value;
      const ajusta = () => { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 4) + 'px'; };
      ta.oninput = () => { ajusta(); ta.classList.toggle('nc-cambiada', ta.value !== ta.dataset.original); contar(); };
      el.hidden = true;
      el.after(ta);
      requestAnimationFrame(ajusta);
    }
    barra = document.createElement('div');
    barra.id = 'nc-barra';
    barra.innerHTML = '<span class="nc-msg"></span><button class="nc-btn" type="button" data-a="salir">Salir</button><button class="nc-btn nc-pri" type="button" data-a="enviar">Enviar cambios</button>';
    document.body.appendChild(barra);
    barra.querySelector('[data-a=salir]').onclick = salir;
    barra.querySelector('[data-a=enviar]').onclick = enviar;
    contar();
    mirarEstadoInicial();
  }

  const editores = () => Array.from(document.querySelectorAll('textarea.nc-edit'));
  const cambiadas = () => editores().filter(t => t.value !== t.dataset.original);
  const msg = t => { if (barra) barra.querySelector('.nc-msg').textContent = t; };
  function contar() {
    const n = cambiadas().length;
    barra.querySelector('[data-a=enviar]').disabled = n === 0;
    if (n) msg(n === 1 ? '1 nota cambiada, sin enviar' : n + ' notas cambiadas, sin enviar');
    else if (!enviando) msg(estadoTexto || 'Toca una nota para cambiarla.');
  }

  function salir() {
    if (cambiadas().length && !confirm('Hay cambios sin enviar. ¿Salir y perderlos?')) return;
    editores().forEach(t => { t.previousElementSibling.hidden = false; t.remove(); });
    barra.remove(); barra = null;
    document.body.classList.remove('nc-editando');
    pintarTodo();
  }

  let enviando = false, estadoTexto = '';
  async function enviar() {
    const cambios = cambiadas();
    if (!cambios.length) return;
    enviando = true;
    const boton = barra.querySelector('[data-a=enviar]'); boton.disabled = true;
    msg('Guardando…');
    const nuevas = Object.assign({}, datos.notas), paginas = [];
    for (const ta of cambios) {
      const n = ta.previousElementSibling.dataset.nota;
      nuevas[n] = ta.value.trim() + sufijo(datos.notas[n]);
      paginas.push(n);
    }
    const nuevo = Object.assign({}, datos, { notas: nuevas });
    try {
      const r = await gh('PUT', RUTA, {
        message: 'Notas desde la página: ' + RUTA.split('/')[0] + ' (pág. ' + paginas.join(', ') + ')',
        content: textoAb64(JSON.stringify(nuevo, null, 1) + '\n'),
        sha, branch: RAMA,
      });
      sha = r.content.sha; ultimoCommit = r.commit.sha; datos = nuevo;
      for (const ta of cambios) { ta.dataset.original = ta.value; ta.classList.remove('nc-cambiada'); }
      enviando = false; contar();
      esperarCanva(ultimoCommit);
    } catch (x) {
      enviando = false; contar();
      msg(x.status === 409 || x.status === 422
        ? 'Alguien cambió las notas mientras editabas. Sal y vuelve a entrar.'
        : 'No se pudo guardar (' + (x.status || x.message) + '). Tus cambios siguen aquí.');
    }
  }

  async function leerEstado() {
    try { const f = await gh('GET', RUTA_ESTADO + '?ref=' + RAMA); return JSON.parse(b64aTexto(f.content)); }
    catch (x) { if (x.status === 404) return null; throw x; }
  }

  // Tras enviar: la tarea en la nube escribe el estado cuando Canva queda igual. Se mira cada 10 s, como mucho 15 min.
  async function esperarCanva(commit, texto) {
    estadoTexto = texto || 'Guardado en la página. Pasándolo a Canva…'; if (!cambiadas().length) msg(estadoTexto);
    const hasta = Date.now() + 15 * 60 * 1000;
    while (Date.now() < hasta && ultimoCommit === commit) {
      await new Promise(r => setTimeout(r, 10000));
      let e; try { e = await leerEstado(); } catch (_) { continue; }
      if (!e || e.commit !== commit) continue;
      estadoTexto = e.estado === 'ok' ? '✓ Guardado en la página y en Canva.' : '✗ Guardado en la página, pero Canva dio error: ' + (e.error || 'sin detalle');
      if (barra && !cambiadas().length) msg(estadoTexto);
      return;
    }
    if (ultimoCommit === commit) { estadoTexto = 'Guardado en la página. Canva aún no confirma (más de 15 min): avisa a Claude.'; if (barra && !cambiadas().length) msg(estadoTexto); }
  }

  async function mirarEstadoInicial() {
    try {
      const [ult] = await gh('GET', 'https://api.github.com/repos/' + REPO + '/commits?per_page=1&sha=' + RAMA + '&path=' + encodeURIComponent(RUTA));
      const e = await leerEstado();
      if (!ult) return;
      if (e && e.commit === ult.sha) estadoTexto = e.estado === 'ok' ? 'Canva está al día. Toca una nota para cambiarla.' : 'Ojo: el último envío a Canva dio error: ' + (e.error || '');
      else { ultimoCommit = ult.sha; esperarCanva(ult.sha, 'El último cambio aún se está pasando a Canva…'); return; }
      if (!cambiadas().length) msg(estadoTexto);
    } catch (_) { /* sin estado: no pasa nada */ }
  }

  // ---------- arranque ----------
  async function cargar() {
    try {
      const r = await fetch(new URL(RUTA, RAIZ).href + '?t=' + Date.now(), { cache: 'no-store' });
      datos = await r.json();
      pintarTodo();
    } catch (_) {
      for (const el of huecos()) el.innerHTML = '<p class="sin">No se pudieron cargar las notas. Recarga la página.</p>';
    }
    document.body.appendChild(candado);
    token = sessionStorage.getItem(CLAVE_SESION);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cargar); else cargar();
})();
