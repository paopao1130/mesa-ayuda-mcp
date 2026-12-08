// Base de conocimiento: archivos Markdown de la carpeta kb/. Solo lectura.
// Los artículos son los .md normales; las políticas empiezan con "_" (kb/_politica-prioridades.md).
import fs from 'node:fs';
import path from 'node:path';
import { CARPETA_KB } from './rutas.js';
import { palabrasClave, coincidencia, sinComentarios } from './texto.js';

function leerArchivo(nombre) {
  return fs.readFileSync(path.join(CARPETA_KB, `${nombre}.md`), 'utf8');
}

const titulo = (md, respaldo) => (md.match(/^#\s+(.+)$/m)?.[1] ?? respaldo).trim();

// Lista de artículos (sin las políticas)
export function listarArticulos() {
  return fs.readdirSync(CARPETA_KB)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .map((f) => {
      const nombre = f.replace(/\.md$/, '');
      return { nombre, titulo: titulo(leerArchivo(nombre), nombre), uri: `soporte://kb/${nombre}` };
    });
}

// Contenido completo de un artículo. Solo acepta nombres que EXISTEN en la carpeta:
// así nadie puede pedir "../../datos/soporte.db" (recorrido de rutas).
export function leerArticulo(nombre) {
  const existe = listarArticulos().some((a) => a.nombre === nombre);
  if (!existe) return null;
  return leerArchivo(nombre);
}

export function leerPolitica(nombre) {
  return leerArchivo(`_${nombre}`);
}

// Sección "## Solución" de un artículo (o el inicio si no tiene esa sección), sin comentarios HTML
function fragmentoSolucion(md) {
  const limpio = sinComentarios(md);
  const m = limpio.match(/##\s+Soluci[oó]n\s*\n([\s\S]*?)(\n##\s|$)/i);
  return (m ? m[1] : limpio).trim().slice(0, 700);
}

// Artículos que responden a un texto: pesa más que la palabra esté en el título o en las palabras clave
export function buscarEnKb(texto, maximo = 3) {
  const consulta = palabrasClave(texto);
  return listarArticulos()
    .map((a) => {
      const md = leerArchivo(a.nombre);
      const claves = md.match(/\*\*Palabras clave:\*\*\s*(.+)/)?.[1] ?? '';
      const puntaje = 3 * coincidencia(consulta, palabrasClave(a.titulo))
        + 2 * coincidencia(consulta, palabrasClave(claves))
        + coincidencia(consulta, palabrasClave(sinComentarios(md)));
      return { ...a, puntaje };
    })
    .filter((a) => a.puntaje >= 0.5)
    .sort((x, y) => y.puntaje - x.puntaje)
    .slice(0, maximo)
    .map((a) => ({
      articulo: a.nombre,
      titulo: a.titulo,
      uri: a.uri,
      fragmento: fragmentoSolucion(leerArchivo(a.nombre)),
      relevancia: Number((a.puntaje / 6).toFixed(2)),
    }));
}
