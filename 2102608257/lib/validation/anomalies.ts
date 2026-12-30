import { z } from "zod";

export const anomalyListQuerySchema = z.object({
  status: z.enum(["all", "open", "acknowledged", "dismissed"]).default("all"),
  severity: z.enum(["all", "low", "medium", "high"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const anomalyStatusUpdateSchema = z.object({
  status: z.enum(["open", "acknowledged", "dismissed"]),
});

export type AnomalyListQuery = z.infer<typeof anomalyListQuerySchema>;
export type AnomalyStatusUpdateInput = z.infer<typeof anomalyStatusUpdateSchema>;
