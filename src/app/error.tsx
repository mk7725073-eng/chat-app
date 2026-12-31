"use client";

import { StatusScreen } from "@/components/brand/status-screen";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <StatusScreen
      title="Something went wrong"
      text="Page load nahi ho paya. Aapki progress is device par safe hai."
    >
      <button type="button" className="btn btn-gold" onClick={reset}>
        Try again
      </button>
    </StatusScreen>
  );
}
