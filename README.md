# Nuum Lab

**La aplicación de escritorio para gestionar un pequeño negocio de impresión 3D:** pedidos, precios, filamentos e impresiones, todo desde un mismo sitio.

<p align="center">
  <img src="docs/logo.png" alt="Nuum Lab" width="120">
</p>

> **Versión actual: 0.0.5 · Beta**
>
> Nuum Lab está en desarrollo activo. Las funciones descritas están implementadas en el código, pero no todas han sido verificadas en todos los equipos y escenarios. Haz copias de seguridad antes de usarla con datos importantes.

Nuum Lab es un proyecto independiente. No está afiliado, respaldado ni patrocinado por Bambu Lab, MakerWorld ni Anthropic.

## Qué puedes hacer con Nuum Lab

### Pedidos y organización del trabajo
- Acceder a la página de gestión de pedidos desde la propia aplicación.
- Consultar en Inicio un resumen de los pedidos detectados en esa página.
- Guardar datos de pedidos asociados a la cuenta de Nuum Lab.
- Abrir la gestión de usuarios; el apartado de administración solo aparece para la cuenta administradora.

### Calculadora de precios
- Calcular precios por pieza, tandas, packs y proyectos formados por varias partes.
- Estimar el coste de material, electricidad, tiempo de máquina, trabajo, preparación, extras, envío, impuestos y comisiones.
- Usar precios de filamento del inventario o introducir un precio manual.
- Leer archivos 3MF para obtener tiempos y consumo de material cuando los datos estén disponibles.
- Consultar una estimación del precio de la electricidad a partir de datos de Red Eléctrica (REE).
- Proponer descuentos por cantidad respetando el margen mínimo configurado.
- Guardar perfiles y productos de la calculadora.

### Control de filamento e impresora
- Inventario de bobinas con marca, material, color, peso, gramos restantes y estado (abierta o precintada).
- Catálogo multifuente que combina Open Filament Database y SpoolmanDB, con colores HEX, referencias y temperaturas cuando las fuentes las proporcionan.
- Colores personalizados para completar el catálogo.
- Lectura de perfiles locales de Bambu Studio.
- Conexión con impresoras Bambu compatibles por red local (LAN/MQTT) o Bambu Cloud.
- Consulta del AMS, sus ranuras, filamentos y cantidades cuando la impresora y la conexión ofrecen esos datos.
- Historial de impresiones e importación de trabajos desde Bambu Cloud, con revisión antes de aplicar descuentos al inventario.
- Comprobación previa de un archivo 3MF o G-code para estimar si hay filamento suficiente.
- Avisos de falta de material y descuento automático del consumo al finalizar o cancelar una impresión, según los datos disponibles.
- Estadísticas de consumo, costes y evolución del inventario.
- Etiquetas imprimibles para bobinas con código QR.
- Exportación de información a Excel y PDF.

### MakerWorld
- Buscar modelos y consultar tendencias desde la aplicación.
- Comparar los colores detectados en los perfiles de impresión con los colores disponibles en el inventario.
- Filtrar modelos que parecen imprimibles con el stock disponible.

**Nota:** MakerWorld no ofrece una API pública oficial para todas estas funciones. La integración depende de interfaces utilizadas por su web y puede cambiar o dejar de funcionar sin previo aviso.

## Capturas

| Inicio | Inventario |
|---|---|
| ![Inicio de Nuum Lab](docs/screenshots/home.png) | ![Inventario de filamentos](docs/screenshots/inventory.png) |

| Calculadora | Pedidos |
|---|---|
| ![Calculadora](docs/screenshots/calculator.png) | ![Pedidos](docs/screenshots/orders.png) |

| Catálogo | Historial |
|---|---|
| ![Catálogo](docs/screenshots/catalog.png) | ![Historial](docs/screenshots/history.png) |

Más capturas en [docs/screenshots](docs/screenshots/).

## Descargar para Windows

La aplicación se distribuye en versiones de Windows de 64 bits:

- **Instalador:** permite instalar Nuum Lab y crear accesos directos.
- **Portable:** permite ejecutar la aplicación sin realizar una instalación tradicional.

