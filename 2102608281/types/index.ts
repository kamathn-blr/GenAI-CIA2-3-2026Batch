export type PaperStatus = "uploaded" | "extracting" | "embedding" | "indexing" | "completed" | "failed";
export interface Paper { id: string; title: string; file_name: string; file_size: number; status: PaperStatus; created_at: string; page_count: number | null; error_message?: string | null; }
export interface Citation { paper_id: string; title: string; page: number; excerpt: string; chunk_id: string; }
export interface ChatMessage { id: string; role: "user" | "assistant"; content: string; citations?: Citation[]; created_at: string; }
export interface Conversation { id: string; title: string; updated_at: string; }
