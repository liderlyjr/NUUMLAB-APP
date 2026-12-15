# Hoja de ruta de Nuum Lab

Nuum Lab reúne en una aplicación de escritorio la gestión de pedidos, la calculadora de precios y el control de filamento para impresión 3D.

Este documento separa lo que ya está implementado de lo que falta por desarrollar. Una casilla marcada indica que existe implementación en el proyecto; no significa que la función esté validada en todos los equipos o escenarios.

## Estado actual — versión 0.0.5 beta

### Aplicación y cuentas
- [x] Aplicación de escritorio para Windows (Electron).
- [x] Identidad visual y nombre Nuum Lab.
- [x] Inicio de sesión mediante el servicio de cuentas de Nuum Lab.
- [x] Roles de administrador y usuario.
- [x] Control de altas y desactivación de cuentas por parte del administrador.
- [x] Datos de inventario, calculadora y pedidos asociados a cada usuario.
- [x] Sincronización de datos de cuenta entre sesiones/equipos cuando hay conexión.
- [x] Instalador Windows y ejecutable portable mediante GitHub Actions.
- [x] Comprobación y descarga de actualizaciones desde GitHub Releases (con confirmación del usuario).

### Pedidos y calculadora
- [x] Sección de pedidos integrada en la aplicación.
- [x] Resumen de pedidos en Inicio.
- [x] Calculadora por pieza, tanda, pack y partes.
- [x] Costes de material, electricidad, máquina, trabajo, preparación, extras y envío.
- [x] Impuestos y comisiones configurables.
- [x] Perfiles y productos guardados.
- [x] Lectura de archivos 3MF para extraer información de impresión disponible.
- [x] Consulta de precio eléctrico desde datos de REE.
- [x] Sugerencia de descuentos por cantidad con margen mínimo configurable.

### Filamentos e impresora
- [x] Inventario de bobinas, peso restante y estado abierta/precintada.
- [x] Catálogo combinado de Open Filament Database y SpoolmanDB.
- [x] Conservación de la última copia de catálogo cuando falla una fuente.
- [x] Colores personalizados.
- [x] Lectura de perfiles locales de Bambu Studio.
- [x] Conexión de impresora por LAN/MQTT y Bambu Cloud.
- [x] Lectura de estado del AMS cuando la conexión lo permite.
- [x] Importación del historial de Bambu Cloud con revisión.
- [x] Comprobación de 3MF/G-code antes de imprimir.
- [x] Avisos de filamento insuficiente.
- [x] Descuento automático del material consumido cuando hay datos suficientes.
- [x] Historial y estadísticas de consumo y coste.
- [x] Copias de seguridad del inventario y gestión de conflictos entre equipos.
- [x] Exportación a Excel y PDF.
- [x] Etiquetas de bobinas con QR.
- [x] Buscador MakerWorld y comparación de colores con el inventario.

## Prioridades siguientes

### P0 — Estabilidad y calidad
- [ ] Ejecutar y documentar las pruebas automáticas de todos los módulos en cada publicación.
- [ ] Añadir pruebas de extremo a extremo para inicio de sesión, permisos, sincronización y recuperación de sesión.
- [ ] Revisar el almacenamiento seguro de tokens en equipos donde Electron safeStorage no esté disponible.
- [ ] Probar la sincronización simultánea desde dos o más ordenadores y documentar sus límites.
- [ ] Validar con impresoras reales la lectura AMS, el inicio/fin de trabajos y el descuento de filamento.
- [ ] Verificar que la actualización automática funciona desde una versión instalada anterior.
- [ ] Revisar que el flujo CI se ejecuta en la rama predeterminada del repositorio.

### P1 — Gestión del negocio
- [ ] Seguimiento de costes y beneficio por pedido.
- [ ] Relacionar pedidos, productos calculados y trabajos de impresión.
- [ ] Estados y fechas de entrega con recordatorios.
- [ ] Informes de ventas, costes y rentabilidad.
- [ ] Exportación e importación de copias de seguridad de la calculadora y pedidos.

### P2 — Control de impresión y filamento
- [ ] Asociación manual y persistente entre bobinas físicas y ranuras AMS.
- [ ] Soporte visual para varias unidades AMS / AMS Lite, según compatibilidad.
- [ ] Registro de precio de compra por bobina y trazabilidad del coste por impresión.
- [ ] Avisos configurables de stock bajo.
- [ ] Seguimiento de humedad y recordatorios de secado.
- [ ] Integración opcional con báscula para calcular el peso restante.

### P3 — Plataforma
- [ ] Mejorar la experiencia de sincronización y resolución de conflictos.
- [ ] Revisar compatibilidad de catálogo con más marcas y fabricantes.
- [ ] Evaluar una versión web complementaria con datos compartidos en servidor.
- [ ] Evaluar soporte para macOS y Linux.

## Limitaciones conocidas

- La aplicación de escritorio y su almacenamiento local están diseñados actualmente para Windows.
- La conexión y los datos disponibles dependen del modelo de impresora Bambu y del modo LAN o Cloud.
- La integración de MakerWorld utiliza interfaces no documentadas oficialmente y puede romperse si MakerWorld cambia su web o sus servicios.
- La sincronización entre equipos depende de la conexión, del servicio de cuentas o de la carpeta compartida configurada. No debe interpretarse como una base de datos multiusuario en tiempo real.
- Los datos de pedidos se leen desde la página integrada de gestión; esa página sigue siendo el lugar donde se administran los pedidos.
- La aplicación está en beta. Las casillas completadas reflejan código presente, no certificación de funcionamiento universal.

## Cómo proponer mejoras

Abre una incidencia en el repositorio de Nuum Lab con:
- versión de la aplicación;
- Windows y versión de la impresora, si aplica;
- pasos para reproducir el problema;
- resultado esperado y resultado obtenido;
- capturas o registros sin contraseñas, tokens ni datos privados.

Repositorio: https://github.com/liderlyjr/NUUMLAB-APP
