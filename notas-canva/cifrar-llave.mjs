#!/usr/bin/env node
// Escribe notas-canva/llave.json: el token de GitHub cifrado con la clave del candado.
// Uso (en el Mac, sin que el token ni la clave queden en el historial):
//   node notas-canva/cifrar-llave.mjs        → pide el token y la clave por teclado (no se ven)
// El token: de grano fino, SOLO para juanandressr97/guias, permiso «Contents: Read and write».
// Cifrado: AES-GCM 256 con clave derivada por PBKDF2-SHA256 (600 000 vueltas), lo mismo que descifra notas-canva.js.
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
const clave = process.env.NC_CLAVE || await preguntaOculta('Clave del candado: ');
if (!token || !clave) { console.error('Falta el token o la clave.'); process.exit(1); }

const iter = 600000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(token)));
const b64 = u => Buffer.from(u).toString('base64');

const destino = fileURLToPath(new URL('./llave.json', import.meta.url));
writeFileSync(destino, JSON.stringify({ v: 1, iter, salt: b64(salt), iv: b64(iv), datos: b64(datos) }, null, 1) + '\n');
console.log('Escrito', destino, '— haz commit y push de ese fichero.');
