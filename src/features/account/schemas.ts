import { z } from "zod";
import { fullNameSchema } from "@/features/auth/schemas";

export const updateProfileSchema = z.object({
  fullName: fullNameSchema,
});
