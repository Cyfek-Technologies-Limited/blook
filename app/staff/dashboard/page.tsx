"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { BOOKING_STATUS_LABELS, DAY_SHORT, formatDateTime, formatHour, formatMoney, type HourRecord } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/components/AccountGate";
import { AppShell, type NavItem } from "@/components/AppShell";
import { Icon } from "@/components/Icons";

const NAV: NavItem[] = [{ href: "/staff/dashboard", label: "My workspace", icon: "home", exact: true }];

type Membership = {
  id: string;
  role: "STAFF" | "MANAGER";
  title: string | null;
  acceptedAt: string | null;
  business: {
    id: string;
    slug: string;
    businessName: string;
    profileImage: string | null;
    profileType: string;
    timezone: string;
    locations: { name: string; city: string; state: string }[];
    hours: HourRecord[];
  };
  services: { id: string; name: string; price: number; currency: string; durationMinutes: number; category: { name: string } }[];
  hours: HourRecord[];
};

type StaffBooking = {
  id: string;
  status: string;
  startAt: string;
  timezone: string;
  price: number;
  currency: string;
  customer: { name: string; username: string; image: string | null };
  service: { name: string; durationMinutes: number };
  vendor: { id: string; slug: string; businessName: string };
};

export default function StaffDashboardPage() {
  return (
    <AccountGate require="staff">
      <StaffWorkspace />
    </AccountGate>
  );
}

