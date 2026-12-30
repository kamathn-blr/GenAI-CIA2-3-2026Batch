import type { SupabaseClient } from "@supabase/supabase-js";
import type { AIProvider } from "@/lib/ai/provider";
import { safeRecomputeAnomaliesOnBillChange } from "@/lib/analytics/anomaly-service";
import {
  BillValidationError,
  findDuplicateBillWarnings,
  type DuplicateBillWarning,
} from "@/lib/billing/bill-service";
import { toFiniteNumber } from "@/lib/billing/money";
import { getConfiguredAIProvider } from "@/lib/extraction/ai-fallback";
import { inspectBillImageBytes } from "@/lib/extraction/image-parser";
import { parsePdfBill } from "@/lib/extraction/pdf-parser";
import {
  computeOverallConfidence,
  createEmptyExtractedFields,
  createZeroConfidenceMap,
  extractedBillFieldsSchema,
  fieldConfidenceSchema,
  isExtractionSufficientlyComplete,
  type ExtractedBillFields,
  type ExtractedFieldKey,
  type FieldConfidenceMap,
  type NormalizedExtractionResult,
} from "@/lib/extraction/schema";
import {
  BILL_DOCUMENTS_BUCKET,
  buildBillStoragePath,
  validateBillUpload,
} from "@/lib/extraction/upload-validation";
import { billInputSchema } from "@/lib/validation/bills";
import type {
  BillExtractionRow,
  BillExtractionStatus,
  BillRow,
  BillUploadMimeType,
  Database,
  Json,
} from "@/types/database";

export class ExtractionNotFoundError extends Error {
  constructor(message = "Extraction record not found") {
    super(message);
    this.name = "ExtractionNotFoundError";
  }
}

export class ExtractionStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractionStateError";
  }
}

export interface PipelineOutcome {
  status: Extract<BillExtractionStatus, "needs_review" | "failed">;
  result: NormalizedExtractionResult;
  safeErrorCode: string | null;
  safeErrorMessage: string | null;
}

export interface ParsedExtractionRecord {
  id: string;
  user_id: string;
  bill_id: string | null;
  file_path: string;
  original_filename: string;
  mime_type: BillUploadMimeType;
  file_size_bytes: number;
  status: BillExtractionStatus;
  fields: ExtractedBillFields;
  confidence: FieldConfidenceMap;
  overall_confidence: number;
  parser_name: string | null;
  parser_version: string | null;
  safe_error_code: string | null;
  safe_error_message: string | null;
  warnings: string[];
  created_at: string;
  updated_at: string;
}

function mergeDeterministicAndAiResults(
  det: NormalizedExtractionResult,
  ai: NormalizedExtractionResult,
): NormalizedExtractionResult {
  const fields = { ...det.fields };
  const confidence = { ...det.confidence };
  const keys = Object.keys(fields) as ExtractedFieldKey[];

  for (const key of keys) {
    if (fields[key] === null || confidence[key] < 0.65) {
      if (ai.fields[key] !== null) {
        fields[key] = ai.fields[key] as never;
        confidence[key] = Math.min(ai.confidence[key], 0.8);
      }
    }
  }

  return {
    fields,
    confidence,
    overallConfidence: computeOverallConfidence(confidence),
    parserName: `${det.parserName}+${ai.parserName}`,
    parserVersion: det.parserVersion,
    warnings: [...det.warnings, ...ai.warnings],
  };
}

/**
 * Runs deterministic parsing first and invokes AI fallback only when incomplete and capable.
 * Never returns a verified/confirmed status; user review is always required.
 */
