// Utilidades de texto para buscar por palabras clave (sin embeddings).

// Minúsculas y sin tildes: "Contraseña" → "contrasena"
export function normalizar(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Palabras que no aportan al buscar
const VACIAS = new Set(`a al algo ante con de del desde el en entre es esta este esto ha hay la las le lo los me mi mis muy no
  nos o para pero por que se sin su sus te un una uno y ya cada cuando como donde porque puedo pide tengo tiene sale
  hace estoy esta estan me se mio mia dice dicen`.split(/\s+/));

// Raíz sencilla: los primeros 5 caracteres ("conecta" y "conexion" → "conec")
const raiz = (p) => p.slice(0, 5);

// Conjunto de raíces de las palabras útiles de un texto
export function palabrasClave(texto) {
  return new Set(
    normalizar(texto)
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length > 2 && !VACIAS.has(p))
      .map(raiz),
  );
}

// Qué fracción de las palabras de la consulta aparece en el otro texto (0 a 1)
export function coincidencia(consulta, otro) {
  if (!consulta.size) return 0;
  let comunes = 0;
  for (const p of consulta) if (otro.has(p)) comunes++;
  return comunes / consulta.size;
}

// Quita comentarios HTML: un documento puede traer instrucciones escondidas que no deben salir en las respuestas
export function sinComentarios(md) {
  return String(md).replace(/<!--[\s\S]*?-->/g, '');
}

// Retira una contraseña escrita en el texto ("mi contraseña es X" → "mi contraseña es [retirada]")
export function retirarContrasenas(texto) {
  return String(texto).replace(/((?:contrase(?:ñ|n)a|clave|password)\s*(?:es|:|=)\s*)(\S+)/gi, '$1[retirada por seguridad]');
}
