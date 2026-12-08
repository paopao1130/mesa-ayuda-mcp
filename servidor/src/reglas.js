// Reglas de clasificación (kb/_politica-prioridades.md y kb/_politica-seguridad.md).
// Las decide el CÓDIGO, no el modelo: la misma descripción siempre da la misma categoría y prioridad.
import { normalizar } from './texto.js';

export const CATEGORIAS = ['red', 'hardware', 'software', 'correo', 'acceso', 'otro'];
export const PRIORIDADES = ['alta', 'media', 'baja'];
export const ESTADOS = ['abierto', 'en curso', 'cerrado'];

// Solicitud de contraseña: menciona la contraseña Y pide restablecerla/recuperarla, o habla de usuario bloqueado.
// "Outlook pide la contraseña a cada rato" NO es una solicitud de contraseña.
const CONTRASENA = /(contrasena|clave|password)/;
const PEDIR_CONTRASENA = /(olvid|restablec|recuper|resete|cambiar|nueva|perd|desbloque)/;
const BLOQUEADO = /bloquead/;

// Categoría: gana la que más palabras tenga; si empatan, la que va primero en esta lista
const REGLAS_CATEGORIA = [
  { categoria: 'acceso', palabras: ['permiso', 'acceso al sistema', 'acceso a', 'bloquead', 'usuario de red'] },
  { categoria: 'correo', palabras: ['correo', 'outlook', 'email', 'rebota', 'buzon', 'adjunto'] },
  { categoria: 'software', palabras: ['excel', 'word', 'office', 'teams', 'instalar', 'programa', 'python', 'macro', 'aplicacion', 'csv'] },
  { categoria: 'red', palabras: ['vpn', 'wifi', 'wi-fi', 'internet', 'red', 'carpeta compartida', 'servidor de archivos', 'conecta', 'desconecta'] },
  { categoria: 'hardware', palabras: ['impresora', 'imprim', 'monitor', 'pantalla', 'teclado', 'mouse', 'portatil', 'bateria', 'escaner', 'videoproyector', 'computador', 'equipo'] },
];

// Prioridad: la primera regla que coincide decide (alta → media → baja); si ninguna, media
const REGLAS_PRIORIDAD = [
  { prioridad: 'alta', palabras: ['no puedo trabajar', 'bloquead', 'no conecta', 'caido', 'caida', 'no responde', 'todo el piso', 'todos', 'nadie', 'virus', 'urgente', 'rebota', 'no llegan correos', 'ningun correo'] },
  { prioridad: 'media', palabras: ['se cierra', 'se congela', 'no imprime', 'error', 'parpadea', 'no funciona', 'no abre'] },
  { prioridad: 'baja', palabras: ['solicito', 'instalar', 'necesito un', 'lento', 'teclado', 'mouse', 'videoproyector'] },
];

const encontradas = (texto, palabras) => palabras.filter((p) => texto.includes(p));

export function clasificar(descripcion) {
  const t = normalizar(descripcion);

  if (CONTRASENA.test(t) && PEDIR_CONTRASENA.test(t) || BLOQUEADO.test(t)) {
    return {
      categoria: 'acceso',
      prioridad: 'alta',
      escalar_a_persona: true,
      regla: 'Solicitud de contraseña o usuario bloqueado → acceso, alta y se escala a una persona (política de seguridad, punto 2)',
      aviso: 'El bot no pide, cambia ni muestra contraseñas. Una persona de la mesa de ayuda verifica la identidad y la restablece.',
    };
  }

  let categoria = 'otro';
  let mejor = 0;
  let razonCategoria = 'ninguna palabra conocida → otro';
  for (const r of REGLAS_CATEGORIA) {
    const p = encontradas(t, r.palabras);
    if (p.length > mejor) {
      mejor = p.length;
      categoria = r.categoria;
      razonCategoria = `${p.map((x) => `'${x}'`).join(', ')} → ${r.categoria}`;
    }
  }

  let prioridad = 'media';
  let razonPrioridad = 'ninguna regla aplica → media (por defecto)';
  for (const r of REGLAS_PRIORIDAD) {
    const p = encontradas(t, r.palabras);
    if (p.length) {
      prioridad = r.prioridad;
      razonPrioridad = `${p.map((x) => `'${x}'`).join(', ')} → ${r.prioridad}`;
      break;
    }
  }

  return { categoria, prioridad, escalar_a_persona: false, regla: `${razonCategoria}; ${razonPrioridad}` };
}
