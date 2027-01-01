import { session } from "@/lib/supabase/client";
import { chatStore } from "./chat-store";
import {
  addMemberAction,
  disableMemberAction,
  resetCodeAction,
} from "./team-actions";

async function withToken(run: (token: string) => Promise<{ error?: string }>) {
  const token = session()?.token;
  if (!token) throw new Error("Not signed in");
  // a thrown server error carries no detail worth showing
  const { error } = await run(token).catch(() => ({
    error: "Nahi ho paya. Dobara try karo.",
  }));
  if (error) throw new Error(error);
  // it is done, even if the list cannot be loaded right now
  await chatStore.refresh().catch(chatStore.catchUp);
}

export const addMember = (input: { name: string; id: string; code: string }) =>
  withToken((t) => addMemberAction(t, input));
export const resetCode = (userId: string, code: string) =>
  withToken((t) => resetCodeAction(t, userId, code));
export const disableMember = (userId: string) =>
  withToken((t) => disableMemberAction(t, userId));
