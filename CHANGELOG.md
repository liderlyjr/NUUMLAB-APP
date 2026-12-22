# Registro de cambios

Cambios relevantes de Nuum Lab. Las versiones 0.0.x son versiones beta de la aplicación independiente Nuum Lab; no deben confundirse con las versiones históricas del proyecto de control de filamento del que procede parte del código.

## [0.0.11] - 2026-12-22

### Añadido
- Pestaña Ventas: cobrado, coste real (con el filamento de las impresiones enlazadas), ganancia, plazos y lo que falta por cobrar. Se guarda en la cuenta y se combina entre PCs.
- «Apuntar venta» en la calculadora y lista de pedidos hechos sin apuntar.
- Hoja Ventas en la exportación a Excel y PDF.
- Selector «¿Qué bobina es?» en Inventario y Panel; la elección se recuerda.
- Pruebas `check:ams` y `check:ventas`, y `npm test` con todas.

### Corregido
- AMS: los mensajes parciales de la A1/P1 se suman al estado conocido en vez de sustituirlo.
- AMS: el color 00000000 es «sin definir», no negro.
- AMS: la bobina puesta a mano en una ranura ya no se quita si el color no coincide.
- Bambu Cloud: se compara el color de la bobina usada, no el del proyecto, y PLA+/Silk/Matte cuentan como PLA.
- Inicio: el resumen de Pedidos no llegaba a leerse nunca.
- Calculadora: los cambios del otro PC ya no se pisan al guardar.
- Sincronización: lo editado mientras se descarga la cuenta ya no se pierde.
- Atajos Alt+número en la cuenta de administrador y kilos de la cabecera (sumaba bobinas archivadas).
- Textos que seguían en turco.

## [0.0.10] - 2026-12-18

### Corregido
- El AMS ya no pone una bobina usada a 1000 g: si la impresora no sabe cuánto queda (100 %), manda lo que dice tu inventario.
- Las bobinas Bambu se reconocen aunque las metas giradas (el AMS lee el chip de la otra cara), en vez de salir como bobina nueva.
- Si tienes una bobina abierta y otra precintada del mismo color, el AMS se queda con la abierta.

## [0.0.9] - 2026-12-15

### Cambiado
- El QR de las etiquetas es un enlace a la ficha de la bobina en la web, con los datos fijos tras el # (sin iniciar sesión); los gramos en vivo, opcionales con la cuenta.

## [0.0.8] - 2026-12-15

### Cambiado
- El QR de las etiquetas contiene la ficha legible de la bobina y su código `NUUM:spool:<id>`.
- Escanear etiquetas con la cámara (jsQR), con lector USB o pegando el texto abre la bobina en Inventario.

## [0.0.7] - 2026-12-15

### Cambiado
- La cuenta es el almacén principal del inventario y la calculadora: sincronización a tres bandas cada 30 s y a los pocos segundos de cada cambio, con copia previa y unión sin pérdidas la primera vez.
- La carpeta de Drive pasa a ser una copia extra opcional.
- Servidor de cuentas nuevo en la web de Nuum Lab (hay que volver a iniciar sesión una vez).

## [0.0.6] - 2026-12-15

### Cambiado
- Nombre visible «Nuum Lab · Gestión de Impresión» (la carpeta de datos no cambia).
- Calculadora: zona para arrastrar el 3MF, filamento por color con el precio de las bobinas del inventario, tiempo aproximado en proyectos sin laminar y botón «Limpiar calculadora».
- Pedidos y su resumen solo para el administrador.
- Pantalla de arranque con la U de Nuum que se dibuja y se rellena.

## [0.0.5] - 2026-12-15

### Seguridad y cuentas
- Se establece un único administrador, verificado por el servidor mediante el rol y el correo de la cuenta propietaria.
- Las invitaciones se crean con rol de usuario; la aplicación no permite que un usuario se eleve a administrador desde la interfaz.
- Se incorpora el control de altas y papelera mediante la entidad de acceso gestionada por el administrador.
- La aplicación comprueba periódicamente el estado de autorización de la cuenta.

## [0.0.4] - 2026-12-15

### Corregido
- Se mejora la consulta automática del precio de electricidad PVPC usando las peticiones de red de Electron.
- Se añade reintento con datos horarios y una fuente de respaldo de REE cuando la consulta principal no está disponible.

## [0.0.3] - 2026-12-15

### Añadido
- Sugerencia de descuentos por cantidad en la calculadora, con un margen mínimo de beneficio configurable.
- Actualización automática desde GitHub Releases con descarga y reinicio bajo confirmación del usuario.

## [0.0.2] - 2026-12-15

### Añadido
- Pantalla de Inicio con resumen de pedidos, calculadora, stock, alertas de poco filamento, gasto e impresora.
- Navegación principal para Inicio, Calculadora, Pedidos, Panel, Inventario, Catálogo, MakerWorld, Historial, Estadísticas, Ajustes y Usuarios.
- Sistema de cuentas Nuum Lab alojado en Base44.
- Datos de inventario, calculadora y pedidos asociados a cada usuario.
- Sección de administración de usuarios.
- Sesión de cuenta persistida localmente; se usa Electron safeStorage cuando está disponible.

## [0.0.1] - 2026-12-15

### Añadido
- Nace Nuum Lab como aplicación independiente que agrupa pedidos, calculadora de precios y control de filamento.
- Nuevo identificador de aplicación `com.nuumlab.app` y migración inicial de datos desde la anterior aplicación de control de filamento.
- Sección de Pedidos integrada en la aplicación.
- Calculadora de precios integrada, con perfiles, productos, lectura de datos de archivos 3MF y consulta de precio eléctrico.
- Se mantienen las funciones de inventario, catálogo, impresora, AMS, Bambu Cloud, historial y estadísticas del módulo de filamento.
- Instalador y versión portable para Windows generados mediante GitHub Actions.

---

## Historial del módulo de control de filamento

Las entradas siguientes documentan la evolución del módulo de filamento antes de integrarse en la aplicación Nuum Lab. No representan versiones publicadas de Nuum Lab.

### Evolución anterior a Nuum Lab

- Inventario de bobinas con gramos restantes, porcentajes y estado de bolsa abierta o precintada.
- Conexión LAN/MQTT y Bambu Cloud; lectura de AMS y estado de impresión.
- Catálogo multifuente basado en Open Filament Database y SpoolmanDB, con normalización de marcas, materiales, colores HEX y temperaturas.
- Importación del historial de Bambu Cloud, comprobación de archivos 3MF/G-code, avisos de material insuficiente y descuento automático del consumo.
- Sincronización del inventario mediante carpeta compartida, copias de seguridad y resolución de conflictos entre equipos.
- Estadísticas de consumo y costes, exportación a Excel/PDF, etiquetas QR y búsqueda de modelos MakerWorld por colores disponibles.

Las versiones históricas de ese módulo se conservan en el historial Git. Para conocer la evolución exacta de cada cambio, consulta los commits y etiquetas del repositorio.

## Formato

Este documento sigue una estructura inspirada en [Keep a Changelog](https://keepachangelog.com/).
