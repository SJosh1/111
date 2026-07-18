"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) throw new Error("Wrong password.");
      router.replace(params.get("from") || "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-16 max-w-xs text-center">
      <h1 className="text-2xl font-bold">Drobe</h1>
      <p className="mt-1 text-sm text-black/55">Enter your password</p>
      <input
        type="password"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mt-5 w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-center focus:border-ink focus:outline-none"
      />
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
      <button
        type="submit"
        disabled={busy || !password}
        className="mt-3 w-full rounded-lg bg-ink px-4 py-2.5 font-medium text-paper disabled:opacity-50"
      >
        {busy ? "…" : "Unlock"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