Descarga siempre los archivos desde la sección oficial de [Releases](https://github.com/liderlyjr/NUUMLAB-APP/releases).

## Primer inicio y cuentas

1. Instala o ejecuta Nuum Lab.
2. Completa el asistente inicial.
3. Inicia sesión con una cuenta autorizada de Nuum Lab.
4. Configura la impresora y, si quieres compartir el inventario entre equipos, selecciona una carpeta sincronizada compatible.

Las cuentas se gestionan mediante el servicio web de Nuum Lab. El administrador puede autorizar o desactivar el acceso de usuarios. Los datos de inventario, calculadora y pedidos se pueden sincronizar con la cuenta según la configuración y conectividad disponibles.

La sincronización de cuenta no significa que todos los datos de todos los equipos se actualicen instantáneamente. Para compartir archivos entre varios ordenadores también existe la opción de elegir una carpeta sincronizada, por ejemplo Google Drive o OneDrive.

## Conectar una impresora Bambu

Nuum Lab ofrece dos modos, según el modelo y la configuración:

- **LAN:** conexión local entre el ordenador y la impresora. Ambos deben estar en la misma red. Introduce o detecta la IP, número de serie y código de acceso.
- **Bambu Cloud:** inicia sesión en la cuenta Bambu para consultar dispositivos vinculados y usar las funciones compatibles a través de Internet.

La disponibilidad de datos del AMS, del estado de impresión y del historial depende de la impresora, del modo de conexión y de los servicios de Bambu.

## Archivos y sincronización

Nuum Lab mantiene datos locales en la carpeta de datos de la aplicación de Electron de cada usuario de Windows. Entre los archivos gestionados se encuentran el inventario, la calculadora, la sesión de cuenta y la configuración de sincronización.

Si configuras una carpeta compartida, el inventario y los datos de calculadora compatibles pueden guardarse allí para usarse desde más de un ordenador. La aplicación también incluye copias de seguridad del inventario y mecanismos para detectar conflictos de edición.

**Recomendación:** no edites manualmente los archivos de datos mientras Nuum Lab esté abierto. Conserva copias de seguridad antes de cambiar de equipo o reinstalar Windows.

## Privacidad y servicios externos

Según las funciones que utilices, Nuum Lab puede comunicarse con:
- El servicio de cuentas de Nuum Lab, alojado en Base44.
- Bambu Cloud y la impresora Bambu de tu red.
- MakerWorld para buscar modelos y consultar perfiles.
- Open Filament Database y SpoolmanDB para actualizar el catálogo.
- Red Eléctrica (REE) para consultar datos del mercado eléctrico.

La aplicación no necesita conectarse a todos estos servicios para abrir el inventario local. Las funciones que dependen de Internet, de una cuenta o de una impresora pueden no estar disponibles sin conexión.

La sesión de Nuum Lab se guarda en el equipo. Cuando Windows/Electron ofrece almacenamiento seguro, se utiliza para proteger el token; en entornos donde no está disponible, la protección puede ser inferior. No compartas la carpeta de datos de la aplicación ni los archivos de sesión.

## Desarrollo

### Requisitos
- Windows para probar el empaquetado de escritorio.
- [Node.js 20 o superior](https://nodejs.org/).
- npm.

### Instalar dependencias y ejecutar en desarrollo

```bash
npm install
npm run dev
```

### Comprobaciones y compilación

```bash
npm run typecheck
npm run check:catalog
npm run check:sync
npm run check:print
npm run check:stats
npm run build
npm run package
```

Los instaladores se generan en `dist/`.

### Publicación

GitHub Actions genera el instalador de Windows y la versión portable al publicar una etiqueta `v*` o ejecutar manualmente el flujo de publicación. La compilación correcta confirma que la aplicación se ha construido y empaquetado; no sustituye las pruebas manuales de impresora, cuentas, sincronización o servicios externos.

## Documentación del proyecto

- [Registro de cambios](CHANGELOG.md)
- [Hoja de ruta](ROADMAP.md)
- [Capturas de pantalla](docs/screenshots/README.md)
- [Licencia y atribuciones](LICENSE)

## Marca y propiedad

© 2026 Nuum Lab. Todos los derechos reservados. El código de esta aplicación es propietario y no se concede permiso de copia, modificación o redistribución sin autorización expresa, salvo los componentes y datos de terceros sujetos a sus propias licencias.

El catálogo incorpora datos de Open Filament Database (SimplyPrint, MIT) y SpoolmanDB (Donkie, MIT). Sus atribuciones deben conservarse.

## Tecnologías

Electron · electron-vite · Vite · React · TypeScript · Tailwind CSS · MQTT
