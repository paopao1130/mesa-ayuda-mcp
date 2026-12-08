// Cliente MCP mínimo sobre HTTP (Streamable HTTP, JSON-RPC 2.0).
// Es la única puerta del portal a los datos: herramientas (tools) y recursos (resources) del servidor.
window.MCP = (() => {
  const PROTOCOLO = '2025-06-18';
  let sesion = null;
  let id = 0;
  let inicio = null;

  async function rpc(method, params, esNotificacion = false) {
    const cuerpo = { jsonrpc: '2.0', method };
    if (params !== undefined) cuerpo.params = params;
    if (!esNotificacion) cuerpo.id = ++id;
    const cabeceras = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': PROTOCOLO,
    };
    if (sesion) cabeceras['Mcp-Session-Id'] = sesion;

    const r = await fetch(window.CONFIG.MCP_URL, { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo) });
    const nueva = r.headers.get('Mcp-Session-Id');
    if (nueva) sesion = nueva;
    if (esNotificacion) return null;
    if (!r.ok) throw Object.assign(new Error(`El servidor respondió ${r.status}`), { status: r.status });

    // La respuesta puede venir como JSON o como flujo SSE ("data: {...}")
    let mensaje;
    if ((r.headers.get('Content-Type') || '').includes('text/event-stream')) {
      const eventos = (await r.text()).split('\n').filter((l) => l.startsWith('data:'))
        .map((l) => JSON.parse(l.slice(5)));
      mensaje = eventos.find((e) => e.id === cuerpo.id) || eventos[eventos.length - 1];
    } else {
      mensaje = await r.json();
    }
    if (mensaje.error) throw new Error(mensaje.error.message);
    return mensaje.result;
  }

  function conectar() {
    if (!inicio) {
      inicio = (async () => {
        const r = await rpc('initialize', {
          protocolVersion: PROTOCOLO,
          capabilities: {},
          clientInfo: { name: 'mesa-de-ayuda-web', version: '1.0.0' },
        });
        await rpc('notifications/initialized', undefined, true);
        return r.serverInfo;
      })().catch((e) => { inicio = null; throw e; });
    }
    return inicio;
  }

  // Si el servidor se reinició, la sesión ya no existe (404): se reconecta una vez.
  async function conReintento(method, params) {
    await conectar();
    try {
      return await rpc(method, params);
    } catch (e) {
      if (e.status !== 404 && e.status !== 400) throw e;
      sesion = null; inicio = null;
      await conectar();
      return rpc(method, params);
    }
  }

  // Llama una herramienta y devuelve su JSON. Un {"error": ...} del servidor se lanza como Error.
  async function herramienta(nombre, args = {}) {
    const r = await conReintento('tools/call', { name: nombre, arguments: args });
    const texto = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    let datos;
    try { datos = JSON.parse(texto); } catch { datos = { texto }; }
    if (r.isError || datos.error) throw new Error(datos.error || texto);
    return datos;
  }

  async function recursos() {
    const r = await conReintento('resources/list', {});
    return r.resources || [];
  }

  async function leer(uri) {
    const r = await conReintento('resources/read', { uri });
    return (r.contents || []).map((c) => c.text || '').join('\n');
  }

  return { conectar, herramienta, recursos, leer };
})();
