// Operaciones sobre los tickets. Toda la lógica de negocio vive aquí; las herramientas solo la exponen.
import { db, hoy, ahora } from './db.js';
import { palabrasClave, coincidencia, retirarContrasenas } from './texto.js';
import { buscarEnKb } from './kb.js';

const ORDEN_PRIORIDAD = "CASE prioridad WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END";

export function obtenerTicket(numero) {
  return db.prepare('SELECT * FROM tickets WHERE numero = ?').get(numero) ?? null;
}

export function listar({ estado, prioridad, categoria } = {}) {
  const condiciones = [];
  const valores = [];
  if (estado === 'pendientes') condiciones.push("estado IN ('abierto', 'en curso')");
  else if (estado) { condiciones.push('estado = ?'); valores.push(estado); }
  if (prioridad) { condiciones.push('prioridad = ?'); valores.push(prioridad); }
  if (categoria) { condiciones.push('categoria = ?'); valores.push(categoria); }
  const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  return db.prepare(`SELECT numero, fecha, usuario, descripcion, categoria, prioridad, estado, responsable
    FROM tickets ${donde} ORDER BY ${ORDEN_PRIORIDAD}, fecha DESC, numero DESC`).all(...valores);
}

// Tickets CERRADOS que comparten palabras clave con la descripción, del más parecido al menos
export function similares(descripcion, maximo = 5) {
  const consulta = palabrasClave(descripcion);
  return db.prepare("SELECT numero, descripcion, categoria, solucion FROM tickets WHERE estado = 'cerrado'").all()
    .map((t) => ({ ...t, coincidencia: Number(coincidencia(consulta, palabrasClave(t.descripcion)).toFixed(2)) }))
    .filter((t) => t.coincidencia >= 0.34)
    .sort((a, b) => b.coincidencia - a.coincidencia)
    .slice(0, maximo);
}

export function historial(numero) {
  return db.prepare('SELECT fecha, estado, nota FROM historial WHERE numero = ? ORDER BY id').all(numero);
}

function siguienteNumero() {
  const { maximo } = db.prepare("SELECT MAX(CAST(SUBSTR(numero, 3) AS INTEGER)) AS maximo FROM tickets").get();
  return `T-${String((maximo ?? 0) + 1).padStart(3, '0')}`;
}

export function registrar({ descripcion, usuario, categoria, prioridad }) {
  const numero = siguienteNumero();
  const texto = retirarContrasenas(descripcion.trim());
  db.prepare(`INSERT INTO tickets (numero, fecha, usuario, descripcion, categoria, prioridad, estado, responsable, solucion)
    VALUES (?, ?, ?, ?, ?, ?, 'abierto', NULL, NULL)`).run(numero, hoy(), usuario, texto, categoria, prioridad);
  db.prepare('INSERT INTO historial (numero, fecha, estado, nota) VALUES (?, ?, ?, ?)')
    .run(numero, ahora(), 'abierto', 'Ticket creado');
  return obtenerTicket(numero);
}

// Cambia el estado y guarda la nota. Devuelve { ticket } o { error }.
export function actualizar({ numero, estado, nota, solucion, responsable }) {
  const t = obtenerTicket(numero);
  if (!t) return { error: `No existe el ticket ${numero}.` };
  if (t.estado === 'cerrado') return { error: `El ticket ${numero} ya está cerrado; para un problema nuevo registre otro ticket.` };
  const solucionFinal = (solucion ?? '').trim() || null;
  if (estado === 'cerrado' && !solucionFinal) return { error: 'Para cerrar un ticket hay que escribir la solución.' };

  const notaLimpia = retirarContrasenas(nota.trim());
  db.prepare('UPDATE tickets SET estado = ?, responsable = COALESCE(?, responsable), solucion = COALESCE(?, solucion) WHERE numero = ?')
    .run(estado, responsable ?? null, solucionFinal && retirarContrasenas(solucionFinal), numero);
  db.prepare('INSERT INTO historial (numero, fecha, estado, nota) VALUES (?, ?, ?, ?)').run(numero, ahora(), estado, notaLimpia);

  const resultado = { ticket: obtenerTicket(numero) };
  // Requisito 5: si se cierra con una solución que no está documentada, se propone un artículo nuevo
  if (estado === 'cerrado' && !estaDocumentada(t.descripcion, solucionFinal)) {
    resultado.propuesta_articulo = propuestaArticulo(resultado.ticket);
  }
  return resultado;
}

// ¿Algún artículo trata el mismo problema y la misma solución?
function estaDocumentada(descripcion, solucion) {
  const [mejor] = buscarEnKb(`${descripcion} ${solucion}`, 1);
  if (!mejor) return false;
  const pasos = palabrasClave(mejor.fragmento);
  return coincidencia(palabrasClave(solucion), pasos) >= 0.5;
}

// Borrador armado por el código a partir del ticket (no lo inventa el modelo)
function propuestaArticulo(t) {
  const nombre = t.descripcion.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  const pasos = t.solucion.split(/;\s*|\.\s+/).filter(Boolean).map((p, i) => `${i + 1}. ${p.trim()}`).join('\n');
  return {
    archivo_sugerido: `kb/${nombre}.md`,
    titulo: t.descripcion,
    contenido_md: `# ${t.descripcion}\n**Categoría:** ${t.categoria} · **Palabras clave:** _(completar)_\n\n## Síntomas\n- ${t.descripcion}\n\n## Solución\n${pasos}\n\n## Cuándo escalar\n_(completar)_\n\n**Tickets relacionados:** ${t.numero}\n`,
    nota: 'Borrador para revisión de un técnico: el servidor no modifica la base de conocimiento.',
  };
}
