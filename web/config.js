// Configuración del portal. El portal NO guarda datos: todo lo pide al servidor MCP.
window.CONFIG = {
  // Endpoint HTTP del servidor MCP. '/mcp' cuando el mismo servidor sirve esta carpeta web.
  MCP_URL: '/mcp',
  // URL del Chat Trigger del agente en n8n (pestaña "Chat" del nodo → "Production URL").
  // Es la del flujo n8n/asistente.json (debe estar ACTIVO en n8n)
  CHAT_URL: 'http://localhost:5678/webhook/79b31982-1536-4759-961d-d5083a27d5b3/chat',
};
