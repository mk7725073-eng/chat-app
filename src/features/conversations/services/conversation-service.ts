import { supabase } from "@/lib/supabase/client";
import { chatStore } from "./chat-store";

async function call(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw error;
  // it is done; if loading it fails now, the live channel brings it later
  await chatStore.refresh().catch(chatStore.catchUp);
  return data as string;
}

export const openDm = (other: string) => call("open_dm", { other });
export const createGroup = (name: string, ids: string[]) =>
  call("create_group", { group_name: name, member_ids: ids });
export const addMembers = (chatId: string, ids: string[]) =>
  call("add_members", { target: chatId, member_ids: ids });
