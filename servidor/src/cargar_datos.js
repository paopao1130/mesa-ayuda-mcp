// Carga datos/tickets.csv en la base de datos (borra lo anterior). Uso: npm run datos
import fs from 'node:fs';
import { db } from './db.js';
import { ARCHIVO_CSV } from './rutas.js';

const lineas = fs.readFileSync(ARCHIVO_CSV, 'utf8').trim().split(/\r?\n/);
const columnas = lineas[0].split(',');
const tickets = lineas.slice(1).map((linea, i) => {
  const valores = linea.split(',');
  if (valores.length !== columnas.length) {
    throw new Error(`Fila ${i + 2} del CSV: tiene ${valores.length} columnas y deben ser ${columnas.length}`);
  }
  return Object.fromEntries(columnas.map((c, j) => [c, valores[j].trim()]));
});

const insertarTicket = db.prepare(`INSERT INTO tickets
  (numero, fecha, usuario, descripcion, categoria, prioridad, estado, responsable, solucion)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insertarHistorial = db.prepare('INSERT INTO historial (numero, fecha, estado, nota) VALUES (?, ?, ?, ?)');

db.exec('BEGIN');
try {
  db.exec('DELETE FROM historial; DELETE FROM tickets;');
  for (const t of tickets) {
    insertarTicket.run(t.numero, t.fecha, t.usuario, t.descripcion, t.categoria, t.prioridad, t.estado,
      t.responsable || null, t.solucion || null);
    insertarHistorial.run(t.numero, `${t.fecha} 08:00`, 'abierto', 'Ticket creado');
    if (t.estado !== 'abierto') {
      insertarHistorial.run(t.numero, `${t.fecha} 09:00`, 'en curso', `Asignado a ${t.responsable}`);
    }
    if (t.estado === 'cerrado') {
      insertarHistorial.run(t.numero, `${t.fecha} 11:00`, 'cerrado', `Solución: ${t.solucion}`);
    }
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}

const { n } = db.prepare('SELECT COUNT(*) AS n FROM tickets').get();
const { h } = db.prepare('SELECT COUNT(*) AS h FROM historial').get();
console.log(`${n} tickets cargados (${h} entradas de historial)`);
