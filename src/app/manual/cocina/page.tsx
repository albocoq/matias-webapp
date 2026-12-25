import { KitchenManualClient } from "@/components/ops/KitchenManualClient";
import { KITCHEN_CATEGORIES } from "@/lib/ops-catalog";

export default async function KitchenManualPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string | string[] }>;
}) {
  const { categoria } = await searchParams;
  const selectedCategory =
    categoria === "all"
      ? "all"
      : KITCHEN_CATEGORIES.find((category) => category.id === categoria)?.id ?? null;

  return (
    <KitchenManualClient
      key={selectedCategory ?? "hub"}
      selectedCategory={selectedCategory}
    />
  );
}
