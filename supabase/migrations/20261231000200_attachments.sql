-- Files in chat, and "delete for everyone".
-- The browser gets no storage policy and no insert grant on the file columns:
-- server actions check membership and hand out short-lived signed URLs. With a
-- grant, a member could point a message at another chat's file and open it.

insert into storage.buckets (id, name, public)
  values ('chat-files', 'chat-files', false);

alter table public.messages
  add column file_path text unique, -- <chat id>/<sender id>/<random id> in chat-files
  add column file_name text check (char_length(file_name) between 1 and 200),
  add column file_type text check (char_length(file_type) between 1 and 150),
  add column file_size bigint check (file_size > 0),
  add column deleted_at timestamptz,
  drop constraint messages_text_check,
  add constraint messages_text_check check (
    char_length(text) <= 4000
    and (char_length(trim(text)) > 0 or file_path is not null or deleted_at is not null)
  ),
  add constraint messages_file_check check (
    num_nulls(file_path, file_name, file_type, file_size) in (0, 4)
    and (file_path is null or starts_with(file_path, chat_id::text || '/'))
  ),
  -- a deleted message keeps its place in the chat, never its content
  add constraint messages_deleted_check check (
    deleted_at is null or (text = '' and file_path is null)
  );
