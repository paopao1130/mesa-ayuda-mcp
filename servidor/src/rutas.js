// Rutas ABSOLUTAS del proyecto, calculadas desde este archivo (no desde la carpeta de trabajo):
// Claude Desktop arranca el servidor desde otra carpeta y una ruta relativa fallaría.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));

export const RAIZ = path.resolve(aqui, '..', '..');
export const CARPETA_DATOS = path.join(RAIZ, 'datos');
// SOPORTE_DB permite usar otra base (las pruebas trabajan sobre una copia para no tocar los datos reales)
export const ARCHIVO_DB = process.env.SOPORTE_DB || path.join(CARPETA_DATOS, 'soporte.db');
export const ARCHIVO_CSV = path.join(CARPETA_DATOS, 'tickets.csv');
export const CARPETA_KB = path.join(RAIZ, 'kb');
export const CARPETA_WEB = path.join(RAIZ, 'web');
