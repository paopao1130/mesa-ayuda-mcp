# Excel, Word u otro programa de Office se cierra o se congela
**Categoría:** software · **Palabras clave:** excel, word, office, macros, se cierra, se congela, complementos, csv

## Síntomas
- Excel se cierra al abrir un archivo con macros.
- Word se congela al guardar.
- Un archivo CSV se abre con caracteres extraños en lugar de tildes.

## Solución
1. Abra el programa en **modo seguro**: tecla Windows + R, escriba `excel /safe` (o `winword /safe`).
2. Si en modo seguro funciona, desactive los complementos: **Archivo → Opciones → Complementos → Ir**.
3. Repare Office: **Configuración → Aplicaciones → Microsoft 365 → Modificar → Reparación rápida**.
4. Para CSV con tildes: use **Datos → Desde texto/CSV** y elija el origen **UTF-8**.

## Cuándo escalar
Si después de la reparación rápida el error continúa, abra un ticket de prioridad **media**.

**Tickets relacionados:** T-002, T-018, T-027
