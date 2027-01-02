/* Made-up members and messages for trying out the chat. Server only. */
import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const NAMES = {
  rahul: "Rahul (test)",
  priya: "Priya (test)",
  karan: "Karan (test)",
  neha: "Neha (test)",
};
type Who = keyof typeof NAMES | "admin" | "system";
/** who, text, hours ago, and which message (by its place in the list) it answers */
type Line = [Who, string, number, number?];

const GROUP: Line[] = [
  ["system", 'Group "Test Team" ban gaya', 76],
  ["rahul", "Good morning sabko 🙏", 75],
  ["priya", "Good morning! Ye ek testing group hai", 74.8],
  ["karan", "Casting batch ready hai, polishing ke liye bhej raha hoon", 50],
  ["neha", "Kitne pieces hain?", 49.5, 3],
  ["karan", "40 pieces, 2 rework mein", 49.2, 4],
  [
    "priya",
    "Aaj ka plan:\n1. Subah 11 baje tak casting ka stock check karna hai\n2. Dopahar mein polishing aur stone setting, pehle bade order wale pieces\n3. Shaam 5 baje quality check, jo piece reject ho uski photo isi group mein daalna\n4. 6 baje packing list final hogi, uske baad koi change nahi hoga\n\nKisi ko dikkat ho to abhi bata do 👍",
    26,
  ],
  ["rahul", "Design yahan dekh lo: https://example.com/designs/ring-42", 25],
  ["neha", "😍😍", 24.9, 7],
  ["rahul", "Kal ki meeting 4 baje hai", 2],
  ["karan", "Ok 👍", 1.5, 9],
];
const WITH_RAHUL: Line[] = [
  ["rahul", "Sir, kal ka dispatch 11 baje hoga", 27],
  ["admin", "Theek hai, packing check kar lena", 26.8],
  ["rahul", "Ji, ho gaya ✅", 0.6],
];
const WITH_PRIYA: Line[] = [
  ["priya", "Client ne 2 design change bole hain", 5],
  ["admin", "Kaunse?", 4.5, 0],
  ["priya", "Ring aur pendant. Shaam tak bhejti hoon", 0.3],
];
const KARAN_NEHA: Line[] = [
  ["karan", "Neha, sample photos bhej do", 30],
  ["neha", "Thodi der mein bhejti hoon", 29],
  ["karan", "Thanks 🙂", 28.8, 1],
];

export interface TestTeam {
  /** the same for all of them, new each time */
  code: string;
  members: { id: string; name: string }[];
}

export async function makeTestTeam(
  db: SupabaseClient,
  admin: string,
): Promise<TestTeam> {
  const code = randomBytes(6).toString("base64url");
  const ids = { admin } as Record<Who, string>;
  const members = Object.entries(NAMES).map(([key, name]) => {
    const id = randomUUID();
    ids[key as Who] = id;
    return { id, uname: `test-${key}`, name, must_change: false };
  });
  const ago = (hours: number) =>
    new Date(Date.now() - hours * 3600_000).toISOString();
  const chat = (
    people: Who[],
    lines: Line[],
    row: { type: "group"; name: string } | { type: "dm" },
  ) => {
    const id = randomUUID();
    const messages = lines.map(() => randomUUID());
    return {
      row: {
        name: null,
        ...row,
        id,
        created_by: ids[people[0]],
        created_at: ago(lines[0][2]),
        dm_key:
          row.type === "dm"
            ? people
                .map((p) => ids[p])
                .sort()
                .join(":")
            : null,
      },
      // read up to an hour ago, so the newest ones show as unread
      members: people.map((p) => ({
        chat_id: id,
        user_id: ids[p],
        last_read_at: ago(1),
      })),
      messages: lines.map(([from, text, hours, answers], i) => ({
        id: messages[i],
        chat_id: id,
        sender_id: from === "system" ? null : ids[from],
        text,
        created_at: ago(hours),
        reply_to: answers === undefined ? null : messages[answers],
      })),
    };
  };
  const chats = [
    chat(["admin", "rahul", "priya", "karan", "neha"], GROUP, {
      type: "group",
      name: "Test Team",
    }),
    chat(["admin", "rahul"], WITH_RAHUL, { type: "dm" }),
    chat(["admin", "priya"], WITH_PRIYA, { type: "dm" }),
    chat(["karan", "neha"], KARAN_NEHA, { type: "dm" }),
  ];

  const insert = async (table: string, rows: object[]) => {
    const { error } = await db.from(table).insert(rows);
    if (error) throw new Error(`${table}: ${error.message}`);
  };
  await insert("profiles", members);
  for (const { id } of members) {
    const { error } = await db.rpc("set_code", { p_user: id, p_code: code });
    if (error) throw new Error(`set_code: ${error.message}`);
  }
  await insert(
    "chats",
    chats.map((c) => c.row),
  );
  await insert(
    "chat_members",
    chats.flatMap((c) => c.members),
  );
  await insert(
    "messages",
    chats.flatMap((c) => c.messages),
  );
  return {
    code,
    members: members.map(({ uname, name }) => ({ id: uname, name })),
  };
}
