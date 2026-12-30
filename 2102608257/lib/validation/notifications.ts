import { z } from "zod";

export const notificationListQuerySchema = z.object({
  unreadOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const notificationReadUpdateSchema = z.object({
  read: z.boolean(),
});
