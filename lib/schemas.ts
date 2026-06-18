import { z } from "zod";

export const teamSchema = z.object({
  name: z.string().trim().min(1, "Team name is required").max(60),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Use a hex color"),
  maxMembers: z.coerce.number().int().min(1).max(500),
  sessionId: z.coerce.number().int().positive().optional(),
});

export const participantSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required").max(120),
  avatarUrl: z
    .string()
    .trim()
    .url("Use a valid URL")
    .optional()
    .or(z.literal("")),
  sessionId: z.coerce.number().int().positive().optional(),
});

export const participantImportSchema = z.object({
  participants: z
    .array(participantSchema.omit({ sessionId: true }))
    .min(1)
    .max(2000),
  sessionId: z.coerce.number().int().positive().optional(),
});

export const sessionSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const idSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const assignmentSchema = z.object({
  teamId: z.coerce.number().int().positive(),
  sessionId: z.coerce.number().int().positive().optional(),
});
