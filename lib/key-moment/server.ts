import "server-only";

import { keyMomentWriteStrategy } from "@/lib/demo";
import type { EventFlag } from "@/lib/key-moment/flags";
import { getLocalKeyMoment, setLocalKeyMoment } from "@/lib/key-moment/store";
import {
  getSupabaseAnonServerClient,
  getSupabaseServiceClient,
  hasSupabaseConfig,
  hasSupabaseServiceRole,
  SERVICE_ROLE_MISSING,
} from "@/lib/supabase/server";

export const KEY_MOMENT_ROW_ID = "key_moment";

export async function readKeyMoment(flag: EventFlag = "key_moment") {
  const anon = getSupabaseAnonServerClient();
  if (anon) {
    const { data, error } = await anon
      .from("event_state")
      .select("active")
      .eq("id", flag)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return Boolean(data?.active);
  }
  return getLocalKeyMoment(flag);
}

export async function writeKeyMoment(active: boolean, flag: EventFlag = "key_moment") {
  const strategy = keyMomentWriteStrategy({
    hasSupabaseConfig: hasSupabaseConfig(),
    hasServiceRole: hasSupabaseServiceRole(),
  });

  if (strategy === "local") {
    return { active: setLocalKeyMoment(active, flag) };
  }

  const service = strategy === "service" ? getSupabaseServiceClient() : null;
  const client = service ?? getSupabaseAnonServerClient();
  if (!client) {
    return { error: SERVICE_ROLE_MISSING, status: 503 as const };
  }

  const payload = {
    id: flag,
    active,
    updated_at: new Date().toISOString(),
  };

  if (strategy === "service" && service) {
    const { error } = await service.from("event_state").upsert(payload);
    if (error) {
      return { error: error.message, status: 500 as const };
    }
    return { active };
  }

  // Demo / pre-004 path: no service role key. Current RLS still allows
  // anon UPDATE on event_state. After migration 004 this fails closed.
  const { error: updateError, data } = await client
    .from("event_state")
    .update({ active, updated_at: payload.updated_at })
    .eq("id", flag)
    .select("active")
    .maybeSingle();

  if (!updateError && data) {
    return { active: Boolean(data.active) };
  }

  const { error: upsertError } = await client.from("event_state").upsert(payload);
  if (upsertError) {
    return {
      error: `${SERVICE_ROLE_MISSING} (${upsertError.message})`,
      status: 503 as const,
    };
  }
  return { active };
}
