"use client";

import dynamic from "next/dynamic";

/* Everything lives in localStorage and canvas, so the app renders in the browser only. */
const App = dynamic(() => import("./app").then((m) => m.App), { ssr: false });

export function ClientApp() {
  return <App />;
}
