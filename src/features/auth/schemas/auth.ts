import { z } from "zod";

export const playerId = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,24}$/, "Player ID: 3-24 letters/numbers (space nahi)");

/** A temporary code set by the admin. */
export const tempCode = z
  .string()
  .min(6, "Code kam se kam 6 characters")
  .max(72);
/** A code the member chooses. */
export const ownCode = z.string().min(8, "Kam se kam 8 characters").max(72);

export const loginSchema = z.object({
  id: z.string().trim().min(1, "Player ID likho").max(24),
  code: z.string().min(1, "Code daalo").max(72),
});

export const changeCodeSchema = z
  .object({
    current: z.string().max(72),
    code: ownCode,
    confirm: z.string(),
  })
  .refine((v) => v.code === v.confirm, {
    path: ["confirm"],
    message: "Dono code match nahi hue",
  });
