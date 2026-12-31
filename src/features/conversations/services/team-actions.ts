"use server";

import { z } from "zod";
import { playerId, tempCode } from "@/features/auth/schemas/auth";
import { requireUser } from "@/lib/supabase/admin";
import { memberName } from "../schemas/team";

type Outcome = { error?: string };

export async function addMemberAction(
  token: string,
  input: { name: string; id: string; code: string },
): Promise<Outcome> {
  const { admin } = await requireUser(token, "admin");
  const name = memberName.parse(input.name);
  const uname = playerId.parse(input.id);
  const code = tempCode.parse(input.code);
  const created = await admin
    .from("profiles")
    .insert({ uname, name })
    .select("id")
    .single();
  if (created.error)
    return {
      error:
        created.error.code === "23505"
          ? "Ye Player ID pehle se hai"
          : "Nahi bana",
    };
  const saved = await admin.rpc("set_code", {
    p_user: created.data.id,
    p_code: code,
  });
  if (saved.error) {
    await admin.from("profiles").delete().eq("id", created.data.id);
    return { error: "Nahi bana" };
  }
  return {};
}

export async function resetCodeAction(
  token: string,
  userId: string,
  code: string,
): Promise<Outcome> {
  const { admin, id } = await requireUser(token, "admin");
  const target = z.uuid().parse(userId);
  if (target === id) return { error: "Apna code settings se badlo" };
  // also signs the member out wherever they are
  const reset = await admin.rpc("reset_code", {
    p_user: target,
    p_code: tempCode.parse(code),
  });
  return reset.error ? { error: "Code reset nahi hua" } : {};
}

export async function disableMemberAction(
  token: string,
  userId: string,
): Promise<Outcome> {
  const { admin, id } = await requireUser(token, "admin");
  const target = z.uuid().parse(userId);
  if (target === id) return { error: "Not allowed" };
  // cuts off data access at once; check_code refuses inactive members
  const update = await admin
    .from("profiles")
    .update({ active: false })
    .eq("id", target);
  if (!update.error)
    await admin.from("sessions").delete().eq("user_id", target);
  return update.error ? { error: "Disable nahi hua" } : {};
}
