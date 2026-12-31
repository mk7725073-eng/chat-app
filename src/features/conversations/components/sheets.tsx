import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { cx } from "@/utils/cx";
import { groupSchema } from "../schemas/team";
import { chatStore } from "../services/chat-store";
import type { Chat, User } from "../types";
import { PersonRow } from "./person";

export const sheetLabel =
  "mx-0.5 mt-4 mb-2 text-xs font-semibold uppercase tracking-[.8px] text-royal";
export const sheetList =
  "flex flex-col overflow-hidden rounded-[14px] border border-[#eee]";
export const sheetRow =
  "flex w-full items-center gap-3 border-b border-[#f0f0f0] bg-white px-3 py-2.5 text-left text-ink last:border-b-0";
export const sheetInput =
  "mb-2 w-full rounded-xl border border-[#ddd] bg-white px-3.5 py-[11px] text-[16px] text-ink outline-none focus:border-royal focus:ring-4 focus:ring-royal/15";

const others = () =>
  chatStore.users().filter((u) => u.active && u.id !== chatStore.myId());

export function NewChatSheet({
  onGroup,
  onPick,
}: {
  onGroup: () => void;
  onPick: (userId: string) => void;
}) {
  const people = others();
  return (
    <>
      <button
        type="button"
        onClick={onGroup}
        className="flex w-full items-center gap-3 rounded-[14px] bg-[#f4f0ff] px-3.5 py-3 text-[14.5px] font-semibold text-royal-2"
      >
        <span
          aria-hidden
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-royal text-lg"
        >
          👥
        </span>
        Naya group banao
      </button>
      <div className={sheetLabel}>Team members</div>
      <div className={sheetList}>
        {people.map((u) => (
          <button
            type="button"
            key={u.id}
            data-person={u.uname}
            className={cx(sheetRow, "hover:bg-[#faf8ff]")}
            onClick={() => onPick(u.id)}
          >
            <PersonRow user={u} />
          </button>
        ))}
        {!people.length && (
          <div className="p-6 text-center text-[13px] text-muted">
            Abhi koi member nahi. Admin 👥 se member jode.
          </div>
        )}
      </div>
    </>
  );
}

function PickList({
  users,
  value,
  onChange,
}: {
  users: User[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className={sheetList}>
      {users.map((u) => (
        <label
          key={u.id}
          data-person={u.uname}
          className={cx(sheetRow, "cursor-pointer hover:bg-[#faf8ff]")}
        >
          <PersonRow user={u}>
            <input
              type="checkbox"
              aria-label={u.name}
              className="h-5 w-5 shrink-0 accent-royal"
              checked={value.includes(u.id)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...value, u.id]
                    : value.filter((x) => x !== u.id),
                )
              }
            />
          </PersonRow>
        </label>
      ))}
    </div>
  );
}

export function NewGroupSheet({
  onCreate,
}: {
  onCreate: (name: string, ids: string[]) => Promise<void>;
}) {
  const form = useForm({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: "", members: [] as string[] },
  });
  const submit = form.handleSubmit(async (v) => {
    try {
      await onCreate(v.name, v.members);
    } catch {
      form.setError("members", { message: "Group nahi bana" });
    }
  });
  const errors = form.formState.errors;
  return (
    <form onSubmit={submit} noValidate>
      <Controller
        control={form.control}
        name="name"
        render={({ field }) => (
          <input
            {...field}
            aria-label="Group ka naam"
            placeholder="Group ka naam"
            maxLength={40}
            autoComplete="off"
            className={sheetInput}
          />
        )}
      />
      <div className={sheetLabel}>Members chuno</div>
      <Controller
        control={form.control}
        name="members"
        render={({ field }) => (
          <PickList
            users={others()}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <div
        role="alert"
        className="mx-0.5 my-1 min-h-4 text-[12.5px] text-[#c0123f]"
      >
        {errors.name?.message ?? errors.members?.message}
      </div>
      <button
        type="submit"
        className="btn btn-gold mt-1.5 w-full"
        disabled={form.formState.isSubmitting}
      >
        Group banao
      </button>
    </form>
  );
}

export function GroupInfoSheet({
  chat,
  onAdd,
}: {
  chat: Chat;
  onAdd: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const members = Object.keys(chat.members)
    .map((id) => chatStore.user(id))
    .filter((u): u is User => !!u);
  const rest = others().filter((u) => !(u.id in chat.members));
  return (
    <>
      <div className={sheetLabel}>{members.length} members</div>
      <div className={sheetList}>
        {members.map((u) => (
          <div key={u.id} className={sheetRow}>
            <PersonRow user={u}>
              {u.id === chat.createdBy && (
                <span className="shrink-0 rounded-lg bg-[#fff1c9] px-2 py-0.5 text-[10.5px] font-semibold text-[#8a5a0c]">
                  Creator
                </span>
              )}
            </PersonRow>
          </div>
        ))}
      </div>
      {rest.length > 0 && (
        <>
          <div className={sheetLabel}>Member jodo</div>
          <PickList users={rest} value={selected} onChange={setSelected} />
          <button
            type="button"
            className="btn btn-gold mt-3 w-full"
            onClick={() => selected.length && onAdd(selected)}
          >
            Add
          </button>
        </>
      )}
    </>
  );
}
