/* Fits a backup to what the database holds now. Pure. */
import type { Content, People } from "../schemas/backup";

/**
 * The rows to add. A member with the same Player ID, or a personal chat between the
 * same two people, may have been made again since the backup under a new id: then
 * the backup's rows are moved over to that one.
 */
export function remap(
  backup: Content,
  now: People,
): People & Pick<Content, "messages"> {
  const memberIds = new Set(now.members.map((m) => m.id));
  const byUname = new Map(now.members.map((m) => [m.uname, m.id]));
  const member = new Map(
    backup.members.map((m) => [
      m.id,
      memberIds.has(m.id) ? m.id : (byUname.get(m.uname) ?? m.id),
    ]),
  );
  const toMember = (id: string) => member.get(id) ?? id;
  const toKey = (key: string | null) =>
    key?.split(":").map(toMember).sort().join(":") ?? null;

  const chatIds = new Set(now.chats.map((c) => c.id));
  const byKey = new Map(now.chats.map((c) => [c.dm_key, c.id]));
  const chat = new Map(
    backup.chats.map((c) => {
      const key = toKey(c.dm_key);
      const same = key ? byKey.get(key) : undefined;
      return [c.id, chatIds.has(c.id) ? c.id : (same ?? c.id)];
    }),
  );
  const toChat = (id: string) => chat.get(id) ?? id;

  return {
    members: backup.members.filter(
      (m) => !memberIds.has(m.id) && !byUname.has(m.uname),
    ),
    chats: backup.chats
      .filter((c) => !chatIds.has(toChat(c.id)))
      .map((c) => ({
        ...c,
        dm_key: toKey(c.dm_key),
        created_by: toMember(c.created_by),
      })),
    chatMembers: backup.chatMembers.map((m) => ({
      ...m,
      chat_id: toChat(m.chat_id),
      user_id: toMember(m.user_id),
    })),
    messages: backup.messages.map((m) => {
      const chat_id = toChat(m.chat_id);
      const sender_id = m.sender_id && toMember(m.sender_id);
      return {
        ...m,
        chat_id,
        sender_id,
        file_path:
          m.file_path &&
          `${chat_id}/${sender_id}/${m.file_path.split("/").at(-1)}`,
      };
    }),
  };
}
