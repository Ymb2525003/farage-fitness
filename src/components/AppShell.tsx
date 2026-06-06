"use client";

import Link from "next/link";
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Send,
  UserRound
} from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/BrandMark";
import { useAuth } from "@/context/AuthContext";
import { ThemeToggle } from "@/components/ThemeToggle";

interface AppShellProps {
  eyebrow: string;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}

export function AppShell({ eyebrow, title, children, actions }: AppShellProps) {
  const { logout, profile } = useAuth();
  const pathname = usePathname();
  const adminMenu = [
    { href: "/admin", label: "Dashboard", mobileLabel: "Home", icon: LayoutDashboard },
    { href: "/admin/clients", label: "Clients", mobileLabel: "Clients", icon: UserRound },
    {
      href: "/admin/feedback",
      label: "Change Requests",
      mobileLabel: "Requests",
      icon: MessageSquare
    },
    { href: "/admin/intake", label: "Send Intake Form Request", mobileLabel: "Intake", icon: Send },
    { href: "/admin/profile", label: "Admin Profile", mobileLabel: "Profile", icon: ClipboardList }
  ];

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <Link href="/" className="text-lg font-black tracking-wide text-white">
                Faraga Fitness
              </Link>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">
                {eyebrow}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            {profile?.role === "admin"
              ? adminMenu.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`hidden items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition lg:inline-flex ${
                        isActive
                          ? "border-emerald-400/60 bg-emerald-400/10 text-emerald-200"
                          : "border-slate-700 text-slate-200 hover:border-emerald-400/60 hover:bg-slate-900"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                      {item.label}
                    </Link>
                  );
                })
              : null}
            {actions}
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-sm font-bold text-slate-950 transition hover:bg-white"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <section
        className={`mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 ${
          profile?.role === "admin" ? "pb-24 lg:pb-8" : ""
        }`}
      >
        <div className="mb-8 flex flex-col gap-2 border-b border-slate-800 pb-6">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-300">
            {eyebrow}
          </p>
          <h1 className="text-3xl font-black text-white sm:text-4xl lg:text-5xl">{title}</h1>
        </div>
        {children}
      </section>

      {profile?.role === "admin" ? (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-slate-950/95 px-2 py-2 backdrop-blur lg:hidden">
          <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">
            {adminMenu.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href);

              return (
                <Link
                  key={`mobile-${item.href}`}
                  href={item.href}
                  className={`inline-flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px] font-black transition ${
                    isActive
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:bg-emerald-400/10 hover:text-emerald-300"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {item.mobileLabel}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </main>
  );
}
