import { z } from "zod";

export const assistantChatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Enter a question for the assistant.")
    .max(1000, "Question must be 1,000 characters or fewer."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .max(12)
    .optional(),
});

export const assistantStructuredResponseSchema = z.object({
  answer: z.string().trim().min(1).max(6000),
  caveats: z
    .array(z.string().trim().min(1).max(300))
    .max(5)
    .optional()
    .default([]),
  referenced_periods: z
    .array(z.string().trim().min(1).max(80))
    .max(10)
    .optional()
    .default([]),
});

export type AssistantChatRequest = z.infer<typeof assistantChatRequestSchema>;
export type AssistantStructuredResponse = z.infer<
  typeof assistantStructuredResponseSchema
>;
