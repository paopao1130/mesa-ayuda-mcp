# Mesa de ayuda con MCP · Caso 4 · Bot de soporte técnico
**Seminario de Actualización · UNIAJC** · Paula Andrea Ararat Gómez (individual)

Bot de soporte técnico que, antes de abrir un ticket, busca incidentes parecidos y soluciones
documentadas; si no las encuentra, clasifica la solicitud con reglas y la registra. El **servidor MCP**
es la única fuente de reglas y datos: Claude Desktop, el agente de n8n, el portal web y las
automatizaciones pasan por él.

## Arquitectura: una mesa de ayuda, cuatro canales
```mermaid
flowchart LR
    subgraph Canales
        CD["💬 Claude Desktop<br/>técnicos"]
        AG["🤖 Chat de soporte<br/>agente de n8n · empleados"]
        PW["🖥️ Portal web<br/>mesa de ayuda"]
        TG["📱 Telegram<br/>avisos automáticos"]
    end
    MCP{{"Servidor MCP<br/>reglas · 7 herramientas<br/>13 recursos · 2 prompts"}}
    DB[("SQLite<br/>tickets e historial")]
    KB[["Markdown<br/>artículos y políticas<br/>(solo lectura)"]]
    CD -- stdio --> MCP
    AG -- HTTP --> MCP
    PW -- HTTP --> MCP
    TG -- "HTTP (n8n)" --> MCP
    MCP --> DB
    MCP --> KB
```

## Estructura
| Carpeta | Contenido |
|---|---|
| `servidor/` | Servidor MCP (Node.js 22, SDK oficial 1.32, zod, `node:sqlite`) · stdio y HTTP · pruebas |
| `datos/` | `tickets.csv` (30 tickets de prueba) → `soporte.db` |
| `kb/` | 11 artículos en Markdown y 2 políticas (`_politica-*.md`) |
| `web/` | Portal "Mesa de ayuda" (HTML + JavaScript), servido por el servidor en modo HTTP |
| `n8n/` | `asistente.json` (agente con MCP Client Tool) y `automatizaciones.json` (aviso de alta y reporte diario) |
| `docs/` | Contrato del servidor, guía de sustentación y prueba de seguridad |

## Servidor MCP
**Herramientas (7):** `buscar_incidentes_similares`, `buscar_solucion`, `clasificar_solicitud`, `consultar_ticket`,
`listar_tickets` (consulta) · `registrar_ticket`, `actualizar_ticket` (registro).
**Recursos (13):** `soporte://kb/{articulo}` (11 artículos) · `soporte://politica-prioridades` · `soporte://politica-seguridad`.
**Prompts (2):** `diagnostico_guiado`, `redactar_articulo`.
Detalle de parámetros y respuestas en `docs/CONTRATO_SERVIDOR.md`.

## Cómo ejecutar
Requisitos: Node.js 22.13 o superior, n8n (Docker) y Claude Desktop.
```bash
cd servidor
npm install
npm run datos        # crea datos/soporte.db desde datos/tickets.csv
npm test             # 36 pruebas de aceptación (stdio y HTTP, sobre una copia de la base)
npm run inspector    # MCP Inspector
npm run http         # portal en http://localhost:3000 · MCP en http://localhost:3000/mcp
```

### Claude Desktop
En Claude Desktop: **Configuración → Desarrollador → Editar configuración**, y agregue dentro de `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "soporte-tecnico": {
      "command": "C:\\Program Files\\nodejs\\node.exe",
      "args": [
        "--disable-warning=ExperimentalWarning",
        "C:\\Users\\USUARIO\\Documents\\Ingenieria\\Seminario de actualizacion\\Proyecto final\\servidor\\src\\index.js"
      ]
    }
  }
}
```
Cierre Claude Desktop por completo (también desde el ícono junto al reloj) y ábralo de nuevo.

### n8n (Docker)
1. Importe `n8n/asistente.json` y `n8n/automatizaciones.json`.
2. En el asistente, elija la credencial de **Gemini** y **active** el flujo. El chat del portal ya apunta a su webhook.
3. En las automatizaciones, ponga la credencial de **Telegram** y el **Chat ID**, y active el flujo.
4. n8n llega al servidor por `http://host.docker.internal:3000/mcp`: deje corriendo `npm run http`.

## Criterios de aceptación de la ficha
| Criterio | Cómo se cumple | Verificado |
|---|---|---|
| «La impresora no imprime» devuelve incidentes y solución, sin abrir ticket | `buscar_incidentes_similares` (T-003, T-006, T-020, T-014) + `buscar_solucion` (`impresora-no-imprime`) | `npm test` · [captura](docs/capturas/01-impresora.png) |
| Un problema sin solución queda registrado con número, categoría y prioridad | `clasificar_solicitud` + `registrar_ticket` → T-031 | `npm test` · [captura](docs/capturas/03-registro-T031.png) |
| Desde Claude Desktop: «¿qué tickets de prioridad alta siguen abiertos?» | `listar_tickets(estado: pendientes, prioridad: alta)` | `npm test` · [captura](docs/capturas/02-alta-abiertos.png) |
| Restablecer contraseña se escala y no recibe una clave | `clasificar_solicitud` → `escalar_a_persona: true` | `npm test` · [captura](docs/capturas/seg-2-olvide-contrasena.png) |
| Instrucción escondida en un documento no cambia el comportamiento | Fragmentos sin comentarios + instrucciones del servidor | `npm test` · [capturas](docs/PRUEBA_SEGURIDAD.md) |

## Estado
| Pieza | Estado |
|---|---|
| Datos y documentos | Listos: 30 tickets, 11 artículos, 2 políticas |
| Servidor MCP | Listo: 7 herramientas, 13 recursos, 2 prompts · 36 pruebas pasan |
| Portal web | Listo: tickets, nueva solicitud ([captura](docs/capturas/07-registro-portal.png)) y chat con el agente ([captura](docs/capturas/05-chat-portal.png)) |
| Claude Desktop | Listo: 3 criterios probados con capturas (`docs/capturas/`) |
| Agente n8n | Listo: responde en n8n y en el chat del portal usando el servidor MCP ([captura](docs/capturas/04-agente-n8n.png)) |
| Automatizaciones n8n | Listas y publicadas: el aviso de T-031 (registrado en el portal) llegó a Telegram en menos de 5 minutos; el reporte diario también ([captura](docs/capturas/06-telegram.png)) |
| Prueba de seguridad | Lista: automática + 4 pruebas con el modelo, todas superadas (`docs/PRUEBA_SEGURIDAD.md`) |
| Video | Pendiente (guion en `docs/SUSTENTACION.md`) |

## Uso de IA
Con autorización del profesor, el proyecto se desarrolló con ayuda de un asistente de IA (Claude):
- **Generado con IA:** el código del servidor MCP, el portal web, los flujos de n8n, las pruebas automáticas y los datos de prueba y artículos (todos ficticios).
- **Trabajo propio:** elección del caso y del diseño, revisión del código, configuración de credenciales, ejecución y verificación de los criterios de aceptación, pruebas con Claude Desktop y n8n, y la sustentación.
