"use client";

import { CheckCircle2, KeyRound, Lock } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";

import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiJson } from "@/lib/clientApi";

export function ResetPasswordCard({ email, token }: { email: string; token: string }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email || !token) {
      setError("This reset link is incomplete. Request a new password reset email.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      await apiJson<{ ok: boolean }>("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, token, password })
      });
      setComplete(true);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error ? caughtError.message : "Could not reset your password."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <section className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md items-center">
        <div className="w-full rounded-lg border border-slate-800 bg-slate-900/90 p-5 shadow-glow sm:p-6">
          <BrandMark className="mb-5" />
          {complete ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
                <CheckCircle2 className="h-6 w-6" aria-hidden />
              </div>
              <h1 className="mt-4 text-2xl font-black text-white">Password updated</h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Your old sessions were signed out. You can now log in with the new password.
              </p>
              <Link
                href="/"
                className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
              >
                Return to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="mb-5 border-b border-slate-800 pb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
                  <KeyRound className="h-5 w-5" aria-hidden />
                </div>
                <h1 className="mt-4 text-2xl font-black text-white">Choose a new password</h1>
                <p className="mt-2 break-all text-sm text-slate-400">{email || "Invalid link"}</p>
              </div>

              <PasswordInput
                label="New password"
                value={password}
                onChange={setPassword}
                placeholder="Minimum 8 characters"
              />
              <PasswordInput
                label="Confirm new password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Repeat your new password"
              />

              {error ? (
                <p className="mb-4 rounded-md border border-rose-400/40 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-3 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lock className="h-4 w-4" aria-hidden />
                {submitting ? "Updating" : "Update Password"}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function PasswordInput({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="mb-4 block">
      <span className="mb-2 block text-sm font-semibold text-slate-300">{label}</span>
      <span className="flex items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
        <Lock className="h-4 w-4 text-slate-500" aria-hidden />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
          minLength={8}
          maxLength={128}
          type="password"
          autoComplete="new-password"
          className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
          placeholder={placeholder}
        />
      </span>
    </label>
  );
}
