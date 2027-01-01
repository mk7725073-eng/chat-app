import { chatStore } from "@/features/conversations/services/chat-store";
import { supabase } from "@/lib/supabase/client";

export async function sendMessage(
  chatId: string,
  text: string,
  replyTo?: string,
) {
  const { data, error } = await supabase()
    .from("messages")
    .insert({
      chat_id: chatId,
      sender_id: chatStore.myId(),
      text,
      reply_to: replyTo ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  chatStore.addMessage(data);
}

/** Marks a chat read, only if it has unread messages. */
export async function markRead(chatId: string) {
  const last = chatStore.messages(chatId).at(-1);
  if (!last || !chatStore.unreadIn(chatId)) return;
  const { error } = await supabase().rpc("mark_read", { target: chatId });
  if (!error) chatStore.readUpTo(last);
}
