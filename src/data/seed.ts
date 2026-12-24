import type {
  ChecklistItem,
  EspressoCalibrationSpec,
  HomeModule,
  KitchenCategoryMeta,
  RecipeOrPrep,
  ShiftType,
  StationMeta,
} from "@/types/ops";

export const HOME_MODULES: readonly HomeModule[] = [
  {
    id: "apertura",
    title: "Apertura",
    description: "Checklist diario de inicio de turno por estación.",
    href: "/checklist/apertura",
  },
  {
    id: "cierre",
    title: "Cierre",
    description: "Checklist diario de cierre y limpieza por estación.",
    href: "/checklist/cierre",
  },
  {
    id: "manual-barista",
    title: "Manual de barista",
    description: "Especificaciones de calibración de espresso y flujo.",
    href: "/calibracion",
  },
  {
    id: "cocina",
    title: "Cocina",
    description: "Recetas, mise en place, elaboraciones y procedimientos.",
    href: "/manual/cocina",
  },
];

export const SHIFT_LABELS: Record<ShiftType, string> = {
  apertura: "Apertura",
  cierre: "Cierre",
};

export const STATIONS: readonly StationMeta[] = [
  { id: "barra", label: "Barra" },
  { id: "cocina", label: "Cocina" },
];

export const KITCHEN_CATEGORIES: readonly KitchenCategoryMeta[] = [
  {
    id: "recetas-y-emplatado",
    label: "Recetas y emplatado",
    description: "Platos de carta, gramajes y montaje final.",
  },
  {
    id: "mise-en-place",
    label: "Mise en place",
    description: "Preparación previa por partida antes de abrir.",
  },
  {
    id: "elaboraciones",
    label: "Elaboraciones",
    description: "Salsas, masas, fermentos y bases internas.",
  },
  {
    id: "limpieza-y-procedimientos",
    label: "Limpieza y procedimientos",
    description: "Protocolos de higiene, seguridad y cierre de cocina.",
  },
];

export const SEED_CHECKLIST_ITEMS: ChecklistItem[] = [
  // Apertura - Barra
  {
    id: "ap-barra-1",
    shift: "apertura",
    station: "barra",
    title: "Encender máquina de espresso y verificar temperatura de caldera",
    notes: "Confirmar estabilidad en 93 °C antes de purgar grupos.",
    order: 1,
    required: true,
  },
  {
    id: "ap-barra-2",
    shift: "apertura",
    station: "barra",
    title: "Purgar grupos, lanzas de vapor y revisar presión",
    order: 2,
    required: true,
  },
  {
    id: "ap-barra-3",
    shift: "apertura",
    station: "barra",
    title: "Calibrar molino de espresso según especificación vigente",
    notes: "Ver /calibracion para dosis, rendimiento y tiempo objetivo.",
    order: 3,
    required: true,
  },
  {
    id: "ap-barra-4",
    shift: "apertura",
    station: "barra",
    title: "Reponer leche entera, bebidas vegetales y hielo",
    order: 4,
    required: true,
  },
  {
    id: "ap-barra-5",
    shift: "apertura",
    station: "barra",
    title: "Verificar vajilla, vasos para llevar y zona de despacho",
    order: 5,
    required: false,
  },

  // Apertura - Cocina
  {
    id: "ap-cocina-1",
    shift: "apertura",
    station: "cocina",
    title: "Registrar temperatura de cámaras y congeladores",
    notes: "Cámaras <= 4 °C, congelador <= -18 °C.",
    order: 1,
    required: true,
  },
  {
    id: "ap-cocina-2",
    shift: "apertura",
    station: "cocina",
    title: "Encender plancha, horno y revisar extracción",
    order: 2,
    required: true,
  },
  {
    id: "ap-cocina-3",
    shift: "apertura",
    station: "cocina",
    title: "Revisar mise en place y caducidades FIFO del día",
    order: 3,
    required: true,
  },
  {
    id: "ap-cocina-4",
    shift: "apertura",
    station: "cocina",
    title: "Montar tablas, cuchillos y estación de emplatado",
    order: 4,
    required: false,
  },

  // Cierre - Barra
  {
    id: "ci-barra-1",
    shift: "cierre",
    station: "barra",
    title: "Realizar retrolavado químico de grupos con detergente",
    order: 1,
    required: true,
  },
  {
    id: "ci-barra-2",
    shift: "cierre",
    station: "barra",
    title: "Limpiar y purgar lanzas de vapor, bandejas y portafiltros",
    order: 2,
    required: true,
  },
  {
    id: "ci-barra-3",
    shift: "cierre",
    station: "barra",
    title: "Vaciar y limpiar tolva del molino según protocolo",
    order: 3,
    required: true,
  },
  {
    id: "ci-barra-4",
    shift: "cierre",
    station: "barra",
    title: "Desinfectar barra, nevera de leche y cerrar caja",
    order: 4,
    required: true,
  },

  // Cierre - Cocina
  {
    id: "ci-cocina-1",
    shift: "cierre",
    station: "cocina",
    title: "Apagar plancha, horno y verificar llaves de gas",
    order: 1,
    required: true,
  },
  {
    id: "ci-cocina-2",
    shift: "cierre",
    station: "cocina",
    title: "Etiquetar, filmar y guardar producciones en cámara",
    notes: "Indicar producto, fecha y responsable.",
    order: 2,
    required: true,
  },
  {
    id: "ci-cocina-3",
    shift: "cierre",
    station: "cocina",
    title: "Limpiar y desinfectar superficies, campana y fregadero",
    order: 3,
    required: true,
  },
  {
    id: "ci-cocina-4",
    shift: "cierre",
    station: "cocina",
    title: "Retirar residuos y dejar trapos/utensilios en lavado",
    order: 4,
    required: true,
  },
];

