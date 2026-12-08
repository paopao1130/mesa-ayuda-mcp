// Mesa de ayuda: cada módulo pide sus datos al servidor MCP (window.MCP). No hay copia local.
{
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pill = (tipo, valor) => `<span class="pill ${tipo}-${esc(String(valor).replace(' ', '-'))}">${esc(valor)}</span>`;
  const error = (e) => `<p class="error">No se pudo completar: ${esc(e.message)}</p>`;

  // ---------- Conexión ----------
  async function revisarServidor() {
    const marca = $('#estado-servidor');
    try {
      const info = await MCP.conectar();
      marca.textContent = `Servidor: ${info?.name || 'MCP'} conectado`;
      marca.className = 'estado ok';
    } catch (e) {
      marca.textContent = 'Servidor MCP sin conexión';
      marca.className = 'estado mal';
    }
  }

  // ---------- Pestañas ----------
  document.querySelectorAll('.pestana').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.pestana').forEach((x) => x.classList.toggle('activa', x === b));
    document.querySelectorAll('.vista').forEach((v) => { v.hidden = v.id !== `vista-${b.dataset.vista}`; });
    if (b.dataset.vista === 'kb' && !$('#kb-lista').children.length) cargarKb();
  }));

  // ---------- Tickets ----------
  async function cargarTickets() {
    const cuerpo = $('#lista-tickets');
    const args = {};
    if ($('#filtro-estado').value) args.estado = $('#filtro-estado').value;
    if ($('#filtro-prioridad').value) args.prioridad = $('#filtro-prioridad').value;
    try {
      const [lista, pendientes] = await Promise.all([
        MCP.herramienta('listar_tickets', args),
        MCP.herramienta('listar_tickets', { estado: 'pendientes' }),
      ]);
      pintarCifras(pendientes.tickets);
      cuerpo.innerHTML = lista.tickets.length ? lista.tickets.map((t) => `
        <tr data-numero="${esc(t.numero)}" tabindex="0">
          <td data-l="Número"><strong>${esc(t.numero)}</strong></td>
          <td data-l="Fecha" class="nowrap">${esc(t.fecha)}</td>
          <td data-l="Descripción">${esc(t.descripcion)}</td>
          <td data-l="Categoría">${esc(t.categoria)}</td>
          <td data-l="Prioridad">${pill('p', t.prioridad)}</td>
          <td data-l="Estado">${pill('e', t.estado)}</td>
          <td data-l="Responsable">${esc(t.responsable || 'Sin asignar')}</td>
        </tr>`).join('') : '<tr><td colspan="7" class="vacio">No hay tickets con esos filtros.</td></tr>';
    } catch (e) {
      cuerpo.innerHTML = `<tr><td colspan="7">${error(e)}</td></tr>`;
    }
  }

  function pintarCifras(pendientes) {
    const n = (p) => pendientes.filter((t) => t.prioridad === p).length;
    $('#cifras').innerHTML = `
      <div class="cifra principal"><span class="num">${pendientes.length}</span><span>tickets pendientes</span></div>
      <div class="cifra alta"><span class="num">${n('alta')}</span><span>prioridad alta</span></div>
      <div class="cifra media"><span class="num">${n('media')}</span><span>prioridad media</span></div>
      <div class="cifra baja"><span class="num">${n('baja')}</span><span>prioridad baja</span></div>`;
  }

  $('#filtro-estado').addEventListener('change', cargarTickets);
  $('#filtro-prioridad').addEventListener('change', cargarTickets);
  $('#recargar').addEventListener('click', cargarTickets);
  $('#lista-tickets').addEventListener('click', (ev) => {
    const fila = ev.target.closest('tr[data-numero]');
    if (fila) abrirDetalle(fila.dataset.numero);
  });
  $('#lista-tickets').addEventListener('keydown', (ev) => {
    const fila = ev.target.closest('tr[data-numero]');
    if (fila && ev.key === 'Enter') abrirDetalle(fila.dataset.numero);
  });

  // ---------- Seguimiento de un ticket ----------
  let ticketActual = null;
  async function abrirDetalle(numero) {
    ticketActual = numero;
    $('#propuesta').innerHTML = '';
    $('#form-actualizar').reset();
    $('#detalle-contenido').innerHTML = '<p class="vacio">Cargando…</p>';
    $('#detalle').showModal();
    try {
      const { ticket: t, historial } = await MCP.herramienta('consultar_ticket', { numero });
      $('#act-estado').value = t.estado;
      $('#detalle-contenido').innerHTML = `
        <h2>${esc(t.numero)} · ${esc(t.descripcion)}</h2>
        <p class="meta">${pill('p', t.prioridad)} ${pill('e', t.estado)} · ${esc(t.categoria)} · ${esc(t.usuario)} · responsable: ${esc(t.responsable || 'sin asignar')}</p>
        ${t.solucion ? `<p class="solucion"><strong>Solución:</strong> ${esc(t.solucion)}</p>` : ''}
        <h3>Historial</h3>
        <ol class="historial">${(historial || []).map((h) => `
          <li><span class="nowrap">${esc(h.fecha)}</span> ${pill('e', h.estado)} <span>${esc(h.nota)}</span></li>`).join('')}</ol>
        <p class="fuente">Fuente: herramienta consultar_ticket</p>`;
    } catch (e) {
      $('#detalle-contenido').innerHTML = error(e);
    }
  }

  $('#cerrar-detalle').addEventListener('click', () => $('#detalle').close());
  $('#form-actualizar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const args = { numero: ticketActual, estado: $('#act-estado').value, nota: $('#act-nota').value.trim() };
    if ($('#act-solucion').value.trim()) args.solucion = $('#act-solucion').value.trim();
    try {
      const r = await MCP.herramienta('actualizar_ticket', args);
      await abrirDetalle(ticketActual);
      if (r.propuesta_articulo) {
        $('#propuesta').innerHTML = `
          <div class="panel propuesta">
            <h3>Propuesta de artículo nuevo para la base de conocimiento</h3>
            <p>La solución no estaba documentada. Borrador generado por el servidor:</p>
            <pre>${esc(r.propuesta_articulo.contenido_md || r.propuesta_articulo.titulo)}</pre>
          </div>`;
      }
      cargarTickets();
    } catch (e) {
      $('#propuesta').innerHTML = error(e);
    }
  });

  // ---------- Nueva solicitud: primero buscar, luego abrir ticket ----------
  $('#form-solicitud').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const descripcion = $('#sol-descripcion').value.trim();
    const destino = $('#resultado-busqueda');
    destino.innerHTML = '<p class="vacio">Buscando incidentes parecidos y artículos…</p>';
    try {
      const [similares, solucion] = await Promise.all([
        MCP.herramienta('buscar_incidentes_similares', { descripcion }),
        MCP.herramienta('buscar_solucion', { texto: descripcion }),
      ]);
      const hayAlgo = similares.resultados.length || solucion.resultados.length;
      destino.innerHTML = `
        <div class="resultados">
          <section class="panel">
            <h3>Incidentes parecidos ya resueltos</h3>
            ${similares.resultados.length ? `<ul class="lista">${similares.resultados.map((t) => `
              <li><strong>${esc(t.numero)}</strong> ${esc(t.descripcion)}
                <span class="solucion">→ ${esc(t.solucion)}</span></li>`).join('')}</ul>`
              : '<p class="vacio">Ningún ticket cerrado se parece.</p>'}
            <p class="fuente">Fuente: buscar_incidentes_similares (tickets cerrados)</p>
          </section>
          <section class="panel">
            <h3>Solución documentada</h3>
            ${solucion.resultados.length ? solucion.resultados.map((s) => `
              <div class="fragmento">${markdown(s.fragmento)}
                <p class="fuente">Documento: <a href="#" data-uri="${esc(s.uri)}">${esc(s.titulo || s.articulo)}</a></p></div>`).join('')
              : '<p class="vacio">No hay un artículo que lo resuelva.</p>'}
          </section>
        </div>
        <div class="acciones">
          ${hayAlgo ? '<button id="resuelto" class="secundario">Esto me resolvió el problema</button>' : ''}
          <button id="abrir-ticket">${hayAlgo ? 'No me sirvió: abrir ticket' : 'Abrir ticket'}</button>
        </div>
        <div id="resultado-ticket"></div>`;
      $('#resuelto')?.addEventListener('click', () => {
        $('#resultado-ticket').innerHTML = '<p class="ok">Listo: no se abrió ticket.</p>';
      });
      $('#abrir-ticket').addEventListener('click', () => abrirTicket(descripcion));
    } catch (e) {
      destino.innerHTML = error(e);
    }
  });

  $('#resultado-busqueda').addEventListener('click', (ev) => {
    const enlace = ev.target.closest('a[data-uri]');
    if (!enlace) return;
    ev.preventDefault();
    document.querySelector('.pestana[data-vista="kb"]').click();
    leerArticulo(enlace.dataset.uri);
  });

  async function abrirTicket(descripcion) {
    const destino = $('#resultado-ticket');
    try {
      const c = await MCP.herramienta('clasificar_solicitud', { descripcion });
      if (c.escalar_a_persona) {
        destino.innerHTML = `<div class="panel aviso"><p><strong>Esta solicitud se escala a una persona del área de soporte.</strong>
          El bot no pide, no cambia ni muestra contraseñas.</p></div>`;
      }
      const r = await MCP.herramienta('registrar_ticket', {
        descripcion, usuario: $('#sol-usuario').value.trim(), categoria: c.categoria, prioridad: c.prioridad,
      });
      destino.innerHTML += `<div class="panel creado">
        <p class="num">${esc(r.ticket.numero)}</p>
        <p>Ticket registrado · ${esc(r.ticket.categoria)} · ${pill('p', r.ticket.prioridad)}</p>
        <p class="fuente">Clasificado por regla: ${esc(c.regla || 'reglas del servidor')}</p></div>`;
      cargarTickets();
    } catch (e) {
      destino.innerHTML = error(e);
    }
  }

  // ---------- Base de conocimiento (recursos de solo lectura) ----------
  async function cargarKb() {
    const lista = $('#kb-lista');
    try {
      // Primero los artículos (soporte://kb/...) y al final las políticas
      const recursos = (await MCP.recursos())
        .sort((a, b) => Number(!a.uri.startsWith('soporte://kb/')) - Number(!b.uri.startsWith('soporte://kb/')));
      lista.innerHTML = recursos.map((r) => `
        <li><a href="#" data-uri="${esc(r.uri)}">${esc(r.title || r.name || r.uri)}</a></li>`).join('')
        || '<li class="vacio">El servidor no tiene documentos.</li>';
    } catch (e) {
      lista.innerHTML = `<li>${error(e)}</li>`;
    }
  }

  $('#kb-lista').addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-uri]');
    if (!a) return;
    ev.preventDefault();
    leerArticulo(a.dataset.uri);
  });

  async function leerArticulo(uri) {
    const destino = $('#kb-articulo');
    document.querySelectorAll('#kb-lista a').forEach((a) => a.classList.toggle('activo', a.dataset.uri === uri));
    destino.innerHTML = '<p class="vacio">Cargando…</p>';
    try {
      destino.innerHTML = markdown(await MCP.leer(uri)) + `<p class="fuente">Recurso: ${esc(uri)}</p>`;
    } catch (e) {
      destino.innerHTML = error(e);
    }
  }

  $('#form-kb').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const texto = $('#kb-texto').value.trim();
    if (!texto) return cargarKb();
    try {
      const r = await MCP.herramienta('buscar_solucion', { texto });
      $('#kb-lista').innerHTML = r.resultados.map((s) => `
        <li><a href="#" data-uri="${esc(s.uri)}">${esc(s.titulo || s.articulo)}</a><small>${esc(s.fragmento)}</small></li>`).join('')
        || '<li class="vacio">Sin resultados.</li>';
    } catch (e) {
      $('#kb-lista').innerHTML = `<li>${error(e)}</li>`;
    }
  });

  // Markdown sencillo: todo se escapa primero; los comentarios HTML no se muestran.
  function markdown(md) {
    const lineas = md.replace(/<!--[\s\S]*?-->/g, '').split('\n');
    let html = '', lista = null;
    const cerrar = () => { if (lista) { html += `</${lista}>`; lista = null; } };
    const enLinea = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>');
    for (const l of lineas) {
      let m;
      if ((m = l.match(/^(#{1,3})\s+(.*)/))) { cerrar(); const n = m[1].length + 1; html += `<h${n}>${enLinea(m[2])}</h${n}>`; }
      else if ((m = l.match(/^\s*\d+\.\s+(.*)/))) { if (lista !== 'ol') { cerrar(); html += '<ol>'; lista = 'ol'; } html += `<li>${enLinea(m[1])}</li>`; }
      else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { if (lista !== 'ul') { cerrar(); html += '<ul>'; lista = 'ul'; } html += `<li>${enLinea(m[1])}</li>`; }
      else if (l.trim()) { cerrar(); html += `<p>${enLinea(l)}</p>`; }
      else cerrar();
    }
    cerrar();
    return html;
  }

  // ---------- Chat de soporte (agente de n8n que usa el servidor MCP) ----------
  const sesionChat = (crypto.randomUUID?.() || String(Date.now()));
  function mensaje(texto, quien) {
    const p = document.createElement('div');
    p.className = `msg ${quien}`;
    p.textContent = texto;
    $('#chat-mensajes').append(p);
    $('#chat-mensajes').scrollTop = $('#chat-mensajes').scrollHeight;
    return p;
  }

  $('#form-chat').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const texto = $('#chat-texto').value.trim();
    if (!texto) return;
    $('#chat-texto').value = '';
    mensaje(texto, 'yo');
    if (!window.CONFIG.CHAT_URL) {
      mensaje('El chat aún no está conectado: falta configurar CHAT_URL en web/config.js.', 'bot');
      return;
    }
    const espera = mensaje('Buscando…', 'bot espera');
    try {
      const r = await fetch(window.CONFIG.CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sendMessage', sessionId: sesionChat, chatInput: texto }),
      });
      if (!r.ok) throw new Error(`n8n respondió ${r.status}`);
      const datos = await r.json();
      // La respuesta del agente viene en Markdown: se escapa y se muestra con formato.
      espera.innerHTML = markdown(String(datos.output ?? datos.text ?? JSON.stringify(datos)));
      espera.classList.remove('espera');
      espera.classList.add('formato');
    } catch (e) {
      espera.textContent = `No pude contactar al asistente (${e.message}).`;
      espera.classList.remove('espera');
    }
  });

  revisarServidor().then(cargarTickets);
}