function StaffWorkspace() {
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [bookings, setBookings] = useState<StaffBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ memberships: Membership[]; bookings: StaffBooking[] }>("/v1/staff/me")
      .then((result) => {
        if (cancelled) return;
        setMemberships(result.data.memberships);
        setBookings(result.data.bookings);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your workspace.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateBooking = async (booking: StaffBooking, status: "COMPLETED" | "CANCELLED" | "REJECTED") => {
    setBusyId(booking.id);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/v1/staff/me/bookings/${encodeURIComponent(booking.id)}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setBookings((current) => current.map((item) => (item.id === booking.id ? { ...item, status } : item)));
      setNotice(`Appointment marked as ${(BOOKING_STATUS_LABELS[status] ?? status).toLowerCase()}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this appointment.");
    } finally {
      setBusyId(null);
    }
  };

  const statusTone = (status: string) => (status === "CONFIRMED" ? "badge-success" : status === "PENDING_PAYMENT" ? "badge-warn" : status === "COMPLETED" ? "badge" : "badge-danger");

  return (
    <AppShell title="My workspace" subtitle="Your team schedule and assigned appointments" nav={NAV} footerNote="Staff workspace">
      {notice && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span>{notice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setNotice("")}><Icon name="close" size={15} /></button>
        </div>
      )}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      {loading ? (
        <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>
      ) : memberships.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="store" size={22} /></span>
            <h3>You don&apos;t have a team workspace yet</h3>
            <p>When a salon invites you and you accept, your schedule and appointments will appear here.</p>
            <Link href="/" className="btn btn-primary btn-sm">Back to Blook</Link>
          </div>
        </div>
      ) : (
        <>
          <div className="dash-head">
            <div>
              <p className="ob-kicker">Staff workspace</p>
              <h1 className="dash-title">{memberships[0]!.business.businessName}</h1>
              <p className="dash-sub">You&apos;re part of this team as {memberships[0]!.role === "MANAGER" ? "a manager" : "staff"}. You can see your services, schedule and assigned appointments.</p>
            </div>
            <div className="dash-actions">
              {memberships.map((membership) => (
                <Link key={membership.id} href={`/businesses/${membership.business.slug}`} className="btn btn-outline btn-sm"><Icon name="arrow" size={15} /> {membership.business.businessName}</Link>
              ))}
            </div>
          </div>

          <div className="dash-grid">
            <div className="dash-stack">
              <section className="panel" aria-labelledby="staff-bookings-heading">
                <div className="panel-head">
                  <h2 id="staff-bookings-heading">Your appointments</h2>
                  <span>{bookings.length} total</span>
                </div>
                {bookings.length === 0 ? (
                  <div className="empty-box" style={{ padding: "18px 8px" }}>
                    <h3>You don&apos;t have any assigned appointments yet</h3>
                    <p>When a customer books a service assigned to you, it will show up here.</p>
                  </div>
                ) : (
                  bookings.map((booking) => (
                    <article key={booking.id} className="booking-card" style={{ boxShadow: "none" }}>
                      <div className="booking-top">
                        <div>
                          <h3>{booking.service.name}</h3>
                          <p>{booking.customer.name} (@{booking.customer.username}) · {booking.vendor.businessName} · {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</p>
                        </div>
                        <span className={`badge ${statusTone(booking.status)}`}>{BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</span>
                      </div>
                      <div className="booking-meta">
                        <span><Icon name="calendar" size={14} /> {formatDateTime(booking.startAt, booking.timezone)}</span>
                        <span><Icon name="clock" size={14} /> {booking.service.durationMinutes} min</span>
                        <span><Icon name="wallet" size={14} /> {formatMoney(booking.price, booking.currency)}</span>
                      </div>
                      {(booking.status === "CONFIRMED" || booking.status === "PENDING_PAYMENT") && (
                        <div className="booking-actions">
                          {booking.status === "CONFIRMED" && (
                            <>
                              <button type="button" className="btn btn-primary btn-sm" disabled={busyId === booking.id} onClick={() => void updateBooking(booking, "COMPLETED")}>Mark completed</button>
                              <button type="button" className="btn btn-outline btn-sm" disabled={busyId === booking.id} onClick={() => void updateBooking(booking, "CANCELLED")}>Cancel</button>
                            </>
                          )}
                          {booking.status === "PENDING_PAYMENT" && (
                            <>
                              <button type="button" className="btn btn-outline btn-sm" disabled={busyId === booking.id} onClick={() => void updateBooking(booking, "REJECTED")}>Decline request</button>
                              <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === booking.id} onClick={() => void updateBooking(booking, "CANCELLED")}>Cancel</button>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </section>
            </div>

            <div className="dash-stack">
              {memberships.map((membership) => (
                <section key={membership.id} className="panel" aria-labelledby={`membership-${membership.id}`}>
                  <div className="panel-head">
                    <h2 id={`membership-${membership.id}`}>{membership.business.businessName}</h2>
                    <span className={`badge ${membership.role === "MANAGER" ? "badge-dark" : "badge-success"}`}>{membership.role === "MANAGER" ? "Manager" : "Staff"}</span>
                  </div>
                  {membership.title && <p className="panel-sub">Your role: {membership.title}</p>}
                  {membership.business.locations[0] && (
                    <p className="row-meta"><Icon name="pin" size={13} /> {[membership.business.locations[0].name, membership.business.locations[0].city, membership.business.locations[0].state].filter(Boolean).join(", ")}</p>
                  )}
                  <div className="ob-section">
                    <p className="ob-section-title">Services you provide</p>
                    {membership.services.length === 0 ? (
                      <p className="field-hint">No services have been assigned to you yet. Ask your manager to assign services.</p>
                    ) : (
                      <div className="chip-row">
                        {membership.services.map((service) => (
                          <span key={service.id} className="badge badge-brand">{service.name}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="ob-section">
                    <p className="ob-section-title">Your schedule</p>
                    {membership.hours.length === 0 ? (
                      <p className="field-hint">No personal schedule set yet — you follow the business opening hours.</p>
                    ) : (
                      <dl className="summary-list">
                        {membership.hours.map((hour) => (
                          <div key={hour.dayOfWeek} className="summary-row">
                            <dt>{DAY_SHORT[hour.dayOfWeek]}</dt>
                            <dd>{formatHour(hour)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
