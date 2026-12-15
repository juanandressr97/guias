#!/usr/bin/env node
// Escribe notas-canva/llave.json: el token de GitHub cifrado con una llave al azar, y deja en
// <fichero de salida> los enlaces de edición (página#editar=<llave>) para Juan y Gaby.
// Uso (en el Mac):  node notas-canva/cifrar-llave.mjs <fichero de salida fuera del repo>
//   → pide el token por teclado (no se ve). Cambiar la llave invalida los enlaces anteriores.
// El token: de grano fino, SOLO para juanandressr97/guias, permiso «Contents: Read and write».
// Cifrado: AES-GCM 256 con clave derivada por PBKDF2-SHA256 (100 000 vueltas; la llave es al azar, no una clave humana), lo mismo que descifra notas-canva.js.
import { webcrypto as crypto } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

function preguntaOculta(texto) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.startsWith(texto)) process.stdout.write(texto); };
    rl.question(texto, v => { rl.close(); process.stdout.write('\n'); res(v.trim()); });
  });
}

const token = process.env.NC_TOKEN || await preguntaOculta('Token de GitHub: ');
const salida = process.argv[2];
if (!token || !salida) { console.error('Falta el token o el fichero de salida.'); process.exit(1); }
const clave = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');

const iter = 100000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(token)));
const b64 = u => Buffer.from(u).toString('base64');

const destino = fileURLToPath(new URL('./llave.json', import.meta.url));
writeFileSync(destino, JSON.stringify({ v: 1, iter, salt: b64(salt), iv: b64(iv), datos: b64(datos) }, null, 1) + '\n');
const base_url = 'https://juanandressr97.github.io/guias/';
writeFileSync(salida, ['bienvenida/', 'eventos/ver.html?e=el-arte-de-cuidarte'].map(p => base_url + p + '#editar=' + clave).join('\n') + '\n', { mode: 0o600 });
console.log('Escrito', destino, '— haz commit y push. Enlaces de edición en', salida);
