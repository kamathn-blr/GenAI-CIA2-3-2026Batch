import type { SupabaseClient } from "@supabase/supabase-js";
import { toFiniteNumber } from "@/lib/billing/money";
import {
  clearClientDedupeKey,
  dedupeByClient,
  invalidateUserReferenceCache,
  readCachedUserReference,
  writeCachedUserReference,
} from "@/lib/cache/reference-cache";
import {
  tariffProfileInputSchema,
  type TariffProfileInput,
} from "@/lib/validation/tariffs";
import type {
  Database,
  TariffProfileRow,
  TariffSlabRow,
} from "@/types/database";

export class TariffNotFoundError extends Error {
  constructor(message = "Tariff profile not found") {
    super(message);
    this.name = "TariffNotFoundError";
  }
}

export class TariffValidationError extends Error {
  details: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    details: Array<{ field: string; message: string }> = [],
  ) {
    super(message);
    this.name = "TariffValidationError";
    this.details = details;
  }
}

export interface TariffProfileWithSlabs extends TariffProfileRow {
  slabs: TariffSlabRow[];
}

function normalizeProfileRow(row: TariffProfileRow): TariffProfileRow {
  return {
    ...row,
    fixed_charge: toFiniteNumber(row.fixed_charge),
    additional_charge_flat: toFiniteNumber(row.additional_charge_flat),
    additional_charge_percent: toFiniteNumber(row.additional_charge_percent),
  };
}

function normalizeSlabRow(row: TariffSlabRow): TariffSlabRow {
  return {
    ...row,
    min_kwh: toFiniteNumber(row.min_kwh),
    max_kwh: row.max_kwh === null ? null : toFiniteNumber(row.max_kwh),
    rate_per_kwh: toFiniteNumber(row.rate_per_kwh),
  };
}

export async function listTariffProfiles(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<TariffProfileWithSlabs[]> {
  const cached = readCachedUserReference<TariffProfileWithSlabs[]>(
    supabase,
    "tariffs",
    userId,
  );
  if (cached) {
    return cached;
  }

  return dedupeByClient(supabase, `tariffs:${userId}`, async () => {
    const { data: profiles, error } = await supabase
      .from("tariff_profiles")
      .select("*")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(`Failed to load tariff profiles: ${error.message}`);
    }

    const normalizedProfiles = (profiles ?? []).map(normalizeProfileRow);
    if (normalizedProfiles.length === 0) {
      writeCachedUserReference(supabase, "tariffs", userId, []);
      return [];
    }

    const profileIds = normalizedProfiles.map((p) => p.id);
    const { data: slabs, error: slabsError } = await supabase
      .from("tariff_slabs")
      .select("*")
      .in("tariff_profile_id", profileIds)
      .order("sort_order", { ascending: true });

    if (slabsError) {
      throw new Error(`Failed to load tariff slabs: ${slabsError.message}`);
    }

    const slabsByProfile = new Map<string, TariffSlabRow[]>();
    for (const rawSlab of slabs ?? []) {
      const slab = normalizeSlabRow(rawSlab);
      const list = slabsByProfile.get(slab.tariff_profile_id) ?? [];
      list.push(slab);
      slabsByProfile.set(slab.tariff_profile_id, list);
    }

    const result = normalizedProfiles.map((profile) => ({
      ...profile,
      slabs: slabsByProfile.get(profile.id) ?? [],
    }));
    writeCachedUserReference(supabase, "tariffs", userId, result);
    return result;
  });
}

