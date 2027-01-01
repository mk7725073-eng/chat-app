import { chatStore } from "@/features/conversations/services/chat-store";
import { sleep } from "@/lib/random";
import { supabase } from "@/lib/supabase/client";

const RETRY_MS = 1000;

/**
 * Posts a text. Sending the same `id` again never posts it twice, so an unclear
 * failure is tried once more here, and can be tried again later.
 */
export async function sendMessage(message: {
  id: string;
  chatId: string;
  text: string;
  replyTo?: string;
}) {
  // the sender stays the same, whoever signs in on this page before the second try
  const row = {
    id: message.id,
    chat_id: message.chatId,
    sender_id: chatStore.myId(),
    text: message.text,
    reply_to: message.replyTo ?? null,
  };
  let error = await post(row);
  if (error && !error.code) {
    await sleep(RETRY_MS);
    error = await post(row);
  }
  if (error) throw error;
}

/** An error without a code did not come from the database: the text may be saved. */
async function post(row: { id: string }) {
  const { data, error } = await supabase()
    .from("messages")
    .insert(row)
    .select()
    .single();
  if (!error) chatStore.addMessage(data);
  // 23505: an earlier try did arrive, and only its answer got lost
  else if (error.code === "23505") chatStore.catchUp();
  else return error;
  return null;
}

/** Marks a chat read, only if it has unread messages. */
export async function markRead(chatId: string) {
  const last = chatStore.messages(chatId).at(-1);
  if (!last || !chatStore.unreadIn(chatId)) return;
  const { error } = await supabase().rpc("mark_read", { target: chatId });
  if (!error) chatStore.readUpTo(last);
}
