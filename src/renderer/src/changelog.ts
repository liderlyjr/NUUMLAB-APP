/** Novedades que se enseñan dentro de la app (lo más nuevo primero). */
export interface Release {
  version: string
  date: string
  title: string
  items: string[]
}

export const RELEASES: Release[] = [
  {
    version: '0.0.11',
    date: '2026-12-22',
    title: 'Tus bobinas, tus ventas',
    items: [
      'Al cargar una bobina en el AMS la app usa la de tu inventario. Antes, con la A1, los avisos a medias de la impresora hacían que las bobinas «salieran» del AMS y te ofreciera una nueva.',
      'Si no la reconoce, te pregunta cuál de tus bobinas es y se acuerda para la próxima vez. Añadir una nueva es la última opción.',
      'La bobina que pones a mano en una ranura se queda ahí, aunque el color de la impresora no coincida.',
      'Nueva pestaña Ventas: lo que cobras, lo que te costó de verdad según tus impresiones, lo que ganas y quién te debe. Desde la calculadora, «Apuntar venta» lo rellena solo.',
      'Inicio enseña los pedidos ordenados por fecha de entrega y la ganancia del mes.',
      'La calculadora ya no puede pisar los productos guardados en el otro PC.'
    ]
  },
  {
    version: '0.0.10',
    date: '2026-12-18',
    title: 'El AMS respeta tu inventario',
    items: [
      'El AMS ya no pone una bobina usada a 1000 g: si la impresora no sabe cuánto queda (100 %), manda lo que dice tu inventario.',
      'Las bobinas Bambu se reconocen aunque las metas giradas (el AMS lee el chip de la otra cara), en vez de salir como bobina nueva.',
      'Si tienes una bobina abierta y otra precintada del mismo color, el AMS se queda con la abierta.'
    ]
  },
  {
    version: '0.0.9',
    date: '2026-12-15',
    title: 'QR que abren tu bobina',
    items: [
      'El QR de las etiquetas abre la ficha de la bobina en el móvil sin iniciar sesión: los datos van dentro del propio QR. Para ver cuánto queda, entra con tu cuenta (opcional).',
      'En la app, «Escanear» (cámara, lector USB o pegando el enlace) abre esa bobina directamente.',
      'Vuelve a imprimir las etiquetas para tener el QR nuevo.'
    ]
  },
  {
    version: '0.0.8',
    date: '2026-12-15',
    title: 'QR de bobinas que funcionan',
    items: [
      'El QR de cada etiqueta lleva la ficha de la bobina: marca, material, color, peso, temperaturas, secado y precio. Escanéalo con el móvil y la ves sin abrir nada.',
      'Nuevo botón «Escanear» en Inventario: enseña la etiqueta a la cámara del PC y se abre esa bobina con lo que queda.',
      'También funciona con un lector de QR USB o pegando el texto del QR en la app.'
    ]
  },
  {
    version: '0.0.7',
    date: '2026-12-15',
    title: 'Tus datos, en tu cuenta',
    items: [
      'El inventario y la calculadora se guardan en tu cuenta de Nuum Lab: entra en cualquier PC y verás lo mismo, sin carpetas.',
      'Los cambios se suben a los pocos segundos y los de tus otros PCs llegan cada 30 s.',
      'La primera vez se hace una copia de seguridad y se juntan los datos de este PC con los de la cuenta, sin borrar nada.',
      'La carpeta de Google Drive pasa a ser opcional (copia extra).',
      'Las cuentas ahora viven en la web de Nuum Lab: tendrás que volver a entrar una vez.'
    ]
  },
  {
    version: '0.0.6',
    date: '2026-12-15',
    title: 'Nuum Lab · Gestión de Impresión',
    items: [
      'Nuevo nombre: Nuum Lab · Gestión de Impresión.',
      'Calculadora: arrastra el 3MF a la calculadora y se rellenan horas, gramos y el filamento de cada color con el precio de tus bobinas.',
      'Si el 3MF no está laminado, el tiempo sale aproximado (te avisa).',
      'Botón «Limpiar calculadora»: deja en blanco los datos de la pieza; tu perfil no se toca.',
      'Pedidos solo lo ve el administrador. Los usuarios ven Calculadora y Filamento.',
      'Al abrir, la U de Nuum se arma en grande.'
    ]
  },
  {
    version: '0.0.5',
    date: '2026-12-15',
    title: 'Solo un administrador',
    items: [
      'El único administrador es la cuenta de Nuum Lab. Todos los demás son usuarios y no ven la pestaña Usuarios.',
      'Nadie más puede crear usuarios ni cambiar roles, tampoco el suyo.',
      'Solo entran en la app las cuentas que da de alta el administrador; quien se registre por su cuenta ve «Cuenta sin dar de alta».',
      'Si una cuenta va a la papelera, deja de abrir la app en pocos minutos.'
    ]
  },
  {
    version: '0.0.4',
    date: '2026-12-15',
    title: 'Precio de la luz automático arreglado',
    items: [
      'Calculadora: el precio de la luz (PVPC) se vuelve a leer solo. Si Red Eléctrica no responde, se prueba con el archivo diario de ESIOS.',
      'Primera versión que te llega sola por actualización automática.'
    ]
  },
  {
    version: '0.0.3',
    date: '2026-12-15',
    title: 'Descuentos por cantidad y actualizaciones solas',
    items: [
      'Calculadora: «¿Cuánto descuento puedo hacer?» te dice, para 5, 10, 15, 25 y 50 piezas, cuánto puedes rebajar cada una sin que la ganancia baje del mínimo que elijas.',
      'Ves el precio por pieza, el total y lo que ganas por pieza y en total en cada tramo.',
      'Un botón pone esos descuentos en tu tabla de descuentos por cantidad.',
      'Desde esta versión Nuum Lab se actualiza sola, como la app de filamento.'
    ]
  },
  {
    version: '0.0.2',
    date: '2026-12-15',
    title: 'Cuentas y pantalla de Inicio',
    items: [
      'Inicio: un resumen de todo (pedidos abiertos, productos de la calculadora, stock, poco stock, gasto del mes e impresora).',
      'Barra en orden: Inicio, Calculadora, Pedidos y después Filamento.',
      'Cuentas de Nuum Lab: se entra con correo o Google y tu inventario, calculadora y pedidos se guardan en tu cuenta.',
      'Si tu cuenta ya tiene datos y este PC también, la app te pregunta cuáles usar.',
      'Administrador: pestaña Usuarios para crear cuentas, cambiar el rol y mandar a la papelera (30 días para recuperar).'
    ]
  },
  {
    version: '0.0.1',
    date: '2026-12-15',
    title: 'Nuum Lab: primera versión de prueba',
    items: [
      'La app pasa a llamarse Nuum Lab y junta pedidos, calculadora y filamento.',
      'Pedidos: tu página de pedidos de claude.ai dentro de la app; «Enviar a Claude» funciona como siempre (la primera vez inicia sesión).',
      'Calculadora de precios con todo lo de la web: perfiles, luz automática, plataforma, descuentos, packs, piezas por partes, productos guardados y recibo.',
      'El precio del filamento sale de lo que pagaste por tus bobinas.',
      'Arrastra un 3MF a la calculadora y se ponen solos el tiempo y los gramos de cada placa.',
      'Tus ajustes, inventario e impresora se copian de la app de filamento.',
      'Versión de pruebas: no se actualiza sola y convive con la app de filamento (no las abras a la vez).'
    ]
  },
  {
    version: '0.3.0',
    date: '2026-12-15',
    title: 'Más cómodo y a tu gusto',
    items: [
      'Buscador global (Ctrl+K): bobinas, páginas y acciones en un sitio.',
      'Etiquetas imprimibles por bobina con QR y el logo de Nuum.',
      'Asistente de configuración en 3 pasos para un PC nuevo.',
      'Inventario: el orden, la vista y los filtros se recuerdan, y puedes filtrar por color.',
      'Colores del catálogo: las bobinas reconocidas llevan una marca verde y se pintan con el color exacto del fabricante.',
      'Colores de la app a elegir (vino, azul, verde, naranja, grafito).',
      'La web del móvil estrena el diseño nuevo.',
      'Esta lista de novedades.'
    ]
  },
  {
    version: '0.2.0',
    date: '2026-12-15',
    title: 'Aspecto nuevo',
    items: [
      'Logo de Nuum en el icono y bienvenida corta.',
      'Panel con cuatro cifras grandes e impresión en directo con progreso, hora de fin y gramos gastados.',
      'Gráficos con anillo y barras animadas, bobinas con etiqueta y avisos flotantes.'
    ]
  },
  {
    version: '0.1.0',
    date: '2026-12-15',
    title: 'Estadísticas, modo oscuro y exportar',
    items: [
      'Página de estadísticas con gasto por mes y previsión por color.',
      'Modo claro/oscuro y atajos de teclado.',
      'Exportar a Excel y PDF; precios para la calculadora de pedidos.'
    ]
  },
  {
    version: '0.0.9',
    date: '2026-12-15',
    title: 'Antes de imprimir',
    items: ['Comprobación de gramos del 3MF, descuento automático al terminar, coste por pieza, lista de compra, copias de seguridad y web móvil editable.']
  }
]
