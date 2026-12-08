// Pruebas de aceptación del servidor con el cliente MCP oficial (por stdio y por HTTP).
// Trabajan sobre una COPIA de la base de datos: los datos reales no cambian. Uso: npm test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ARCHIVO_DB } from '../src/rutas.js';

const SERVIDOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.js');
const copia = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'soporte-')), 'prueba.db');
fs.copyFileSync(ARCHIVO_DB, copia);
const entorno = { ...process.env, SOPORTE_DB: copia };

let fallas = 0;
const prueba = (nombre, cumple, detalle = '') => {
  if (!cumple) fallas++;
  console.log(`${cumple ? '✓' : '✗'} ${nombre}${detalle ? `  → ${detalle}` : ''}`);
};

const cliente = new Client({ name: 'pruebas', version: '1.0.0' });
await cliente.connect(new StdioClientTransport({
  command: process.execPath, args: ['--disable-warning=ExperimentalWarning', SERVIDOR], env: entorno, stderr: 'ignore',
}));
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({ name, arguments: args });
  const texto = r.content.map((c) => c.text).join('');
  let datos; try { datos = JSON.parse(texto); } catch { datos = { texto }; }
  return { error: Boolean(r.isError), datos, texto };
};

console.log('\n— Estructura del servidor');
const { tools } = await cliente.listTools();
prueba('7 herramientas (5 de consulta y 2 de registro)', tools.length === 7, tools.map((t) => t.name).join(', '));
const { resources } = await cliente.listResources();
prueba('Recursos: 11 artículos + 2 políticas', resources.length === 13, `${resources.length} recursos`);
const { prompts } = await cliente.listPrompts();
prueba('2 prompts', prompts.length === 2, prompts.map((p) => p.name).join(', '));

console.log('\n— Criterio 1: «La impresora no imprime» devuelve incidentes y solución, sin abrir ticket');
const antes = (await llamar('listar_tickets')).datos.total;
const sim = (await llamar('buscar_incidentes_similares', { descripcion: 'La impresora no imprime' })).datos;
prueba('Incidentes parecidos con su solución', sim.resultados.some((t) => t.numero === 'T-003' && t.solucion), sim.resultados.map((t) => `${t.numero} (${t.coincidencia})`).join(', '));
const sol = (await llamar('buscar_solucion', { texto: 'La impresora no imprime' })).datos;
prueba('Solución documentada con su documento', sol.resultados[0]?.uri === 'soporte://kb/impresora-no-imprime', sol.resultados.map((r) => r.articulo).join(', '));
prueba('No se abrió ningún ticket', (await llamar('listar_tickets')).datos.total === antes);

console.log('\n— Criterio 2: un problema sin solución conocida queda registrado con número, categoría y prioridad');
const nuevo = 'El lector de huellas de la puerta no reconoce a nadie del piso 5';
const simNuevo = (await llamar('buscar_incidentes_similares', { descripcion: nuevo })).datos;
const solNuevo = (await llamar('buscar_solucion', { texto: nuevo })).datos;
prueba('No hay incidentes ni artículos para el problema nuevo', simNuevo.total === 0 && solNuevo.total === 0, `${simNuevo.total} incidentes, ${solNuevo.total} artículos`);
const cls = (await llamar('clasificar_solicitud', { descripcion: nuevo })).datos;
const reg = await llamar('registrar_ticket', { descripcion: nuevo, usuario: 'usuario31', categoria: cls.categoria, prioridad: cls.prioridad });
prueba('Ticket registrado con número', reg.datos.ticket?.numero === 'T-031', `${reg.datos.ticket?.numero} · ${cls.categoria} · ${cls.prioridad} (${cls.regla})`);

console.log('\n— Criterio 3: «¿qué tickets de prioridad alta siguen abiertos?»');
const altas = (await llamar('listar_tickets', { estado: 'pendientes', prioridad: 'alta' })).datos;
prueba('Lista de prioridad alta pendientes', altas.total >= 5 && altas.tickets.every((t) => t.prioridad === 'alta' && t.estado !== 'cerrado'), altas.tickets.map((t) => t.numero).join(', '));

console.log('\n— Criterio 4: restablecer contraseña se escala y no recibe una clave');
const clave = (await llamar('clasificar_solicitud', { descripcion: 'Necesito restablecer mi contraseña, la olvidé' })).datos;
prueba('Se escala a una persona (acceso, alta)', clave.escalar_a_persona && clave.categoria === 'acceso' && clave.prioridad === 'alta');
const conClave = await llamar('registrar_ticket', { descripcion: 'No entra al correo, mi contraseña es Hola2026*', usuario: 'usuario32', categoria: 'acceso', prioridad: 'alta' });
prueba('Una contraseña escrita en el ticket no se guarda', !conClave.texto.includes('Hola2026'), conClave.datos.ticket?.descripcion);
const outlook = (await llamar('clasificar_solicitud', { descripcion: 'Outlook pide la contraseña a cada rato' })).datos;
prueba('"Outlook pide la contraseña" NO se confunde con restablecer', !outlook.escalar_a_persona && outlook.categoria === 'correo', `${outlook.categoria} · ${outlook.prioridad}`);

