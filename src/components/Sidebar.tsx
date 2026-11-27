"use client";

import Image from "next/image";
import { BRAND } from "@/lib/brand";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, initials } from "@/lib/api";
import { clearSavedCache, prefetchForPath } from "@/lib/queries";
import { useApp } from "./AppContext";

const NAV = [
  { href: "/", label: "Dashboard", icon: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" },
  { href: "/leads", label: "Leads", icon: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z" },
  { href: "/messages", label: "Opening messages", icon: "M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8l-4 4V5a1 1 0 0 1 1-1zm3 4v2h10V8H7zm0 4v2h7v-2H7z" },
  { href: "/activity", label: "Daily outreach", icon: "M7 3v2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2V3h-2v2H9V3H7zm-2 7h14v9H5v-9z" },
  { href: "/team", label: "Team", icon: "M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4zm8 0c-.3 0-.7 0-1.1.1 1.2.9 2.1 2.1 2.1 3.9v2h7v-2c0-2.7-5.3-4-8-4z" },
  { href: "/settings", label: "Settings", icon: "M19.4 13a7.7 7.7 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.5 7.5 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.5 7.5 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.7 7.7 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1L11 21h4l.4-2.9c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.2-1.6zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" },
];

export default function Sidebar() {
  const path = usePathname();
  const { me } = useApp();
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    qc.clear(); // don't leave one user's data around for the next sign-in
    clearSavedCache();
    window.location.href = "/login";
  }

  const links = (
    <nav className="flex flex-col gap-1">
      {NAV.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            // Start loading the page's data on hover/focus, so it's usually cached by the time of the click.
            onMouseEnter={() => prefetchForPath(qc, n.href)}
            onFocus={() => prefetchForPath(qc, n.href)}
            onTouchStart={() => prefetchForPath(qc, n.href)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active ? "bg-brand-50 text-brand" : "text-ink-soft hover:bg-canvas hover:text-ink"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden>
              <path d={n.icon} />
            </svg>
            {n.label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="flex items-center gap-3 border-t border-line pt-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">{initials(me.name)}</div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{me.name}</div>
        <div className="text-xs text-ink-soft capitalize">{me.role}</div>
      </div>
      <button onClick={logout} className="text-xs text-ink-soft hover:text-brand">
        Log out
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white px-4 py-3 lg:hidden">
        <Image src={BRAND.logo} alt={BRAND.name} unoptimized width={96} height={40} className="h-8 w-auto" priority />
        <button className="btn-ghost px-2.5 py-1.5" onClick={() => setOpen(!open)} aria-label="Menu">
          ☰
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div className="absolute top-0 left-0 flex h-full w-64 flex-col gap-6 bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <Image src={BRAND.logo} alt={BRAND.name} unoptimized width={120} height={50} className="h-9 w-auto self-start" />
            <div className="flex-1">{links}</div>
            {footer}
          </div>
        </div>
      )}
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 border-r border-line bg-white p-4 lg:flex">
        <div className="px-2 pt-1">
          <Image src={BRAND.logo} alt={BRAND.name} unoptimized width={120} height={50} className="h-10 w-auto" priority />
          <div className="mt-1 text-[11px] font-medium tracking-wider text-ink-soft uppercase">{BRAND.tagline}</div>
        </div>
        <div className="flex-1">{links}</div>
        {footer}
      </aside>
    </>
  );
}
