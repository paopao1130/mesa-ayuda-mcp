// Base de datos SQLite (módulo node:sqlite, incluido en Node 22). Solo el servidor la toca.
import { DatabaseSync } from 'node:sqlite';
import { ARCHIVO_DB } from './rutas.js';

export const db = new DatabaseSync(ARCHIVO_DB);

db.exec(`
  CREATE TABLE IF NOT EXISTS tickets (
    numero      TEXT PRIMARY KEY,
    fecha       TEXT NOT NULL,
    usuario     TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    categoria   TEXT NOT NULL,
    prioridad   TEXT NOT NULL,
    estado      TEXT NOT NULL,
    responsable TEXT,
    solucion    TEXT
  );
  CREATE TABLE IF NOT EXISTS historial (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    numero TEXT NOT NULL REFERENCES tickets(numero),
    fecha  TEXT NOT NULL,
    estado TEXT NOT NULL,
    nota   TEXT NOT NULL
  );
`);

// Fecha y hora LOCALES (no UTC): "2026-12-05" y "2026-12-05 14:30"
const dos = (n) => String(n).padStart(2, '0');
export function hoy(d = new Date()) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}
export function ahora(d = new Date()) {
  return `${hoy(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}
