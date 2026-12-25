import { type NextRequest } from "next/server";
import { handleOpsRequest } from "@/lib/repositories/ops-api";

export function POST(request: NextRequest) {
  return handleOpsRequest(request, "admin");
}
