"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icons";
import { signOut } from "@/app/lib/onboarding-client";

export type NavItem = { href: string; label: string; icon: IconName; exact?: boolean };

export function AppShell({
  title,
  subtitle,
  nav,
  children,
  footerNote,
  topRight,
}: {
  title: string;
  subtitle?: string;
  nav: NavItem[];
  children: ReactNode;
  footerNote?: string;
  topRight?: ReactNode;
}) {
  const pathname = usePathname();
  const isActive = (item: NavItem) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link href="/" className="app-sidebar-brand" aria-label="Blook home">
          <img src="/blook.png" alt="Blook" />
        </Link>
        <nav className="app-nav" aria-label="Dashboard navigation">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={isActive(item) ? "active" : undefined} aria-current={isActive(item) ? "page" : undefined}>
              <Icon name={item.icon} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="app-sidebar-foot">
          {footerNote && <p className="field-hint" style={{ margin: "0 8px 4px" }}>{footerNote}</p>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void signOut()}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar-title">
            <strong>{title}</strong>
            {subtitle && <span>{subtitle}</span>}
          </div>
          <div className="app-topbar-actions">
            {topRight}
            <button type="button" className="icon-btn" aria-label="Sign out" onClick={() => void signOut()}>
              <Icon name="logout" size={17} />
            </button>
          </div>
        </header>
        <main className="app-content">{children}</main>
      </div>
      <nav className="app-bottomnav" aria-label="Main navigation">
        {nav.map((item) => (
          <Link key={item.href} href={item.href} className={isActive(item) ? "active" : undefined} aria-current={isActive(item) ? "page" : undefined}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
