"use client";

import { useState } from "react";

/** Opens the event in the app, or says where to get it when nothing happens. */
export function OpenApp({ id }: { id: string }) {
  const [noApp, setNoApp] = useState(false);
  return (
    <>
      <button
        className="game-main"
        onClick={() => {
          window.location.href = `padelhunt://event/${id}`;
          setTimeout(() => document.visibilityState === "visible" && setNoApp(true), 1500);
        }}
      >
        Open in PadelHunt
      </button>
      <p className="game-small" role="status" style={{ minHeight: 22, marginTop: 12 }}>
        {noApp ? (
          <>
            Not got the app? <a href="/waitlist">Get PadelHunt</a>
          </>
        ) : null}
      </p>
    </>
  );
}
