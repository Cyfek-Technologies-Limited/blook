"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell, type NavItem } from "./AppShell";

const NAV: NavItem[] = [
  { href: "/discover", label: "Discover", icon: "home", exact: true },
  { href: "/search", label: "Search", icon: "search" },
  { href: "/saved", label: "Saved", icon: "bookmark" },
  { href: "/appointments", label: "Appointments", icon: "calendar" },
  { href: "/messages", label: "Messages", icon: "message" },
  { href: "/profile", label: "Profile", icon: "user" },
];

const TITLES: Record<string, { title: string; subtitle: string }> = {
  "/discover": { title: "Discover", subtitle: "Fresh looks from Blook beauty creators" },
  "/search": { title: "Search", subtitle: "Professionals, salons and services near you" },
  "/saved": { title: "Saved", subtitle: "Looks and people you want to come back to" },
  "/appointments": { title: "Appointments", subtitle: "Your bookings and payment status" },
  "/messages": { title: "Messages", subtitle: "Chat with professionals and salons" },
  "/profile": { title: "Your profile", subtitle: "Personal details, interests and reviews" },
  "/settings": { title: "Settings", subtitle: "Account and preferences" },
};

export function CustomerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const meta = TITLES[pathname] ?? { title: "Blook", subtitle: "" };
  const nav = pathname === "/settings" ? NAV.map((item) => (item.href === "/profile" ? { ...item, href: "/settings", label: "Settings", icon: "settings" as const, exact: true } : item)) : NAV;
  return (
    <AppShell title={meta.title} subtitle={meta.subtitle} nav={nav}>
      {children}
    </AppShell>
  );
}
