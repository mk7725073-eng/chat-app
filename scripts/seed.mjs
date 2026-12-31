/*
  Creates the first admin, and optionally a demo team with sample chats.
  Codes are never stored in the repo; pass them in the environment:

    SEED_ADMIN_CODE='...' SEED_DEMO=1 npm run seed

  SEED_DEMO=1 adds three members, each with its own random code, printed once.
  Without it only the admin is created. Every account is asked to change its
  code on first sign-in.
*/
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const adminCode = process.env.SEED_ADMIN_CODE;
const demo = process.env.SEED_DEMO === "1";

function fail(message) {
  console.error(message);
  process.exit(1);
}
if (!url || !key)
  fail(
    "NEXT_PUBLIC_SUPABASE_URL aur SUPABASE_SECRET_KEY .env.local mein daalo.",
  );
if (!adminCode || adminCode.length < 8)
  fail("SEED_ADMIN_CODE do (kam se kam 8 characters).");

const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const check = ({ data, error }) => (error ? fail(error.message) : data);

if (check(await db.from("profiles").select("id").limit(1)).length) {
  fail("Members pehle se hain; seed sirf khali database par chalta hai.");
}

async function addUser(uname, name, role, password) {
  const { id } = check(
    await db
      .from("profiles")
      .insert({ uname, name, role })
      .select("id")
      .single(),
  );
  check(await db.rpc("set_code", { p_user: id, p_code: password }));
  return id;
}

const admin = await addUser("admin", "Admin", "admin", adminCode);

if (demo) {
  async function member(uname, name) {
    const code = randomBytes(6).toString("base64url");
    const id = await addUser(uname, name, "member", code);
    console.log(`${uname}: ${code}`);
    return id;
  }
  const rahul = await member("rahul", "Rahul Verma");
  const priya = await member("priya", "Priya Shah");
  const karan = await member("karan", "Karan Mehta");

  const HOUR = 3600e3;
  const at = (hoursAgo) => new Date(Date.now() - hoursAgo * HOUR).toISOString();

  async function chat(row, members, messages) {
    const { id } = check(
      await db.from("chats").insert(row).select("id").single(),
    );
    check(
      await db
        .from("chat_members")
        .insert(members.map((user_id) => ({ chat_id: id, user_id }))),
    );
    check(
      await db.from("messages").insert(
        messages.map(([sender_id, text, ago]) => ({
          chat_id: id,
          sender_id,
          text,
          created_at: at(ago),
        })),
      ),
    );
  }
  const dm = (a, b) => ({
    type: "dm",
    created_by: a,
    dm_key: [a, b].sort().join(":"),
  });
  const group = (name) => ({ type: "group", name, created_by: admin });

  await chat(
    group("Team Discussion"),
    [admin, rahul, priya, karan],
    [
      [null, 'Admin ne group "Team Discussion" banaya', 26],
      [
        admin,
        "Good morning team 🙏 Aaj ka production target 40 pieces hai",
        25,
      ],
      [
        rahul,
        "Casting batch ready hai, polishing ke liye bhej raha hoon",
        24.5,
      ],
      [priya, "Bulk order wale client ne 2 design change bole hain", 3],
      [karan, "Main dekh leta hoon, shaam tak update deta hoon 👍", 2.5],
    ],
  );
  await chat(
    group("Design Team"),
    [admin, priya, karan],
    [
      [null, 'Admin ne group "Design Team" banaya', 120],
      [priya, "Naye sketches upload kar diye hain", 30],
      [admin, "Badhiya 👌 Final 3 select karke batao", 29],
      [karan, "Option 2 aur 5 sabse achhe lage", 1],
    ],
  );
  await chat(
    dm(admin, rahul),
    [admin, rahul],
    [
      [rahul, "Sir, kal ka dispatch 11 baje hoga", 27],
      [admin, "Theek hai, packing check kar lena", 26.8],
      [rahul, "Ji, ho gaya ✅", 0.6],
    ],
  );
  await chat(
    dm(priya, karan),
    [priya, karan],
    [
      [priya, "Karan, sample photos bhej do", 48],
      [karan, "Bhej diye", 47],
    ],
  );
}

console.log(demo ? "Admin aur demo team ban gayi." : "Admin ban gaya.");
