import { removeMembers } from "./team";

/** Before a run: what a crashed one left behind. Another run may be going on now. */
export default async function sweep() {
  const left = await removeMembers("zztest-", 30);
  if (left) console.log(`Removed ${left} left-over test members`);
}