export async function runHybridExtractionPipeline(input: {
  bytes: Uint8Array;
  mimeType: BillUploadMimeType;
  defaultCurrency?: string;
  aiProvider?: AIProvider;
}): Promise<PipelineOutcome> {
  const { bytes, mimeType, defaultCurrency } = input;
  const aiProvider = input.aiProvider ?? getConfiguredAIProvider();

  if (mimeType === "application/pdf") {
    const pdfOutcome = await parsePdfBill(bytes, defaultCurrency);
    if (!pdfOutcome.ok) {
      return {
        status: "failed",
        result: {
          fields: createEmptyExtractedFields(),
          confidence: createZeroConfidenceMap(),
          overallConfidence: 0,
          parserName: "unpdf-text-extractor",
          parserVersion: "1.0.0",
          warnings: [pdfOutcome.message],
        },
        safeErrorCode: pdfOutcome.errorCode,
        safeErrorMessage: pdfOutcome.message,
      };
    }

    if (isExtractionSufficientlyComplete(pdfOutcome.result)) {
      return {
        status: "needs_review",
        result: pdfOutcome.result,
        safeErrorCode: null,
        safeErrorMessage: null,
      };
    }

    if (aiProvider.isConfigured() && aiProvider.extractBill) {
      const aiOutcome = await aiProvider.extractBill({
        kind: "text",
        text: pdfOutcome.text,
        defaultCurrency,
      });

      if (aiOutcome.ok) {
        const merged = mergeDeterministicAndAiResults(
          pdfOutcome.result,
          aiOutcome.result,
        );
        return {
          status: "needs_review",
          result: merged,
          safeErrorCode: null,
          safeErrorMessage: null,
        };
      }

      return {
        status: "needs_review",
        result: {
          ...pdfOutcome.result,
          warnings: [...pdfOutcome.result.warnings, aiOutcome.message],
        },
        safeErrorCode: aiOutcome.reasonCode,
        safeErrorMessage: aiOutcome.message,
      };
    }

    return {
      status: "needs_review",
      result: {
        ...pdfOutcome.result,
        warnings: [
          ...pdfOutcome.result.warnings,
          "Some fields could not be parsed deterministically. Complete or edit them before confirming.",
        ],
      },
      safeErrorCode: null,
      safeErrorMessage: null,
    };
  }

  // Image path (JPEG / PNG)
  const imageCheck = inspectBillImageBytes(bytes, mimeType);
  if (!imageCheck.valid) {
    return {
      status: "failed",
      result: {
        fields: createEmptyExtractedFields(),
        confidence: createZeroConfidenceMap(),
        overallConfidence: 0,
        parserName: "image-header-inspector",
        parserVersion: "1.0.0",
        warnings: [imageCheck.message ?? "Malformed image file."],
      },
      safeErrorCode: imageCheck.errorCode ?? "IMAGE_CORRUPTED",
      safeErrorMessage: imageCheck.message ?? "Malformed image file.",
    };
  }

  if (!aiProvider.isConfigured() || !aiProvider.extractBill) {
    const msg =
      "AI image extraction is not configured. Review the uploaded image and enter bill fields manually.";
    return {
      status: "needs_review",
      result: {
        fields: createEmptyExtractedFields(),
        confidence: createZeroConfidenceMap(),
        overallConfidence: 0,
        parserName: "image-manual-fallback",
        parserVersion: "1.0.0",
        warnings: [msg],
      },
      safeErrorCode: "AI_NOT_CONFIGURED",
      safeErrorMessage: msg,
    };
  }

  if (!aiProvider.supportsVision()) {
    const msg =
      "Configured AI model does not support image inputs. Enter bill fields manually or configure a verified vision model.";
    return {
      status: "needs_review",
      result: {
        fields: createEmptyExtractedFields(),
        confidence: createZeroConfidenceMap(),
        overallConfidence: 0,
        parserName: "image-capability-guard",
        parserVersion: "1.0.0",
        warnings: [msg],
      },
      safeErrorCode: "VISION_NOT_SUPPORTED",
      safeErrorMessage: msg,
    };
  }

  const base64Data = Buffer.from(bytes).toString("base64");
  const aiOutcome = await aiProvider.extractBill({
    kind: "image",
    mimeType,
    base64Data,
    defaultCurrency,
  });

  if (aiOutcome.ok) {
    return {
      status: "needs_review",
      result: aiOutcome.result,
      safeErrorCode: null,
      safeErrorMessage: null,
    };
  }

  return {
    status: "needs_review",
    result: {
      fields: createEmptyExtractedFields(),
      confidence: createZeroConfidenceMap(),
      overallConfidence: 0,
      parserName: "image-manual-fallback",
      parserVersion: "1.0.0",
      warnings: [aiOutcome.message],
    },
    safeErrorCode: aiOutcome.reasonCode,
    safeErrorMessage: aiOutcome.message,
  };
}

