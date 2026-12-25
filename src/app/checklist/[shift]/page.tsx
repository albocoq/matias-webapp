import { notFound } from "next/navigation";
import { ChecklistClient } from "@/components/ops/ChecklistClient";
import { isShiftType } from "@/lib/shift-reset";

interface ChecklistPageProps {
  params: Promise<{ shift: string }>;
}

export default async function ChecklistPage({ params }: ChecklistPageProps) {
  const { shift } = await params;

  if (!isShiftType(shift)) {
    notFound();
  }

  return <ChecklistClient key={shift} shift={shift} />;
}
