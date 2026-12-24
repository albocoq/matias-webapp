import { AdminClient } from "@/components/ops/AdminClient";
import { resolveAdminSection } from "@/components/ops/admin/AdminDirectory";

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const section = resolveAdminSection((await searchParams).seccion);
  return <AdminClient key={section ?? "panel"} section={section} />;
}
