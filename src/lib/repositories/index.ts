import { LocalOpsRepository } from "./local-repository";
import { SupabaseOpsRepository } from "./supabase-repository";
import type { OpsRepository } from "./types";

let singletonRepo: OpsRepository | null = null;

/**
 * Returns the active OpsRepository implementation.
 * Defaults to the local JSON/seed + localStorage adapter until
 * `NEXT_PUBLIC_DATA_PROVIDER=supabase` is enabled.
 */
export function getOpsRepository(): OpsRepository {
  if (!singletonRepo) {
    const provider = process.env.NEXT_PUBLIC_DATA_PROVIDER;
    singletonRepo =
      provider === "supabase"
        ? new SupabaseOpsRepository()
        : new LocalOpsRepository();
  }
  return singletonRepo;
}

export type { OpsRepository } from "./types";
