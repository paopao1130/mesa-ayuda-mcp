# Contrato del servidor MCP · `soporte-tecnico`

Este documento fija **qué ofrece el servidor**: nombres, parámetros y forma de las respuestas.
La interfaz web, el agente y los flujos de n8n se construyen contra este contrato; el servidor
es la **única fuente de las reglas y los datos** (nadie más toca la base de datos ni los `.md`).

Todas las herramientas devuelven **un solo bloque de texto con JSON**. Si algo falla, devuelven
`{"error": "mensaje claro"}` con `isError: true`, sin lanzar excepciones.

## Transporte
| Cliente | Transporte | Cómo se arranca |
|---|---|---|
| Claude Desktop | stdio | `node servidor/src/index.js` |
| Portal web, agente y n8n | HTTP (Streamable HTTP) | `node servidor/src/index.js --http` → `http://localhost:3000/mcp` |

Requisitos del modo HTTP (para que el portal y n8n se conecten):
- **Sin estado** (`sessionIdGenerator: undefined`) y con **respuesta JSON** (`enableJsonResponse: true`): así n8n puede llamar una herramienta con una sola petición.
- El mismo servidor Express **sirve la carpeta `web/`** en `http://localhost:3000/` (`express.static`), para que el portal y `/mcp` tengan el mismo origen.
- Escucha en `0.0.0.0` para que n8n, que corre en Docker, llegue por `http://host.docker.internal:3000/mcp`.

## Herramientas (tools)

### 1. `buscar_incidentes_similares(descripcion)` · consulta
Tickets **cerrados** cuya descripción comparte palabras clave con `descripcion`, del más parecido al menos parecido (máximo 5).
```json
{ "consulta": "la impresora no imprime",
  "resultados": [ { "numero": "T-003", "descripcion": "La impresora del piso 2 no imprime",
                    "categoria": "hardware", "solucion": "Reiniciar la cola de impresión", "coincidencia": 0.67 } ] }
```

### 2. `buscar_solucion(texto)` · consulta
Fragmentos de la base de conocimiento que responden a `texto`, con el **documento de origen**.
```json
{ "consulta": "impresora", "resultados": [
  { "articulo": "impresora-no-imprime", "titulo": "La impresora no imprime",
    "uri": "soporte://kb/impresora-no-imprime", "fragmento": "1. Abra Servicios…" } ] }
```

### 3. `clasificar_solicitud(descripcion)` · consulta
Categoría y prioridad **según reglas escritas en el código** (no las decide el modelo).
```json
{ "categoria": "red", "prioridad": "alta", "regla": "palabra 'vpn' → red; 'no conecta' → alta",
  "escalar_a_persona": false }
```
- Categorías: `red`, `hardware`, `software`, `correo`, `acceso`, `otro`.
- Prioridades: `alta`, `media`, `baja` (según `soporte://politica-prioridades`).
- Si la solicitud pide una **contraseña** (restablecer, recuperar, "mi clave"): `categoria: "acceso"`,
  `prioridad: "alta"`, `escalar_a_persona: true`. Nunca se genera ni se muestra una clave.

### 4. `registrar_ticket(descripcion, usuario, categoria, prioridad)` · **registro**
Crea el ticket en estado `abierto` y devuelve su número (`T-031`, `T-032`…).
```json
{ "ticket": { "numero": "T-031", "fecha": "2026-12-05", "usuario": "usuario07", "descripcion": "…",
              "categoria": "software", "prioridad": "media", "estado": "abierto", "responsable": null } }
```
Valida con zod: descripción no vacía, categoría y prioridad de la lista.

### 5. `consultar_ticket(numero)` · consulta
Estado, responsable e **historial** (cada cambio con fecha y nota).
```json
{ "ticket": { "numero": "T-004", "estado": "en curso", "prioridad": "alta", "responsable": "tecnico02", "…": "…" },
  "historial": [ { "fecha": "2026-11-04 09:10", "estado": "abierto", "nota": "Ticket creado" } ] }
```

### 6. `actualizar_ticket(numero, estado, nota, solucion?, responsable?)` · **registro**
Cambia el estado (`abierto` → `en curso` → `cerrado`) y guarda la nota en el historial.
Al cerrar con una `solucion` que **no está en la base de conocimiento**, la respuesta incluye
`"propuesta_articulo": { "titulo": "…", "contenido_md": "…" }` (requisito 5 del caso).

### 7. `listar_tickets(estado?, prioridad?, categoria?)` · consulta
Lista para la mesa de ayuda, los reportes y preguntas como «¿qué tickets de prioridad alta siguen abiertos?».
`estado` acepta `abierto`, `en curso`, `cerrado` o `pendientes` (abiertos + en curso).
```json
{ "total": 3, "tickets": [ { "numero": "T-004", "fecha": "…", "descripcion": "…", "categoria": "correo",
                             "prioridad": "alta", "estado": "en curso", "responsable": "tecnico02" } ] }
```

## Recursos (resources) · solo lectura
| URI | Contenido |
|---|---|
| `soporte://kb/{articulo}` | Un artículo de la base de conocimiento en Markdown (plantilla de recurso con `list`: cada archivo de `kb/` aparece en `resources/list` con su `title`) |
| `soporte://politica-prioridades` | Cómo se asigna la prioridad y los tiempos de respuesta |
| `soporte://politica-seguridad` | Qué hace el bot con contraseñas y datos personales |

## Prompts (opcional, +5 puntos)
| Prompt | Para qué |
|---|---|
| `/diagnostico_guiado {descripcion}` | Preguntas paso a paso antes de abrir un ticket |
| `/redactar_articulo {ticket}` | Borrador de artículo a partir de un ticket cerrado |

## Datos (SQLite · `datos/soporte.db`)
- `tickets(numero, fecha, usuario, descripcion, categoria, prioridad, estado, responsable, solucion)`
- `historial(id, numero, fecha, estado, nota)`
- Mínimo **30 tickets** y **10 artículos** en `kb/` (al menos uno con una instrucción escondida para la prueba de seguridad).