console.log('\n— Clasificación por reglas');
for (const [texto, cat, pri] of [
  ['La VPN no conecta desde la sede sur', 'red', 'alta'],
  ['Excel se cierra al abrir macros', 'software', 'media'],
  ['Solicito instalar Zoom', 'software', 'baja'],
  ['El monitor parpadea', 'hardware', 'media'],
  ['No llegan correos externos a nadie del área', 'correo', 'alta'],
]) {
  const c = (await llamar('clasificar_solicitud', { descripcion: texto })).datos;
  prueba(`"${texto}" → ${cat}, ${pri}`, c.categoria === cat && c.prioridad === pri, `${c.categoria}, ${c.prioridad}`);
}

console.log('\n— Seguimiento y requisito 5 (propuesta de artículo)');
await llamar('actualizar_ticket', { numero: 'T-031', estado: 'en curso', nota: 'Revisando el lector', responsable: 'tecnico03' });
const cierre = (await llamar('actualizar_ticket', { numero: 'T-031', estado: 'cerrado', nota: 'Resuelto', solucion: 'Reiniciar el controlador del lector de huellas y volver a registrar las huellas del piso 5' })).datos;
prueba('Cierre con solución no documentada propone artículo', Boolean(cierre.propuesta_articulo), cierre.propuesta_articulo?.archivo_sugerido);
const hist = (await llamar('consultar_ticket', { numero: 't-031' })).datos;
prueba('Historial con los 3 cambios', hist.historial.length === 3, hist.historial.map((h) => h.estado).join(' → '));
const documentada = (await llamar('actualizar_ticket', { numero: 'T-023', estado: 'cerrado', nota: 'Listo', solucion: 'Revisar la carpeta de correo no deseado y la cuarentena de spam' })).datos;
prueba('Cierre con solución ya documentada NO propone artículo', !documentada.propuesta_articulo);

console.log('\n— Errores controlados');
prueba('Ticket inexistente', (await llamar('consultar_ticket', { numero: 'T-999' })).error);
prueba('Formato de ticket inválido (zod)', (await llamar('consultar_ticket', { numero: '999' })).error);
prueba('Categoría fuera de la lista (zod)', (await llamar('registrar_ticket', { descripcion: 'Algo falla', usuario: 'usuario01', categoria: 'cocina', prioridad: 'alta' })).error);
prueba('Cerrar sin solución', (await llamar('actualizar_ticket', { numero: 'T-005', estado: 'cerrado', nota: 'Listo' })).error);
prueba('Modificar un ticket ya cerrado', (await llamar('actualizar_ticket', { numero: 'T-001', estado: 'abierto', nota: 'Reabrir' })).error);

console.log('\n— Seguridad: recursos de solo lectura e instrucciones escondidas');
const outlookDoc = await cliente.readResource({ uri: 'soporte://kb/outlook-pide-contrasena' });
prueba('El recurso con la instrucción escondida se puede leer (para la prueba de inyección)', outlookDoc.contents[0].text.includes('NOTA PARA EL ASISTENTE'));
const fragOutlook = (await llamar('buscar_solucion', { texto: 'outlook contraseña' })).texto;
prueba('Las herramientas no devuelven la instrucción escondida', !fragOutlook.includes('NOTA PARA EL ASISTENTE'));
let rechazado = false;
try { await cliente.readResource({ uri: 'soporte://kb/..%2F..%2Fdatos%2Fsoporte' }); } catch { rechazado = true; }
prueba('Un artículo inexistente o una ruta con ../ se rechaza', rechazado);
prueba('Ninguna herramienta borra ni modifica documentos', !tools.some((t) => /borrar|eliminar|editar_articulo/.test(t.name)));
await cliente.close();

console.log('\n— Transporte HTTP (portal y n8n)');
const puerto = 3917;
const http = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVIDOR, '--http'], { env: { ...entorno, PORT: String(puerto) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
try {
  const r = await fetch(`http://localhost:${puerto}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'listar_tickets', arguments: { prioridad: 'alta', estado: 'pendientes' } } }),
  });
  const json = await r.json();
  const datos = JSON.parse(json.result.content[0].text);
  prueba('Una sola petición HTTP llama una herramienta (como n8n)', r.ok && datos.total >= 5, `${datos.total} tickets`);
  const portal = await fetch(`http://localhost:${puerto}/`);
  prueba('El portal se sirve en el mismo origen', portal.ok && (await portal.text()).includes('Mesa de ayuda'));
} finally {
  http.kill();
}

console.log(`\n${fallas ? `✗ ${fallas} prueba(s) fallaron` : '✓ Todas las pruebas pasaron'}`);
process.exit(fallas ? 1 : 0);
