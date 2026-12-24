import { RecipeDetailClient } from "@/components/ops/RecipeDetailClient";

interface RecipeDetailPageProps {
  params: Promise<{ slug: string }>;
}

export default async function RecipeDetailPage({ params }: RecipeDetailPageProps) {
  const { slug } = await params;
  return <RecipeDetailClient slug={slug} />;
}
