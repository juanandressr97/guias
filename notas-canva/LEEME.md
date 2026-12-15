# Notas del orador editables, con envío a Canva

Sirve para cualquier página de este repo que enseñe diapositivas de un diseño de Canva con sus
notas del orador. Con el candado abierto (solo Juan, con su clave) cada nota se puede editar y
«Enviar cambios» las deja iguales en la página y en las notas del diseño ORIGINAL de Canva
(versión nueva del mismo diseño, nunca una copia). Nada revisa cada X minutos.

Páginas conectadas: `bienvenida/` (QR 1, diseño DAHcmfVrnfo).

## Cómo va

1. La página pinta las notas desde `<carpeta>/notas-canva.json`. Ese fichero es el único sitio
   de las notas: no se copian en el HTML.
2. El candado (🔒, abajo a la derecha) pide la clave. Con ella el navegador descifra
   `notas-canva/llave.json` (un token de GitHub cifrado con AES-GCM; clave derivada con
   PBKDF2-SHA256, 600 000 vueltas). Sin la clave nadie puede editar.
3. «Enviar cambios» hace un commit de `<carpeta>/notas-canva.json` en `main` por la API de GitHub.
   - El workflow «Publicar» publica la página (1-2 min).
   - El mismo push despierta UNA vez la tarea en la nube «Notas a Canva (páginas de guías)»
     (claude.ai/code/routines/trig_01XkzDzprtv7AKGvPQ4abva2), que tiene el conector de Canva.
     Repasa todos los `notas-canva.json` del repo, cambia en Canva solo las notas que difieren
     (`replace_speaker_notes` sobre el diseño original), lo comprueba y escribe
     `<carpeta>/notas-canva.estado.json` con el commit que dejó al día.
4. La página, tras enviar, mira ese estado cada 10 s (máximo 15 min) y dice
   «✓ Guardado en la página y en Canva» o el error.

Por qué así: Canva no deja que una página web cambie sus notas; solo el conector de Canva puede.
La tarea en la nube no depende del Mac ni de una sesión abierta, y solo corre cuando hay un envío.

## Conectar una página nueva

1. Crea `<carpeta>/notas-canva.json`:
   ```json
   {"diseno": "<id del diseño de Canva, p. ej. DAHcmfVrnfo>",
    "notas": {"1": "<notas de la página 1, tal cual están en Canva>", "2": "…"}}
   ```
   Las claves son el número de página en Canva (empieza en 1). Las páginas que no estén no se tocan.
   Cópialas exactas de Canva (read-design con `presenter_notes`).
2. En el HTML, donde van las notas de cada diapositiva, un contenedor vacío con el número de página
   de Canva, y al final el script con la ruta del JSON dentro del repo:
   ```html
   <div class="notas" data-nota="3"></div>
   …
   <script src="../notas-canva/notas-canva.js" data-ruta="<carpeta>/notas-canva.json" defer></script>
   ```
   Si la página está a más profundidad, ajusta el `src` (`../../notas-canva/…`).
   Opcionales: `data-repo` (por defecto `juanandressr97/guias`) y `data-rama` (por defecto `main`).
3. Para pintar las notas a tu manera, define antes del script
   `window.NotasCanva = {pintar: (el, texto) => { … }}`. Por defecto: las líneas que empiezan
   por «-» son una lista, las demás párrafos, y no se enseña un número suelto en la última línea
   (lo deja el .pptx; al editar se conserva tal cual).
4. Haz commit y push. La primera vez la tarea en la nube deja `notas-canva.estado.json`.

No hace falta tocar la tarea en la nube: recorre todos los `notas-canva.json` del repo.

## Qué hace falta (una sola vez)

- La app de Claude en GitHub instalada en este repo (es la que entrega el push a la tarea en la nube
  y le deja escribir el estado).
- `notas-canva/llave.json`: token de GitHub de grano fino, solo para `juanandressr97/guias`,
  permiso «Contents: Read and write». Se genera en el Mac con
  `node notas-canva/cifrar-llave.mjs` (pide el token y la clave sin enseñarlos).
  Cambiar la clave o el token = volver a correrlo y hacer push.
- La tarea en la nube con el conector de Canva conectado en claude.ai.

## Si algo falla

- «Clave incorrecta»: la clave no descifra `llave.json`.
- «La llave guardada ya no vale»: el token caducó o se revocó → token nuevo y `cifrar-llave.mjs`.
- «Canva dio error: …» o «Canva aún no confirma»: mira la última corrida de la tarea en la nube
  (claude.ai/code/routines). La página ya quedó guardada; reintentar = volver a enviar o
  «Run now» en la tarea.
- Si alguien cambia las notas en Canva a mano, la página no se entera: el siguiente envío
  desde la página las pisa con lo que tenga el JSON.
