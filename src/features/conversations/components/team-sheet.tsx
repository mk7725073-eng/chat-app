import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { tempCode } from "@/features/auth/schemas/auth";
import { cx } from "@/utils/cx";
import { memberSchema } from "../schemas/team";
import { chatStore } from "../services/chat-store";
import { addMember, disableMember, resetCode } from "../services/team-service";
import type { User } from "../types";
import { PersonRow } from "./person";
import { sheetInput, sheetLabel, sheetList, sheetRow } from "./sheets";

const FIELDS = [
  ["name", "Naam (jaise Amit Kumar)", 40],
  ["id", "Player ID (jaise amit)", 24],
  ["code", "Temporary code (kam se kam 6)", 72],
] as const;

const tag = "shrink-0 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold";
const mini =
  "whitespace-nowrap rounded-[14px] border border-[#d9cffb] bg-[#f6f3ff] px-3 py-[5px] text-xs font-medium text-royal-2";
const dangerMini = "border-[#ffc2d0] bg-[#fff3f6] text-[#c0123f]";

/** It appears at the top, and the list may be scrolled down. */
const intoView = (el: HTMLElement | null) =>
  el?.scrollIntoView({ block: "nearest" });

function status(u: User) {
  if (!u.active) return ["Disabled", "bg-[#ffe3ea] text-[#c0123f]"];
  return u.mustChange
    ? ["Naya", "bg-[#fff1c9] text-[#8a5a0c]"]
    : ["Active", "bg-[#e3f8ea] text-[#1f8a4a]"];
}

export function TeamSheet({
  say,
  onData,
}: {
  say: (message: string) => void;
  /** Opens backup, import and reset; without it there is no button for them. */
  onData?: () => void;
}) {
  const [created, setCreated] = useState<null | {
    name: string;
    id: string;
    code: string;
  }>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [newCode, setNewCode] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(memberSchema),
    defaultValues: { name: "", id: "", code: "" },
  });
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(null), 3000);
    return () => clearTimeout(timer);
  }, [confirming]);
  if (chatStore.me()?.role !== "admin") return null;

  const add = form.handleSubmit(async (v) => {
    setCreated(null);
    try {
      await addMember(v);
      setCreated(v);
      form.reset();
    } catch (e) {
      form.setError("code", {
        message: e instanceof Error ? e.message : "Nahi bana",
      });
    }
  });
  const reset = async ({ id, active }: User) => {
    if (!tempCode.safeParse(newCode).success) return say("Code kam se kam 6");
    try {
      await resetCode(id, newCode);
      say(`✅ ${active ? "" : "Enable ho gaya. "}Naya code: ${newCode}`);
      setEditing(null);
      setNewCode("");
    } catch (e) {
      say(e instanceof Error ? e.message : "Code reset nahi hua");
    }
  };
  const disable = async (id: string) => {
    if (confirming !== id) return setConfirming(id);
    setConfirming(null);
    try {
      await disableMember(id);
      say("Member disable ho gaya");
    } catch (e) {
      say(e instanceof Error ? e.message : "Disable nahi hua");
    }
  };

  const all = chatStore.users();
  const errors = form.formState.errors;
  return (
    <>
      {onData && (
        <button
          type="button"
          ref={intoView}
          onClick={onData}
          className="mb-3.5 flex w-full scroll-mt-3.5 items-center gap-3 rounded-[14px] bg-[#f4f0ff] px-3.5 py-3 text-[14.5px] font-semibold text-royal-2"
        >
          <span aria-hidden className="text-lg">
            🗂️
          </span>
          Backup, import aur reset
        </button>
      )}
      <form
        onSubmit={add}
        noValidate
        className="rounded-2xl border border-[#ece6ff] bg-[#faf8ff] p-3.5"
      >
        <div className={cx(sheetLabel, "mt-0")}>Naya member jodo</div>
        {FIELDS.map(([name, hint, max]) => (
          <Controller
            key={name}
            control={form.control}
            name={name}
            render={({ field }) => (
              <input
                {...field}
                aria-label={hint}
                placeholder={hint}
                maxLength={max}
                autoComplete="off"
                autoCapitalize={name === "name" ? undefined : "off"}
                className={sheetInput}
              />
            )}
          />
        ))}
        <div
          role="alert"
          className="mx-0.5 my-1 min-h-4 text-[12.5px] text-[#c0123f]"
        >
          {errors.name?.message ?? errors.id?.message ?? errors.code?.message}
        </div>
        <button
          type="submit"
          className="btn btn-gold mt-1.5 w-full"
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? "Ban raha hai..." : "Member banao"}
        </button>
        {created && (
          <p
            data-testid="created"
            className="mt-2 rounded-[10px] bg-[#e9f9ef] px-3 py-2.5 text-[13px] leading-relaxed text-[#1f5a35]"
          >
            ✅ <b>{created.name}</b> ban gaya.
            <br />
            Player ID: <b>{created.id}</b> · Code: <b>{created.code}</b>
            <br />
            <small>
              Ye member ko do. Pehli login par wo apna code badlega.
            </small>
          </p>
        )}
      </form>
      <div className={sheetLabel}>Sab members ({all.length})</div>
      <div className={sheetList}>
        {all.map((u) => {
          const [label, tone] = status(u);
          return (
            <div
              key={u.id}
              data-member={u.uname}
              className={cx(sheetRow, "flex-col items-stretch")}
            >
              <div className="flex items-center gap-3">
                <PersonRow user={u}>
                  <span className={cx(tag, tone)}>{label}</span>
                </PersonRow>
              </div>
              {u.id !== chatStore.myId() && (
                <>
                  <div className="ml-12 flex gap-1.5">
                    <button
                      type="button"
                      className={mini}
                      onClick={() => {
                        setEditing(editing === u.id ? null : u.id);
                        setNewCode("");
                      }}
                    >
                      {u.active ? "Code reset" : "Enable + naya code"}
                    </button>
                    {u.active && (
                      <button
                        type="button"
                        className={cx(mini, dangerMini)}
                        onClick={() => disable(u.id)}
                      >
                        {confirming === u.id ? "Pakka?" : "Disable"}
                      </button>
                    )}
                  </div>
                  {editing === u.id && (
                    <div className="ml-12 flex gap-1.5">
                      <input
                        aria-label="Naya temporary code"
                        placeholder="Naya temporary code"
                        // biome-ignore lint/a11y/noAutofocus: opened by the button right above
                        autoFocus
                        autoComplete="off"
                        maxLength={72}
                        className={cx(sheetInput, "mb-0")}
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value)}
                      />
                      <button
                        type="button"
                        className={mini}
                        onClick={() => reset(u)}
                      >
                        Save
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
