"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AccountGate } from "@/components/AccountGate";
import { AppShell, type NavItem } from "@/components/AppShell";

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: "home", exact: true },
  { href: "/dashboard/appointments", label: "Appointments", icon: "calendar" },
  { href: "/dashboard/services", label: "Services", icon: "scissors" },
  { href: "/dashboard/portfolio", label: "Portfolio", icon: "image" },
  { href: "/dashboard/availability", label: "Availability", icon: "clock" },
  { href: "/dashboard/customers", label: "Customers", icon: "users" },
  { href: "/dashboard/reviews", label: "Reviews", icon: "star" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings" },
];

const TITLES: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Professional dashboard", subtitle: "Bookings, services and profile at a glance" },
  "/dashboard/appointments": { title: "Appointments", subtitle: "Requests, calendar and appointment status" },
  "/dashboard/services": { title: "Services", subtitle: "What customers can book and at what price" },
  "/dashboard/portfolio": { title: "Portfolio", subtitle: "Your published work and engagement" },
  "/dashboard/availability": { title: "Availability", subtitle: "Weekly hours and blocked dates" },
  "/dashboard/customers": { title: "Customers", subtitle: "People who book with you" },
  "/dashboard/reviews": { title: "Reviews", subtitle: "Feedback from completed appointments" },
  "/dashboard/settings": { title: "Settings", subtitle: "Profile, location and categories" },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const meta = TITLES[pathname] ?? { title: "Professional dashboard", subtitle: "" };
  return (
    <AccountGate require="provider">
      <AppShell title={meta.title} subtitle={meta.subtitle} nav={NAV} footerNote="Independent professional workspace">
        {children}
      </AppShell>
    </AccountGate>
  );
}
