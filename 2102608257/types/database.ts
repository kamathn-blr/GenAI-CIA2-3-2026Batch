export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type BillSourceType = "manual" | "upload";
export type BillVerificationStatus = "verified" | "needs_review";
export type BillExtractionStatus =
  | "queued"
  | "parsing"
  | "ai_fallback"
  | "needs_review"
  | "confirmed"
  | "failed";
export type BillUploadMimeType = "application/pdf" | "image/jpeg" | "image/png";
export type AnomalySeverity = "low" | "medium" | "high";
export type AnomalyStatus = "open" | "acknowledged" | "dismissed";
export type AssistantRole = "user" | "assistant";
export type TariffSlabMode = "progressive" | "flat";
export type NotificationEntityType = "anomaly_event" | "bill";
export type AuditActorType = "session" | "api_key" | "system";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          preferred_currency: string;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          preferred_currency?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          preferred_currency?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bills: {
        Row: {
          id: string;
          user_id: string;
          provider_name: string;
          billing_period_start: string;
          billing_period_end: string;
          units_consumed_kwh: number;
          total_amount: number;
          currency: string;
          previous_meter_reading: number | null;
          current_meter_reading: number | null;
          due_date: string | null;
          source_type: BillSourceType;
          verification_status: BillVerificationStatus;
          source_file_path: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider_name: string;
          billing_period_start: string;
          billing_period_end: string;
          units_consumed_kwh: number;
          total_amount: number;
          currency: string;
          previous_meter_reading?: number | null;
          current_meter_reading?: number | null;
          due_date?: string | null;
          source_type?: BillSourceType;
          verification_status?: BillVerificationStatus;
          source_file_path?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider_name?: string;
          billing_period_start?: string;
          billing_period_end?: string;
          units_consumed_kwh?: number;
          total_amount?: number;
          currency?: string;
          previous_meter_reading?: number | null;
          current_meter_reading?: number | null;
          due_date?: string | null;
          source_type?: BillSourceType;
          verification_status?: BillVerificationStatus;
          source_file_path?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bill_extractions: {
        Row: {
          id: string;
          user_id: string;
          bill_id: string | null;
          file_path: string;
          original_filename: string;
          mime_type: BillUploadMimeType;
          file_size_bytes: number;
          status: BillExtractionStatus;
          extracted_payload: Json | null;
          field_confidence: Json | null;
          parser_name: string | null;
          parser_version: string | null;
          safe_error_code: string | null;
          safe_error_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          bill_id?: string | null;
          file_path: string;
          original_filename: string;
          mime_type: BillUploadMimeType;
          file_size_bytes: number;
          status?: BillExtractionStatus;
          extracted_payload?: Json | null;
          field_confidence?: Json | null;
          parser_name?: string | null;
          parser_version?: string | null;
          safe_error_code?: string | null;
          safe_error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          bill_id?: string | null;
          file_path?: string;
          original_filename?: string;
          mime_type?: BillUploadMimeType;
          file_size_bytes?: number;
          status?: BillExtractionStatus;
          extracted_payload?: Json | null;
          field_confidence?: Json | null;
          parser_name?: string | null;
          parser_version?: string | null;
          safe_error_code?: string | null;
          safe_error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      anomaly_events: {
        Row: {
          id: string;
          user_id: string;
          bill_id: string | null;
          metric: string;
          observed_value: number;
          baseline_value: number;
          deviation_percent: number;
          severity: AnomalySeverity;
          rule_id: string;
          algorithm_version: string;
          evidence: Json;
          status: AnomalyStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          bill_id?: string | null;
          metric: string;
          observed_value: number;
          baseline_value: number;
          deviation_percent: number;
          severity: AnomalySeverity;
          rule_id: string;
          algorithm_version: string;
          evidence: Json;
          status?: AnomalyStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          bill_id?: string | null;
          metric?: string;
          observed_value?: number;
          baseline_value?: number;
          deviation_percent?: number;
          severity?: AnomalySeverity;
          rule_id?: string;
          algorithm_version?: string;
          evidence?: Json;
          status?: AnomalyStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      assistant_messages: {
        Row: {
          id: string;
          user_id: string;
          role: AssistantRole;
          content: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role: AssistantRole;
          content: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: AssistantRole;
          content?: string;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      tariff_profiles: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          currency: string;
          fixed_charge: number;
          additional_charge_flat: number;
          additional_charge_percent: number;
          slab_mode: TariffSlabMode;
          effective_from: string | null;
          effective_to: string | null;
          is_default: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          currency: string;
          fixed_charge?: number;
          additional_charge_flat?: number;
          additional_charge_percent?: number;
          slab_mode: TariffSlabMode;
          effective_from?: string | null;
          effective_to?: string | null;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          currency?: string;
          fixed_charge?: number;
          additional_charge_flat?: number;
          additional_charge_percent?: number;
          slab_mode?: TariffSlabMode;
          effective_from?: string | null;
          effective_to?: string | null;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tariff_slabs: {
        Row: {
          id: string;
          tariff_profile_id: string;
          min_kwh: number;
          max_kwh: number | null;
          rate_per_kwh: number;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          tariff_profile_id: string;
          min_kwh: number;
          max_kwh?: number | null;
          rate_per_kwh: number;
          sort_order: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          tariff_profile_id?: string;
          min_kwh?: number;
          max_kwh?: number | null;
          rate_per_kwh?: number;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      forecasts: {
        Row: {
          id: string;
          user_id: string;
          target_period_start: string;
          target_period_end: string;
          target_days: number;
          predicted_kwh: number;
          lower_bound_kwh: number | null;
          upper_bound_kwh: number | null;
          method: string;
          algorithm_version: string;
          input_window_start: string;
          input_window_end: string;
          data_points_used: number;
          limitations: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          target_period_start: string;
          target_period_end: string;
          target_days: number;
          predicted_kwh: number;
          lower_bound_kwh?: number | null;
          upper_bound_kwh?: number | null;
          method: string;
          algorithm_version: string;
          input_window_start: string;
          input_window_end: string;
          data_points_used: number;
          limitations?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          target_period_start?: string;
          target_period_end?: string;
          target_days?: number;
          predicted_kwh?: number;
          lower_bound_kwh?: number | null;
          upper_bound_kwh?: number | null;
          method?: string;
          algorithm_version?: string;
          input_window_start?: string;
          input_window_end?: string;
          data_points_used?: number;
          limitations?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          event_type: string;
          title: string;
          message: string;
          related_entity_type: NotificationEntityType | null;
          related_entity_id: string | null;
          deduplication_key: string;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: string;
          title: string;
          message: string;
          related_entity_type?: NotificationEntityType | null;
          related_entity_id?: string | null;
          deduplication_key: string;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          event_type?: string;
          title?: string;
          message?: string;
          related_entity_type?: NotificationEntityType | null;
          related_entity_id?: string | null;
          deduplication_key?: string;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      api_keys: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          key_prefix: string;
          key_hash: string;
          scopes: string[];
          last_used_at: string | null;
          expires_at: string | null;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          key_prefix: string;
          key_hash: string;
          scopes: string[];
          last_used_at?: string | null;
          expires_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          key_prefix?: string;
          key_hash?: string;
          scopes?: string[];
          last_used_at?: string | null;
          expires_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string;
          actor_type: AuditActorType;
          action: string;
          resource_type: string;
          resource_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          actor_type: AuditActorType;
          action: string;
          resource_type: string;
          resource_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          actor_type?: AuditActorType;
          action?: string;
          resource_type?: string;
          resource_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];
export type BillRow = Database["public"]["Tables"]["bills"]["Row"];
export type BillInsert = Database["public"]["Tables"]["bills"]["Insert"];
export type BillUpdate = Database["public"]["Tables"]["bills"]["Update"];
export type BillExtractionRow =
  Database["public"]["Tables"]["bill_extractions"]["Row"];
export type BillExtractionInsert =
  Database["public"]["Tables"]["bill_extractions"]["Insert"];
export type BillExtractionUpdate =
  Database["public"]["Tables"]["bill_extractions"]["Update"];
export type AnomalyEventRow =
  Database["public"]["Tables"]["anomaly_events"]["Row"];
export type AnomalyEventInsert =
  Database["public"]["Tables"]["anomaly_events"]["Insert"];
export type AnomalyEventUpdate =
  Database["public"]["Tables"]["anomaly_events"]["Update"];
export type AssistantMessageRow =
  Database["public"]["Tables"]["assistant_messages"]["Row"];
export type TariffProfileRow =
  Database["public"]["Tables"]["tariff_profiles"]["Row"];
export type TariffSlabRow =
  Database["public"]["Tables"]["tariff_slabs"]["Row"];
export type ForecastRow = Database["public"]["Tables"]["forecasts"]["Row"];
export type NotificationRow =
  Database["public"]["Tables"]["notifications"]["Row"];
export type ApiKeyRow = Database["public"]["Tables"]["api_keys"]["Row"];
export type AuditLogRow = Database["public"]["Tables"]["audit_logs"]["Row"];
