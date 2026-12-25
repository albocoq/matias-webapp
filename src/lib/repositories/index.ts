import { LocalOpsRepository } from "./local-repository";
import { SupabaseOpsRepository } from "./supabase-repository";
import type { OpsRepository } from "./types";

let singletonRepo: OpsRepository | null = null;

export function getOpsRepository(): OpsRepository {
  if (!singletonRepo) {
    const provider = process.env.NEXT_PUBLIC_DATA_PROVIDER;
    if (provider === "supabase") {
      singletonRepo = new SupabaseOpsRepository();
    } else if (process.env.NODE_ENV !== "production") {
      singletonRepo = new LocalOpsRepository();
    } else {
      throw new Error("Supabase es obligatorio en producción.");
    }
  }
  return singletonRepo;
}

export type { OpsRepository } from "./types";
