export const hm = (ts: number) => new Date(ts).toTimeString().slice(0, 5);

export function formatTime(ts: number, now = Date.now()) {
  const d = new Date(ts);
  const day = d.toDateString();
  if (day === new Date(now).toDateString()) return hm(ts);
  if (day === new Date(now - 864e5).toDateString()) return "Yesterday";
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
}

export function dayLabel(ts: number, now = Date.now()) {
  return new Date(ts).toDateString() === new Date(now).toDateString()
    ? "Today"
    : formatTime(ts, now);
}
