import type { KitchenCategoryMeta, ShiftType, StationMeta } from "@/types/ops";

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