export function normalizeExtractionRow(
  row: BillExtractionRow,
): ParsedExtractionRecord {
  const payloadObj =
    row.extracted_payload &&
    typeof row.extracted_payload === "object" &&
    !Array.isArray(row.extracted_payload)
      ? (row.extracted_payload as Record<string, unknown>)
      : {};

  const parsedFields = extractedBillFieldsSchema.safeParse(
    payloadObj.fields ?? payloadObj,
  );
  const fields = parsedFields.success
    ? parsedFields.data
    : createEmptyExtractedFields();

  const parsedConf = fieldConfidenceSchema.safeParse(row.field_confidence);
  const confidence = parsedConf.success
    ? parsedConf.data
    : createZeroConfidenceMap();

  const warnings = Array.isArray(payloadObj.warnings)
    ? payloadObj.warnings.filter((w): w is string => typeof w === "string")
    : [];

  return {
    id: row.id,
    user_id: row.user_id,
    bill_id: row.bill_id,
    file_path: row.file_path,
    original_filename: row.original_filename,
    mime_type: row.mime_type,
    file_size_bytes: row.file_size_bytes,
    status: row.status,
    fields,
    confidence,
    overall_confidence: computeOverallConfidence(confidence),
    parser_name: row.parser_name,
    parser_version: row.parser_version,
    safe_error_code: row.safe_error_code,
    safe_error_message: row.safe_error_message,
    warnings,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function serializePayload(result: NormalizedExtractionResult): Json {
  return {
    fields: result.fields as unknown as Json,
    warnings: result.warnings as unknown as Json,
  };
}

/**
 * Validates, stores privately, and runs hybrid extraction for a newly uploaded bill document.
 */
export async function uploadAndExtractBill(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
  bytes: Uint8Array;
  filename: string;
  declaredMime?: string | null;
  defaultCurrency?: string;
  aiProvider?: AIProvider;
}): Promise<ParsedExtractionRecord> {
  const validated = validateBillUpload({
    bytes: input.bytes,
    filename: input.filename,
    declaredMime: input.declaredMime,
  });

  const storagePath = buildBillStoragePath(input.userId, validated.extension);

  const { error: uploadError } = await input.supabase.storage
    .from(BILL_DOCUMENTS_BUCKET)
    .upload(storagePath, validated.bytes, {
      contentType: validated.detectedMime,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to store uploaded file: ${uploadError.message}`);
  }

  const { data: created, error: insertError } = await input.supabase
    .from("bill_extractions")
    .insert({
      user_id: input.userId,
      file_path: storagePath,
      original_filename: validated.safeFilename,
      mime_type: validated.detectedMime,
      file_size_bytes: validated.sizeBytes,
      status: "parsing",
    })
    .select("*")
    .single();

  if (insertError || !created) {
    await input.supabase.storage
      .from(BILL_DOCUMENTS_BUCKET)
      .remove([storagePath]);
    throw new Error(
      `Failed to create extraction record: ${insertError?.message ?? "unknown error"}`,
    );
  }

  const outcome = await runHybridExtractionPipeline({
    bytes: validated.bytes,
    mimeType: validated.detectedMime,
    defaultCurrency: input.defaultCurrency,
    aiProvider: input.aiProvider,
  });

  const { data: updated, error: updateError } = await input.supabase
    .from("bill_extractions")
    .update({
      status: outcome.status,
      extracted_payload: serializePayload(outcome.result),
      field_confidence: outcome.result.confidence as unknown as Json,
      parser_name: outcome.result.parserName,
      parser_version: outcome.result.parserVersion,
      safe_error_code: outcome.safeErrorCode,
      safe_error_message: outcome.safeErrorMessage,
    })
    .eq("id", created.id)
    .eq("user_id", input.userId)
    .select("*")
    .single();

  if (updateError || !updated) {
    throw new Error(
      `Failed to save extraction result: ${updateError?.message ?? "unknown error"}`,
    );
  }

  return normalizeExtractionRow(updated);
}

export async function listExtractions(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit = 15,
): Promise<ParsedExtractionRecord[]> {
  const { data, error } = await supabase
    .from("bill_extractions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to load extractions: ${error.message}`);
  }

  return (data ?? []).map(normalizeExtractionRow);
}

export async function getExtractionWithSignedUrl(
  supabase: SupabaseClient<Database>,
  userId: string,
  extractionId: string,
): Promise<{
  extraction: ParsedExtractionRecord;
  signedUrl: string | null;
} | null> {
  const { data, error } = await supabase
    .from("bill_extractions")
    .select("*")
    .eq("id", extractionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load extraction: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  // Only issue short-lived signed URL after ownership is confirmed
  let signedUrl: string | null = null;
  try {
    const { data: signed } = await supabase.storage
      .from(BILL_DOCUMENTS_BUCKET)
      .createSignedUrl(data.file_path, 60);
    signedUrl = signed?.signedUrl ?? null;
  } catch {
    signedUrl = null;
  }

  return {
    extraction: normalizeExtractionRow(data),
    signedUrl,
  };
}

export async function retryExtraction(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
  extractionId: string;
  defaultCurrency?: string;
  aiProvider?: AIProvider;
}): Promise<ParsedExtractionRecord> {
  const { data: existing, error } = await input.supabase
    .from("bill_extractions")
    .select("*")
    .eq("id", input.extractionId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch extraction: ${error.message}`);
  }

  if (!existing) {
    throw new ExtractionNotFoundError();
  }

  if (existing.status === "confirmed") {
    throw new ExtractionStateError(
      "Confirmed extractions are already linked to a verified bill.",
    );
  }

  const { data: blob, error: downloadError } = await input.supabase.storage
    .from(BILL_DOCUMENTS_BUCKET)
    .download(existing.file_path);

  if (downloadError || !blob) {
    throw new Error(
      `Unable to download stored document for retry: ${downloadError?.message ?? "missing file"}`,
    );
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const outcome = await runHybridExtractionPipeline({
    bytes,
    mimeType: existing.mime_type,
    defaultCurrency: input.defaultCurrency,
    aiProvider: input.aiProvider,
  });

  const { data: updated, error: updateError } = await input.supabase
    .from("bill_extractions")
    .update({
      status: outcome.status,
      extracted_payload: serializePayload(outcome.result),
      field_confidence: outcome.result.confidence as unknown as Json,
      parser_name: outcome.result.parserName,
      parser_version: outcome.result.parserVersion,
      safe_error_code: outcome.safeErrorCode,
      safe_error_message: outcome.safeErrorMessage,
    })
    .eq("id", existing.id)
    .eq("user_id", input.userId)
    .select("*")
    .single();

  if (updateError || !updated) {
    throw new Error(
      `Failed to save retry result: ${updateError?.message ?? "unknown error"}`,
    );
  }

  return normalizeExtractionRow(updated);
}

/**
 * Confirms user-reviewed extraction fields and creates a verified bill record.
 */
export async function confirmExtraction(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
  extractionId: string;
  rawBillInput: unknown;
}): Promise<{
  bill: BillRow;
  extraction: ParsedExtractionRecord;
  warnings: DuplicateBillWarning[];
}> {
  const parsed = billInputSchema.safeParse(input.rawBillInput);
  if (!parsed.success) {
    throw new BillValidationError(
      "Invalid bill data",
      parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  const { data: existing, error: fetchError } = await input.supabase
    .from("bill_extractions")
    .select("*")
    .eq("id", input.extractionId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to fetch extraction: ${fetchError.message}`);
  }

  if (!existing) {
    throw new ExtractionNotFoundError();
  }

  if (existing.status === "confirmed" && existing.bill_id) {
    throw new ExtractionStateError(
      "This extraction has already been confirmed as a verified bill.",
    );
  }

  const valid = parsed.data;
  const warnings = await findDuplicateBillWarnings(
    input.supabase,
    input.userId,
    valid,
  );

  // Atomically claim the extraction before inserting a verified bill to prevent
  // duplicate bills under concurrent confirm requests.
  const claimQuery = input.supabase
    .from("bill_extractions")
    .update({
      status: "confirmed",
      safe_error_code: null,
      safe_error_message: null,
    })
    .eq("id", existing.id)
    .eq("user_id", input.userId) as unknown as {
    neq?: (col: string, val: unknown) => typeof claimQuery;
    select: (cols: string) => {
      maybeSingle: () => Promise<{
        data: BillExtractionRow | null;
        error: { message: string } | null;
      }>;
    };
  };

  const claimFiltered =
    typeof claimQuery.neq === "function"
      ? claimQuery.neq("status", "confirmed")
      : claimQuery;

  const claimSelect = claimFiltered.select("*") as unknown as {
    maybeSingle?: () => Promise<{
      data: BillExtractionRow | null;
      error: { message: string } | null;
    }>;
    single: () => Promise<{
      data: BillExtractionRow | null;
      error: { message: string } | null;
    }>;
  };

  const { data: claimedExtraction, error: claimError } =
    typeof claimSelect.maybeSingle === "function"
      ? await claimSelect.maybeSingle()
      : await claimSelect.single();

  if (claimError) {
    throw new Error(`Failed to lock extraction for confirmation: ${claimError.message}`);
  }

  if (!claimedExtraction) {
    throw new ExtractionStateError(
      "This extraction has already been confirmed as a verified bill.",
    );
  }

  const { data: billRow, error: billError } = await input.supabase
    .from("bills")
    .insert({
      user_id: input.userId,
      provider_name: valid.provider_name,
      billing_period_start: valid.billing_period_start,
      billing_period_end: valid.billing_period_end,
      units_consumed_kwh: valid.units_consumed_kwh,
      total_amount: valid.total_amount,
      currency: valid.currency,
      previous_meter_reading: valid.previous_meter_reading,
      current_meter_reading: valid.current_meter_reading,
      due_date: valid.due_date,
      source_type: "upload",
      verification_status: "verified",
      source_file_path: existing.file_path,
      notes: valid.notes,
    })
    .select("*")
    .single();

  if (billError || !billRow) {
    await input.supabase
      .from("bill_extractions")
      .update({ status: existing.status })
      .eq("id", existing.id)
      .eq("user_id", input.userId);
    throw new Error(
      `Failed to save verified bill: ${billError?.message ?? "unknown error"}`,
    );
  }

  const { data: updatedExtraction, error: updateError } = await input.supabase
    .from("bill_extractions")
    .update({
      bill_id: billRow.id,
    })
    .eq("id", existing.id)
    .eq("user_id", input.userId)
    .select("*")
    .single();

  if (updateError || !updatedExtraction) {
    throw new Error(
      `Bill created, but failed to mark extraction confirmed: ${updateError?.message ?? "unknown error"}`,
    );
  }

  await safeRecomputeAnomaliesOnBillChange(input.supabase, input.userId);

  const normalizedBill: BillRow = {
    ...billRow,
    units_consumed_kwh: toFiniteNumber(billRow.units_consumed_kwh),
    total_amount: toFiniteNumber(billRow.total_amount),
    previous_meter_reading:
      billRow.previous_meter_reading === null
        ? null
        : toFiniteNumber(billRow.previous_meter_reading),
    current_meter_reading:
      billRow.current_meter_reading === null
        ? null
        : toFiniteNumber(billRow.current_meter_reading),
  };

  return {
    bill: normalizedBill,
    extraction: normalizeExtractionRow(updatedExtraction),
    warnings,
  };
}

export async function discardExtraction(
  supabase: SupabaseClient<Database>,
  userId: string,
  extractionId: string,
): Promise<{ deleted: true; id: string }> {
  const { data: existing, error: fetchError } = await supabase
    .from("bill_extractions")
    .select("id, file_path, status")
    .eq("id", extractionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to load extraction: ${fetchError.message}`);
  }

  if (!existing) {
    throw new ExtractionNotFoundError();
  }

  if (existing.status === "confirmed") {
    throw new ExtractionStateError(
      "Cannot discard an already confirmed extraction.",
    );
  }

  const { error: deleteError } = await supabase
    .from("bill_extractions")
    .delete()
    .eq("id", existing.id)
    .eq("user_id", userId);

  if (deleteError) {
    throw new Error(`Failed to discard extraction: ${deleteError.message}`);
  }

  await supabase.storage
    .from(BILL_DOCUMENTS_BUCKET)
    .remove([existing.file_path]);

  return { deleted: true, id: existing.id };
}