export const SEED_RECIPES: RecipeOrPrep[] = [
  {
    id: "rec-tostada-aguacate",
    slug: "tostada-aguacate",
    title: "Tostada de aguacate y huevo poché",
    category: "recetas-y-emplatado",
    summary: "Pan de masa madre tostado, crema de aguacate, huevo poché y semillas.",
    media: {
      url: "/images/avocado_toast.jpg",
      alt: "Tostada de masa madre con aguacate y huevo poché",
      caption: "Presentación final · Referencia visual",
    },
    ingredients: [
      { id: "ing-1", name: "Pan de masa madre (rebanada)", quantity: "1", unit: "ud" },
      { id: "ing-2", name: "Aguacate maduro", quantity: "80", unit: "g" },
      { id: "ing-3", name: "Huevo campero", quantity: "1", unit: "ud" },
      { id: "ing-4", name: "Zumo de lima", quantity: "5", unit: "ml" },
      { id: "ing-5", name: "Mezcla de semillas", quantity: "4", unit: "g" },
    ],
    steps: [
      "Tostar la rebanada de pan hasta lograr borde crujiente y centro tierno.",
      "Machacar el aguacate con lima y una pizca de sal fina.",
      "Pochear el huevo en agua a 88–90 °C durante 3 minutos.",
      "Extender el aguacate de forma uniforme, colocar el huevo y terminar con semillas.",
    ],
    statusNote: {
      label: "Vigente",
      body: "Ajustar acidez con lima según lote de aguacate semanal.",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
  {
    id: "rec-mise-brunch",
    slug: "mise-en-place-brunch",
    title: "Mise en place de estación de brunch",
    category: "mise-en-place",
    summary: "Cantidades mínimas de partida antes de las 08:30.",
    media: {
      url: "/images/mise_en_place.jpg",
      alt: "Distribución de contenedores de mise en place",
      caption: "Referencia visual de contenedores GN.",
    },
    ingredients: [
      { id: "ing-6", name: "Huevos limpios en bandeja", quantity: "30", unit: "ud" },
      { id: "ing-7", name: "Mezclum lavado y seco", quantity: "500", unit: "g" },
      { id: "ing-8", name: "Pan de masa madre rebanado", quantity: "2", unit: "hogazas" },
      { id: "ing-9", name: "Mantequilla en pomada", quantity: "250", unit: "g" },
    ],
    steps: [
      "Revisar existencias de cámara y retirar lotes caducados.",
      "Rebanar hogazas con grosor uniforme de 1,8 cm.",
      "Disponer contenedores GN con fecha visible y utensilios limpios.",
      "Confirmar reposición de servilletas, papel film y guantes.",
    ],
    statusNote: {
      label: "Revisar fin de semana",
      body: "Duplicar volumen de pan y huevos los sábados y domingos.",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
  {
    id: "rec-salsa-holandesa",
    slug: "salsa-holandesa",
    title: "Salsa holandesa base",
    category: "elaboraciones",
    summary: "Emulsión tibia de yema y mantequilla clarificada para servicio.",
    media: {
      url: "/images/elaboraciones.jpg",
      alt: "Textura final de salsa holandesa",
      caption: "Punto de cinta brillante antes de pasar a sifón o baño maría.",
    },
    ingredients: [
      { id: "ing-10", name: "Yemas de huevo", quantity: "120", unit: "g" },
      { id: "ing-11", name: "Mantequilla clarificada", quantity: "280", unit: "g" },
      { id: "ing-12", name: "Reducción de vinagre y chalota", quantity: "30", unit: "ml" },
      { id: "ing-13", name: "Zumo de limón", quantity: "10", unit: "ml" },
    ],
    steps: [
      "Atemperar las yemas junto con la reducción al baño maría sin superar 65 °C.",
      "Incorporar la mantequilla clarificada en hilo fino batiendo de forma constante.",
      "Ajustar punto de sal y acidez con zumo de limón.",
      "Mantener tibia durante el servicio y desechar al finalizar la jornada.",
    ],
    statusNote: {
      label: "Control de temperatura",
      body: "No reutilizar de un día para otro. Mantener entre 55 y 60 °C.",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
  {
    id: "rec-limpieza-plancha",
    slug: "protocolo-limpieza-plancha",
    title: "Protocolo de limpieza de plancha",
    category: "limpieza-y-procedimientos",
    summary: "Secuencia segura de desengrasado y secado al cierre de cocina.",
    media: {
      url: "/images/limpieza_cocina.jpg",
      alt: "Plancha limpia y seca al finalizar el cierre",
      caption: "Mesada y plancha listas al cierre.",
    },
    ingredients: [
      { id: "ing-14", name: "Desengrasante alimentario", quantity: "1", unit: "pulverizador" },
      { id: "ing-15", name: "Agua tibia", quantity: "2", unit: "l" },
      { id: "ing-16", name: "Espátula metálica y piedra de plancha", quantity: "1", unit: "kit" },
    ],
    steps: [
      "Apagar la plancha y esperar hasta bajar a temperatura tibia de trabajo.",
      "Retirar restos sólidos con espátula hacia el cajón recogegrasas.",
      "Aplicar desengrasante alimentario, frotar con piedra y aclarar con paño húmedo.",
      "Secar por completo y aplicar una película fina de aceite neutro para proteger la superficie.",
    ],
    statusNote: {
      label: "Seguridad",
      body: "Usar guantes resistentes al calor durante todo el procedimiento.",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
];

export const SEED_CALIBRATION_SPEC: EspressoCalibrationSpec = {
  id: "default-espresso",
  name: "Espresso casa — blend principal",
  coffeeOrigin: "Brasil / Colombia (lavado + natural)",
  ratio: "1 : 2.0",
  metrics: [
    {
      key: "dose",
      label: "Dosis",
      target: "18.5",
      unit: "g",
      tolerance: "±0.2 g",
    },
    {
      key: "yield",
      label: "Rendimiento",
      target: "37",
      unit: "g",
      tolerance: "±1 g",
    },
    {
      key: "time",
      label: "Tiempo de extracción",
      target: "28",
      unit: "s",
      tolerance: "26–30 s",
    },
    {
      key: "temperature",
      label: "Temperatura",
      target: "93.0",
      unit: "°C",
      tolerance: "±0.5 °C",
    },
  ],
  workflowSteps: [
    "Purgar el grupo 2 segundos antes de encajar el portafiltro.",
    "Dosificar en seco, tarar báscula y verificar 18.5 g exactos.",
    "Distribuir de forma uniforme (WDT) y prensar recto con presión constante.",
    "Extraer sobre báscula deteniendo en 37 g; confirmar rango de 26–30 s.",
    "Probar el shot de apertura y ajustar molienda si hay subextracción o sobreextracción.",
  ],
  notes: "Si la humedad ambiental supera el 65%, revisar primero el tiempo antes de tocar la dosis.",
  updatedAt: "2026-12-24T00:00:00.000Z",
};
