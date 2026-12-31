import { z } from "zod";
import { playerId, tempCode } from "@/features/auth/schemas/auth";

export const memberName = z.string().trim().min(1, "Naam likho").max(40);
export const memberSchema = z.object({
  name: memberName,
  id: playerId,
  code: tempCode,
});
export const groupSchema = z.object({
  name: z.string().trim().min(1, "Group ka naam likho").max(40),
  members: z.array(z.string()).min(1, "Kam se kam ek member chuno"),
});
