"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Lock, LogIn, Mail, UserRound, UserPlus } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

import { BrandMark } from "@/components/BrandMark";
import { useAuth } from "@/context/AuthContext";
import { apiJson } from "@/lib/clientApi";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AuthCard() {
  const router = useRouter();
  const { login, register, loading, profile } = useAuth();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [developmentResetUrl, setDevelopmentResetUrl] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !profile) {
      return;
    }

    if (profile.status !== "active") {
      router.replace("/dashboard");
      return;
    }

    router.replace(profile.role === "admin" ? "/admin" : "/dashboard");
  }, [loading, profile, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setDevelopmentResetUrl(null);
    setSubmitting(true);

    try {
      if (mode === "forgot") {
        const response = await apiJson<{
          message: string;
          developmentResetUrl?: string;
        }>("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email })
        });
        setMessage(response.message);
        setDevelopmentResetUrl(response.developmentResetUrl ?? null);
      } else if (mode === "register") {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>
      <section className="mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_440px] lg:px-8">
        <div className="max-w-2xl">
          <BrandMark size="lg" className="mb-8 shadow-emerald-950/50" />
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-300">
            Faraga Fitness
          </p>
          <h1 className="mt-4 text-4xl font-black leading-tight text-white sm:text-6xl">
            Precision meals for serious daily progress.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
            Coach-controlled meal plans, live macro totals, and client dashboards built for
            quick checks at home, in the kitchen, or after training.
          </p>
          <div className="mt-8 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
            {["Protein", "Carbs", "Fats", "Calories"].map((metric) => (
              <div key={metric} className="rounded-lg border border-slate-800 bg-slate-900 p-4">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
                  Macro
                </p>
                <p className="mt-2 text-sm font-black text-slate-100">{metric}</p>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slate-800 bg-slate-900/90 p-5 shadow-glow sm:p-6"
        >
          {mode === "forgot" ? (
            <div className="mb-6 border-b border-slate-800 pb-5">
              <button
                type="button"
                onClick={() => setMode("login")}
                className="inline-flex items-center gap-2 text-sm font-bold text-slate-400 transition hover:text-emerald-300"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Back to login
              </button>
              <h2 className="mt-4 text-2xl font-black text-white">Reset your password</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Enter your account email and we will send a secure reset link.
              </p>
            </div>
          ) : (
            <div className="mb-6 flex rounded-md border border-slate-800 bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`flex-1 rounded px-3 py-2 text-sm font-bold transition ${
                  mode === "login"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`flex-1 rounded px-3 py-2 text-sm font-bold transition ${
                  mode === "register"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Register
              </button>
            </div>
          )}

          {mode === "register" ? (
            <label className="mb-4 block">
              <span className="mb-2 block text-sm font-semibold text-slate-300">Name</span>
              <span className="flex items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
                <UserRound className="h-4 w-4 text-slate-500" aria-hidden />
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                  placeholder="John Doe"
                />
              </span>
            </label>
          ) : null}

          <label className="mb-4 block">
            <span className="mb-2 block text-sm font-semibold text-slate-300">Email</span>
            <span className="flex items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
              <Mail className="h-4 w-4 text-slate-500" aria-hidden />
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                placeholder="you@email.com"
              />
            </span>
          </label>

          {mode !== "forgot" ? (
            <label className="mb-3 block">
              <span className="mb-2 block text-sm font-semibold text-slate-300">Password</span>
              <span className="flex items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
                <Lock className="h-4 w-4 text-slate-500" aria-hidden />
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={mode === "register" ? 8 : 1}
                  type="password"
                  className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                  placeholder={mode === "register" ? "Minimum 8 characters" : "Your password"}
                />
              </span>
            </label>
          ) : null}

          {mode === "login" ? (
            <button
              type="button"
              onClick={() => setMode("forgot")}
              className="mb-5 text-sm font-bold text-emerald-300 transition hover:text-emerald-200"
            >
              Forgot password?
            </button>
          ) : (
            <div className="mb-5" />
          )}

          {error ? (
            <p className="mb-4 rounded-md border border-rose-400/40 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
              {error}
            </p>
          ) : null}

          {message ? (
            <div className="mb-4 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-3 py-3 text-sm text-emerald-200">
              <p>{message}</p>
              {developmentResetUrl ? (
                <a
                  href={developmentResetUrl}
                  className="mt-2 inline-flex font-black underline underline-offset-4"
                >
                  Open local reset link
                </a>
              ) : null}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-3 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {mode === "forgot" ? (
              <KeyRound className="h-4 w-4" aria-hidden />
            ) : mode === "register" ? (
              <UserPlus className="h-4 w-4" aria-hidden />
            ) : (
              <LogIn className="h-4 w-4" aria-hidden />
            )}
            {submitting
              ? "Working"
              : mode === "forgot"
                ? "Send Reset Link"
                : mode === "register"
                  ? "Create Account"
                  : "Login"}
          </button>
        </form>
      </section>
    </main>
  );
}
