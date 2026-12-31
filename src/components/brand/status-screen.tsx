/** Full-page message used by the error and not-found routes. */
export function StatusScreen({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-start justify-center gap-4 p-6">
      <span aria-hidden className="text-5xl">
        🏰
      </span>
      <h1 className="gold-text text-4xl">{title}</h1>
      <p className="text-base opacity-75">{text}</p>
      <div className="mt-2">{children}</div>
    </main>
  );
}
