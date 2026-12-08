// Las 7 herramientas (tools) del servidor: 5 de consulta y 2 de registro.
// Cada una valida sus parámetros con zod y responde JSON con la FUENTE del dato.
import { z } from 'zod';
import { CATEGORIAS, PRIORIDADES, ESTADOS, clasificar } from './reglas.js';
import { buscarEnKb } from './kb.js';
import * as tickets from './tickets.js';

const ok = (datos) => ({ content: [{ type: 'text', text: JSON.stringify(datos, null, 2) }] });
const falla = (mensaje) => ({ content: [{ type: 'text', text: JSON.stringify({ error: mensaje }) }], isError: true });

// Ningún error inesperado tumba el servidor: se devuelve como {"error": ...}
const seguro = (fn) => async (args) => {
  try {
    return await fn(args);
  } catch (e) {
    console.error('[herramienta]', e);
    return falla(`Error interno del servidor: ${e.message}`);
  }
};

const numeroTicket = z.string().regex(/^[Tt]-\d{3,}$/, 'Formato de ticket: T-001').describe('Número del ticket, por ejemplo "T-004"');
const descripcion = z.string().trim().min(5, 'Describa el problema con al menos 5 caracteres').max(500)
  .describe('Descripción del problema con las palabras del usuario, por ejemplo "la impresora no imprime"');

export function registrarHerramientas(server) {
  server.registerTool('buscar_incidentes_similares', {
    title: 'Buscar incidentes similares',
    description: 'Busca tickets CERRADOS parecidos a un problema y devuelve cómo se resolvieron. '
      + 'Úsala PRIMERO ante cualquier problema nuevo, antes de abrir un ticket.',
    inputSchema: { descripcion },
  }, seguro(async ({ descripcion }) => {
    const resultados = tickets.similares(descripcion);
    return ok({ consulta: descripcion, fuente: 'tickets cerrados (datos/soporte.db)', total: resultados.length, resultados });
  }));

  server.registerTool('buscar_solucion', {
    title: 'Buscar solución documentada',
    description: 'Busca en la base de conocimiento (artículos en Markdown) y devuelve el fragmento de la solución con su '
      + 'documento de origen (uri soporte://kb/...). Úsala junto con buscar_incidentes_similares antes de abrir un ticket.',
    inputSchema: { texto: z.string().trim().min(3).max(300).describe('Problema o palabras a buscar, por ejemplo "vpn no conecta"') },
  }, seguro(async ({ texto }) => {
    const resultados = buscarEnKb(texto);
    return ok({ consulta: texto, fuente: 'base de conocimiento (carpeta kb/)', total: resultados.length, resultados });
  }));

  server.registerTool('clasificar_solicitud', {
    title: 'Clasificar solicitud',
    description: 'Asigna categoría y prioridad a una solicitud según las reglas escritas en el código '
      + '(soporte://politica-prioridades). Indica si debe escalarse a una persona (solicitudes de contraseña). '
      + 'Úsala antes de registrar_ticket y usa exactamente la categoría y prioridad que devuelve.',
    inputSchema: { descripcion },
  }, seguro(async ({ descripcion }) => ok({ ...clasificar(descripcion), fuente: 'reglas del servidor (src/reglas.js)' })));

  server.registerTool('registrar_ticket', {
    title: 'Registrar ticket',
    description: 'Crea un ticket nuevo en estado "abierto" y devuelve su número. Úsala SOLO si no hubo una solución que '
      + 'sirviera, y con la categoría y prioridad que dio clasificar_solicitud. Nunca incluyas contraseñas en la descripción.',
    inputSchema: {
      descripcion,
      usuario: z.string().regex(/^[A-Za-z0-9._-]{3,30}$/, 'Usuario: 3 a 30 letras, números, punto o guion').describe('Código del usuario que reporta, por ejemplo "usuario07"'),
      categoria: z.enum(CATEGORIAS).describe('Categoría que devolvió clasificar_solicitud'),
      prioridad: z.enum(PRIORIDADES).describe('Prioridad que devolvió clasificar_solicitud'),
    },
  }, seguro(async (args) => {
    const ticket = tickets.registrar(args);
    return ok({ ticket, mensaje: `Ticket ${ticket.numero} registrado`, fuente: 'datos/soporte.db' });
  }));

  server.registerTool('consultar_ticket', {
    title: 'Consultar ticket',
    description: 'Estado, prioridad, responsable, solución e historial de cambios de un ticket, por su número.',
    inputSchema: { numero: numeroTicket },
  }, seguro(async ({ numero }) => {
    const n = numero.toUpperCase();
    const ticket = tickets.obtenerTicket(n);
    if (!ticket) return falla(`No existe el ticket ${n}.`);
    return ok({ ticket, historial: tickets.historial(n), fuente: `ticket ${n} (datos/soporte.db)` });
  }));

  server.registerTool('actualizar_ticket', {
    title: 'Actualizar ticket',
    description: 'Cambia el estado de un ticket (abierto, en curso, cerrado) y guarda una nota en su historial. '
      + 'Para cerrar hay que dar la solución; si esa solución no está documentada, devuelve una propuesta de artículo '
      + 'nuevo para la base de conocimiento.',
    inputSchema: {
      numero: numeroTicket,
      estado: z.enum(ESTADOS).describe('Nuevo estado'),
      nota: z.string().trim().min(3).max(500).describe('Qué se hizo o por qué cambia el estado'),
      solucion: z.string().trim().max(500).optional().describe('Cómo se resolvió (obligatoria al cerrar)'),
      responsable: z.string().regex(/^[A-Za-z0-9._-]{3,30}$/).optional().describe('Técnico asignado, por ejemplo "tecnico02"'),
    },
  }, seguro(async (args) => {
    const r = tickets.actualizar({ ...args, numero: args.numero.toUpperCase() });
    if (r.error) return falla(r.error);
    return ok({ ...r, fuente: `ticket ${r.ticket.numero} (datos/soporte.db)` });
  }));

  server.registerTool('listar_tickets', {
    title: 'Listar tickets',
    description: 'Lista tickets filtrando por estado, prioridad y categoría, de mayor a menor prioridad. '
      + 'Usa estado "pendientes" para abiertos + en curso (por ejemplo: "¿qué tickets de prioridad alta siguen abiertos?").',
    inputSchema: {
      estado: z.enum([...ESTADOS, 'pendientes']).optional().describe('abierto, en curso, cerrado o pendientes (abiertos y en curso)'),
      prioridad: z.enum(PRIORIDADES).optional().describe('alta, media o baja'),
      categoria: z.enum(CATEGORIAS).optional().describe('Categoría del ticket'),
    },
  }, seguro(async (filtros) => {
    const lista = tickets.listar(filtros);
    return ok({ filtros, total: lista.length, tickets: lista, fuente: 'datos/soporte.db' });
  }));
}
