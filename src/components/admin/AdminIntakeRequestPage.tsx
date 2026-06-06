"use client";

import { FormEvent, useMemo, useState } from "react";
import { ClipboardList, Mail, Send } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useCoachClientRequestsForCoach } from "@/hooks/useCoachInbox";
import { sendCoachClientRequest } from "@/lib/clientData";

export function AdminIntakeRequestPage() {
  const { profile } = useAuth();
  const { connections, loading } = useCoachClientRequestsForCoach(profile?.email);
  const [clientEmail, setClientEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const recentRequests = useMemo(() => connections.slice(0, 6), [connections]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!profile?.email) {
      setMessage("Admin email is missing.");
      return;
    }

    const normalizedEmail = clientEmail.trim().toLowerCase();

    if (!normalizedEmail) {
      setMessage("Enter the client email first.");
      return;
    }

    setSubmitting(true);

    try {
      await sendCoachClientRequest({
        coachEmail: profile.email,
        coachName: profile.name,
        clientEmail: normalizedEmail
      });
      setClientEmail("");
      setMessage(`Intake form request sent to ${normalizedEmail}.`);
    } catch (caughtError) {
      setMessage(
        caughtError instanceof Error ? caughtError.message : "Unable to send intake request."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell eyebrow="Send Intake" title="Send intake form request">
      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow"
        >
          <div className="mb-5 flex items-start gap-3 border-b border-slate-800 pb-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <ClipboardList className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                Client Email
              </p>
              <h2 className="mt-1 text-xl font-black text-white">Invite a client to complete intake</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                The client receives the request on their dashboard and fills the intake form before
                you build their meal plan.
              </p>
            </div>
          </div>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-300">Client email address</span>
            <span className="flex min-h-12 items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
              <Mail className="h-4 w-4 text-slate-500" aria-hidden />
              <input
                value={clientEmail}
                onChange={(event) => setClientEmail(event.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                placeholder="client@email.com"
                type="email"
              />
            </span>
          </label>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {message ? (
              <p className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
                {message}
              </p>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden />
              {submitting ? "Sending" : "Send Request"}
            </button>
          </div>
        </form>

        <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
          <div className="mb-4 border-b border-slate-800 pb-4">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
              Recent
            </p>
            <h2 className="mt-1 text-xl font-black text-white">Recent intake requests</h2>
          </div>
          {loading ? <p className="text-sm text-slate-400">Loading requests</p> : null}
          {!loading && recentRequests.length === 0 ? (
            <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
              No intake requests sent yet.
            </p>
          ) : null}
          <div className="space-y-2">
            {recentRequests.map((connection) => (
              <article
                key={connection.id}
                className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3"
              >
                <p className="font-bold text-white">{connection.clientEmail}</p>
                <p className="mt-1 text-xs font-black uppercase tracking-[0.12em] text-slate-500">
                  {connection.status}
                </p>
              </article>
            ))}
          </div>
        </section>
      </section>
    </AppShell>
  );
}