export async function getTariffProfileById(
  supabase: SupabaseClient<Database>,
  userId: string,
  tariffId: string,
): Promise<TariffProfileWithSlabs | null> {
  const { data: profile, error } = await supabase
    .from("tariff_profiles")
    .select("*")
    .eq("id", tariffId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch tariff profile: ${error.message}`);
  }
  if (!profile) {
    return null;
  }

  const { data: slabs, error: slabsError } = await supabase
    .from("tariff_slabs")
    .select("*")
    .eq("tariff_profile_id", profile.id)
    .order("sort_order", { ascending: true });

  if (slabsError) {
    throw new Error(`Failed to fetch tariff slabs: ${slabsError.message}`);
  }

  return {
    ...normalizeProfileRow(profile),
    slabs: (slabs ?? []).map(normalizeSlabRow),
  };
}

async function clearOtherDefaultTariffs(
  supabase: SupabaseClient<Database>,
  userId: string,
  exceptTariffId?: string,
): Promise<void> {
  let query = supabase
    .from("tariff_profiles")
    .update({ is_default: false })
    .eq("user_id", userId)
    .eq("is_default", true);

  if (exceptTariffId) {
    query = query.neq("id", exceptTariffId);
  }

  await query;
}

export async function createTariffProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawInput: unknown,
): Promise<TariffProfileWithSlabs> {
  const parsed = tariffProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TariffValidationError(
      "Invalid tariff profile",
      parsed.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    );
  }

  const input: TariffProfileInput = parsed.data;
  if (input.is_default) {
    await clearOtherDefaultTariffs(supabase, userId);
  }

  const { data: created, error } = await supabase
    .from("tariff_profiles")
    .insert({
      user_id: userId,
      name: input.name,
      currency: input.currency,
      fixed_charge: input.fixed_charge,
      additional_charge_flat: input.additional_charge_flat,
      additional_charge_percent: input.additional_charge_percent,
      slab_mode: input.slab_mode,
      effective_from: input.effective_from,
      effective_to: input.effective_to,
      is_default: input.is_default,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(
      `Failed to create tariff profile: ${error?.message ?? "unknown error"}`,
    );
  }

  const slabInserts = input.slabs.map((slab, idx) => ({
    tariff_profile_id: created.id,
    min_kwh: slab.min_kwh,
    max_kwh: slab.max_kwh,
    rate_per_kwh: slab.rate_per_kwh,
    sort_order: idx,
  }));

  const { data: createdSlabs, error: slabsError } = await supabase
    .from("tariff_slabs")
    .insert(slabInserts)
    .select("*")
    .order("sort_order", { ascending: true });

  if (slabsError || !createdSlabs) {
    await supabase
      .from("tariff_profiles")
      .delete()
      .eq("id", created.id)
      .eq("user_id", userId);
    throw new Error(
      `Failed to create tariff slabs: ${slabsError?.message ?? "unknown error"}`,
    );
  }

  clearClientDedupeKey(supabase, `tariffs:${userId}`);
  invalidateUserReferenceCache(userId, "tariffs");

  return {
    ...normalizeProfileRow(created),
    slabs: createdSlabs.map(normalizeSlabRow),
  };
}

export async function updateTariffProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
  tariffId: string,
  rawInput: unknown,
): Promise<TariffProfileWithSlabs> {
  const existing = await getTariffProfileById(supabase, userId, tariffId);
  if (!existing) {
    throw new TariffNotFoundError();
  }

  const parsed = tariffProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TariffValidationError(
      "Invalid tariff profile",
      parsed.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    );
  }

  const input = parsed.data;
  if (input.is_default) {
    await clearOtherDefaultTariffs(supabase, userId, tariffId);
  }

  const { data: updated, error } = await supabase
    .from("tariff_profiles")
    .update({
      name: input.name,
      currency: input.currency,
      fixed_charge: input.fixed_charge,
      additional_charge_flat: input.additional_charge_flat,
      additional_charge_percent: input.additional_charge_percent,
      slab_mode: input.slab_mode,
      effective_from: input.effective_from,
      effective_to: input.effective_to,
      is_default: input.is_default,
    })
    .eq("id", tariffId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    throw new Error(
      `Failed to update tariff profile: ${error?.message ?? "not found"}`,
    );
  }

  // Replace child slabs cleanly
  const { error: deleteSlabsError } = await supabase
    .from("tariff_slabs")
    .delete()
    .eq("tariff_profile_id", tariffId);

  if (deleteSlabsError) {
    throw new Error(
      `Failed to update tariff slabs: ${deleteSlabsError.message}`,
    );
  }

  const slabInserts = input.slabs.map((slab, idx) => ({
    tariff_profile_id: tariffId,
    min_kwh: slab.min_kwh,
    max_kwh: slab.max_kwh,
    rate_per_kwh: slab.rate_per_kwh,
    sort_order: idx,
  }));

  const { data: insertedSlabs, error: insertSlabsError } = await supabase
    .from("tariff_slabs")
    .insert(slabInserts)
    .select("*")
    .order("sort_order", { ascending: true });

  if (insertSlabsError || !insertedSlabs) {
    throw new Error(
      `Failed to save updated tariff slabs: ${insertSlabsError?.message ?? "unknown error"}`,
    );
  }

  clearClientDedupeKey(supabase, `tariffs:${userId}`);
  invalidateUserReferenceCache(userId, "tariffs");

  return {
    ...normalizeProfileRow(updated),
    slabs: insertedSlabs.map(normalizeSlabRow),
  };
}

export async function deleteTariffProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
  tariffId: string,
): Promise<{ deleted: true; id: string }> {
  const { data, error } = await supabase
    .from("tariff_profiles")
    .delete()
    .eq("id", tariffId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to delete tariff profile: ${error.message}`);
  }

  if (!data) {
    throw new TariffNotFoundError();
  }

  clearClientDedupeKey(supabase, `tariffs:${userId}`);
  invalidateUserReferenceCache(userId, "tariffs");

  return { deleted: true, id: data.id };
}
