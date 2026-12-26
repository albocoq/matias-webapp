import { OpsImage } from "@/components/ops/OpsImage";
import Link from "next/link";
import {
  ArrowForwardIcon,
  ChecklistIcon,
  GaugeIcon,
  MenuBookIcon,
  PersonIcon,
  RestartIcon,
} from "@/components/stitch/Icons";

const sections = {
  checklists: {
    label: "Listas de turno",
    detail: "Tareas de apertura y cierre",
    icon: ChecklistIcon,
  },
  equipo: {
    label: "Equipo",
    detail: "Responsables de los turnos",
    icon: PersonIcon,
  },
  barra: {
    label: "Manual de barra",
    detail: "Recetas de bebidas",
    icon: MenuBookIcon,
    image: "/images/flat_white.jpg",
  },
  cocina: {
    label: "Manual de cocina",
    detail: "Recetas y procedimientos",
    icon: MenuBookIcon,
    image: "/images/mise_en_place.jpg",
  },
  calibracion: {
    label: "Calibración de espresso",
    detail: "Parámetros y pasos de extracción",
    icon: GaugeIcon,
    image: "/images/espresso_extraction.jpg",
  },
  historial: {
    label: "Historial",
    detail: "Actividad de los turnos y cambios de administración",
    icon: MenuBookIcon,
  },
  reinicio: {
    label: "Reinicio de turnos",
    detail: "Restablecer las listas de la jornada",
    icon: RestartIcon,
  },
};

export type AdminSection = keyof typeof sections;

export function resolveAdminSection(
  value: string | string[] | undefined,
): AdminSection | null {
  return typeof value === "string" && Object.hasOwn(sections, value)
    ? (value as AdminSection)
    : null;
}

export function sectionTitle(section: AdminSection) {
  return sections[section].label;
}

const groups = [
  {
    title: "Turnos y equipo",
    items: ["checklists", "equipo"],
    layout: "sm:grid-cols-2",
  },
  {
    title: "Manuales de servicio",
    items: ["barra", "cocina", "calibracion"],
    layout: "md:grid-cols-3",
  },
  {
    title: "Seguimiento y mantenimiento",
    items: ["historial", "reinicio"],
    layout: "sm:grid-cols-2",
  },
] as const;

export function AdminDirectory() {
  return (
    <nav aria-label="Áreas de administración" className="grid gap-4">
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="mb-2 font-headline text-headline-md">{group.title}</h2>
          <div className={`grid gap-3 ${group.layout}`}>
            {group.items.map((id) => {
              const section = sections[id];
              const Icon = section.icon;
              return (
                <Link
                  key={id}
                  href={`/admin?seccion=${id}`}
                  className="group silvestre-card-light flex min-h-16 items-center gap-3 rounded-lg border border-outline-variant p-3 hover:border-tertiary focus-visible:outline-tertiary"
                >
                  {"image" in section ? (
                    <OpsImage
                      src={section.image}
                      alt=""
                      width={48}
                      height={48}
                      sizes="48px"
                      className="h-12 w-12 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-surface-container text-roast">
                      <Icon className="size-6" />
                    </span>
                  )}
                  <span className="flex-1">
                    <span className="block font-title text-title-lg">
                      {section.label}
                    </span>
                    <span className="mt-1 block text-body-md text-on-surface-variant">
                      {section.detail}
                    </span>
                  </span>
                  <ArrowForwardIcon className="size-5 shrink-0 text-tertiary" />
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}
