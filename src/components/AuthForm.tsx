"use client";

import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { clearSavedCache } from "@/lib/queries";
import { ErrorNote } from "./ui";

export default function AuthForm({ mode }: { mode: "login" | "setup" }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ hasUsers: boolean }>("/api/auth/status")
      .then((d) => {
        if (mode === "login" && !d.hasUsers) window.location.replace("/setup");
        if (mode === "setup" && d.hasUsers) window.location.replace("/login");
      })
      .catch(() => {});
  }, [mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api(mode === "login" ? "/api/auth/login" : "/api/auth/setup", {
        method: "POST",
        body: mode === "login" ? { email, password } : { name, email, password },
      });
      clearSavedCache(); // never show the previous person's cached data
      window.location.href = "/";
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2">
          <Image src={BRAND.logo} alt={BRAND.name} unoptimized width={170} height={72} className="h-14 w-auto" priority />
          <div className="text-xs font-medium tracking-wider text-ink-soft uppercase">{BRAND.tagline}</div>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          <div>
            <h1 className="text-lg font-semibold">{mode === "login" ? "Sign in" : "Create the admin account"}</h1>
            {mode === "setup" && <p className="mt-1 text-sm text-ink-soft">First-time setup. You can add your team after this.</p>}
          </div>
          {mode === "setup" && (
            <div>
              <label className="label" htmlFor="name">Your name</label>
              <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={mode === "login"} autoComplete="email" />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "setup" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "setup" && <p className="mt-1 text-xs text-ink-soft">At least 8 characters.</p>}
          </div>
          <ErrorNote message={error} />
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
