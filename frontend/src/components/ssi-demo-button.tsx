"use client";

import { useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

export default function SsiDemoButton({ children, className, label }: {
  children: ReactNode; className?: string; label?: string;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function open() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/auth/ssi-demo", { method: "POST" });
      window.location.assign("/app/leads");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the SSI demo. Try again.");
      pending.current = false;
      setBusy(false);
    }
  }
  return <>
    <button type="button" className={className} aria-label={label} disabled={busy} onClick={open}>
      {busy ? "Opening SSI workspace…" : children}
    </button>
    {error && <p role="alert">{error}</p>}
  </>;
}
