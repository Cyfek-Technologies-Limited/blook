"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AccountGate } from "@/components/AccountGate";
import { AppShell, type NavItem } from "@/components/AppShell";

const NAV: NavItem[] = [
  { href: "/business/dashboard", label: "Overview", icon: "home", exact: true },
  { href: "/business/dashboard/appointments", label: "Bookings", icon: "calendar" },
  { href: "/business/dashboard/services", label: "Services", icon: "scissors" },
  { href: "/business/dashboard/team", label: "Team", icon: "users" },
  { href: "/business/dashboard/portfolio", label: "Portfolio", icon: "image" },
  { href: "/business/dashboard/availability", label: "Availability", icon: "clock" },
  { href: "/business/dashboard/customers", label: "Customers", icon: "user" },
  { href: "/business/dashboard/analytics", label: "Analytics", icon: "chart" },
  { href: "/business/dashboard/settings", label: "Settings", icon: "settings" },
];

const TITLES: Record<string, { title: string; subtitle: string }> = {
  "/business/dashboard": { title: "Business dashboard", subtitle: "Bookings, team and business performance" },
  "/business/dashboard/appointments": { title: "Bookings", subtitle: "Central calendar, assignments and status" },
  "/business/dashboard/services": { title: "Services", subtitle: "Bookable services across your categories" },
  "/business/dashboard/team": { title: "Team", subtitle: "Invitations, roles, services and schedules" },
  "/business/dashboard/portfolio": { title: "Portfolio", subtitle: "Work across your categories and team" },
  "/business/dashboard/availability": { title: "Opening hours", subtitle: "Weekly hours and blocked dates" },
  "/business/dashboard/customers": { title: "Customers", subtitle: "People who have booked your business" },
  "/business/dashboard/analytics": { title: "Analytics", subtitle: "Trends, popular services and staff performance" },
  "/business/dashboard/settings": { title: "Business settings", subtitle: "Profile, categories, location and hours" },
};

export default function BusinessDashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const meta = TITLES[pathname] ?? { title: "Business dashboard", subtitle: "" };
  return (
    <AccountGate require="business">
      <AppShell title={meta.title} subtitle={meta.subtitle} nav={NAV} footerNote="Salon / beauty business workspace">
        {children}
      </AppShell>
    </AccountGate>
  );
}
