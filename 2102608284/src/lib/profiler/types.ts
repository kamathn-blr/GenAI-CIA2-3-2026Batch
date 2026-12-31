export type InferredDataType =
  | "integer"
  | "float"
  | "boolean"
  | "date"
  | "email"
  | "url"
  | "categorical"
  | "mixed"
  | "text"
  | "empty";

export type SemanticRole =
  | "identifier"
  | "dimension"
  | "metric"
  | "timestamp"
  | "contact"
  | "flag"
  | "free_text"
  | "unknown";

export type PiiSensitivity = "none" | "low" | "medium" | "high";

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  sum: number;
  histogram: { label: string; count: number }[];
}

export interface ValueCount {
  value: string;
  count: number;
  percentage: number;
}

export interface DateStats {
  minDate: string; // ISO YYYY-MM-DD
  maxDate: string; // ISO YYYY-MM-DD
  spanDays: number;
  validCount: number;
}

export interface TypeBreakdownItem {
  type: string;
  count: number;
  percentage: number;
}

export interface ColumnProfile {
  name: string;
  index: number;
  inferredType: InferredDataType;
  typeConfidence: number; // 0..100
  totalValues: number; // rowCount (nonNullCount + missingCount)
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  uniquePct: number;
  duplicateValueCount: number; // nonNullCount - uniqueCount
  duplicateValuePct: number; // % of non-null values that are repeats
  isNullable: boolean;
  isEmpty: boolean;
  isConstant: boolean; // uniqueCount === 1 && nonNullCount > 0
  isMixedType: boolean; // contains 2+ incompatible primitive types
  mixedTypeBreakdown: TypeBreakdownItem[];
  isUniqueKeyCandidate: boolean;
  sampleValues: string[];
  topValues: ValueCount[];
  numericStats: NumericStats | null;
  dateStats: DateStats | null;
  invalidCount: number; // rows that didn't match the dominant inferred type
  invalidExamples: string[];
  minLength: number | null;
  maxLength: number | null;
}

export interface DuplicateRowSample {
  rowNumber: number;
  duplicateOfRow: number;
  values: Record<string, string>;
}

export interface QualityBreakdown {
  overallScore: number; // 0..100
  completenessScore: number; // 0..100 (weight 55%)
  uniquenessScore: number; // 0..100 (weight 25%)
  consistencyScore: number; // 0..100 (weight 20%)
  grade: "A" | "B" | "C" | "D" | "F";
}

export interface DatasetProfile {
  datasetName: string;
  generatedAt: string;
  rowCount: number;
  columnCount: number;
  totalCells: number;
  missingCells: number;
  missingPct: number;
  duplicateRowCount: number;
  duplicateRowPct: number;
  duplicateSamples: DuplicateRowSample[];
  estimatedSizeBytes: number;
  quality: QualityBreakdown;
  typeBreakdown: { type: InferredDataType; count: number }[];
  columns: ColumnProfile[];
  warnings: string[];
}

export type DescriptionSource = "deterministic" | "gemini_ai" | "user_edited";

export interface DataDictionaryEntry {
  columnName: string; // Original CSV column name (measured)
  readableName: string; // Suggested readable field name (inferred / editable)
  dataType: InferredDataType; // Measured/inferred type from values
  nullable: boolean; // Measured fact
  uniqueCount: number; // Measured fact
  missingPct: number; // Measured fact
  sampleValues: string[]; // Measured examples (empty if column is empty)
  constraints: string; // Measured summary string
  description: string; // Inferred description (deterministic, Gemini, or user edited)
  descriptionSource: DescriptionSource; // Distinguishes rule-based vs AI vs user edits
  isIdentifierCandidate: boolean; // Whether column appears to be an identifier
  identifierReason: string; // Why it was/wasn't flagged as an identifier
  validationObservations: string[]; // Measured validation observations list
  semanticRole: SemanticRole;
  piiSensitivity: PiiSensitivity;
  qualityNotes: string;
  businessTags: string[];
  aiEnriched: boolean;
  userEdited: boolean;
}

export interface AnomalyExplanation {
  columnName: string;
  anomaly: string;
  explanation: string;
  suggestedFix: string;
}

export interface DatasetEnrichmentSummary {
  datasetDomain: string;
  datasetSummary: string;
  recommendations: string[];
  anomalyExplanations: AnomalyExplanation[];
  modelUsed: string;
  enrichedAt: string;
}

export interface DataDictionaryDocument {
  datasetName: string;
  generatedAt: string;
  aiEnriched: boolean;
  enrichmentSummary: DatasetEnrichmentSummary | null;
  entries: DataDictionaryEntry[];
}

export interface CsvParseMetadata {
  detectedLineEnding: "CRLF (Windows)" | "LF (Unix/Mac)" | "CR (Classic)" | "Single line";
  delimiter: string;
  hadBom: boolean;
  fileSizeBytes: number;
}

export interface SavedDatasetRecord {
  id: string;
  name: string;
  source: "ui" | "api";
  row_count: number;
  column_count: number;
  quality_score: number;
  missing_cells: number;
  duplicate_rows: number;
  ai_enriched: boolean;
  profile_json: DatasetProfile;
  dictionary_json: DataDictionaryDocument;
  created_at: string;
  updated_at: string;
}
