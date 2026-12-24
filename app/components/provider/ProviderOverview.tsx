"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { BOOKING_STATUS_LABELS, formatDateTime, formatMoney, providerProfilePath } from "@/app/lib/onboarding-client";
import { Icon } from "../Icons";

type BookingRow = {
  id: string;
  status: keyof typeof BOOKING_STATUS_LABELS;
  startAt: string;
  timezone: string;
  price: number;
  currency: string;
  customer: { name: string; username: string; image: string | null };
  service: { name: string; durationMinutes?: number };
  staff?: { name: string } | null;
};

type OverviewData = {
  role: string;
  provider: {
    id: string;
    slug: string;
    businessName: string;
    profileType: "PROFESSIONAL" | "BUSINESS";
    profileImage: string | null;
    verificationStatus: string;
    isPublished: boolean;
    timezone: string;
  };
  metrics: {
    totalBookings: number;
    upcomingAppointments: number;
    completedAppointments: number;
    pendingBookings: number;
    followers: number;
    portfolioEngagement: number;
    revenueKobo: number;
    profileViews: number;
    activeServices: number;
    postsCount: number;
    staffCount: number;
    reviewsCount: number;
    averageRating: number;
  };
  upcomingBookings: BookingRow[];
  recentBookings: BookingRow[];
  notifications: { id: string; title: string; body: string; createdAt: string; readAt: string | null }[];
  profileCompletion: { percent: number; missing: string[] };
};

export function ProviderOverview({ variant }: { variant: "professional" | "business" }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [welcome, setWelcome] = useState(false);
  const base = variant === "business" ? "/business/dashboard" : "/dashboard";

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("welcome") === "1") setWelcome(true);
    let cancelled = false;
    apiRequest<OverviewData>("/v1/onboarding/provider/overview")
      .then((result) => {
        if (!cancelled) setData(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your dashboard.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="loading-stack">
        <div className="skeleton skeleton-title" />
        <div className="metric-grid">{[0, 1, 2, 3].map((index) => <div key={index} className="skeleton skeleton-block" style={{ height: 88 }} />)}</div>
        <div className="skeleton skeleton-block" />
      </div>
    );
  }

  if (error || !data) {
    return <p className="alert alert-error" role="alert">{error || "Could not load your dashboard."}</p>;
  }

  const { provider, metrics } = data;
  const publicPath = providerProfilePath({ profileType: provider.profileType, slug: provider.slug });

  const statusTone = (status: string) => (status === "CONFIRMED" ? "badge-success" : status === "PENDING_PAYMENT" ? "badge-warn" : status === "COMPLETED" ? "badge" : "badge-danger");

  return (
    <>
      {welcome && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 16, alignItems: "center", justifyContent: "space-between" }}>
          <span>
            {variant === "business" ? "Your business is live on Blook!" : "Your professional profile is live on Blook!"} Customers can now find you and book your services.
          </span>
          <button type="button" className="icon-btn" aria-label="Dismiss welcome message" onClick={() => setWelcome(false)}><Icon name="close" size={15} /></button>
        </div>
      )}

      {variant === "business" && metrics.activeServices === 0 && (
        <p className="alert alert-warn" role="status" style={{ marginBottom: 16 }}>
          You haven&apos;t added any services yet. Add services before customers can book you. <Link href={`${base}/services`} className="app-link">Add services</Link>
        </p>
      )}

      <div className="dash-head">
        <div>
          <p className="ob-kicker">{variant === "business" ? "Business dashboard" : "Professional dashboard"}</p>
          <h1 className="dash-title">{provider.businessName}</h1>
          <p className="dash-sub">
            {provider.isPublished ? "Your profile is public." : "Your profile is not public yet."} Here&apos;s what&apos;s happening with your bookings.
          </p>
        </div>
        <div className="dash-actions">
          <Link href={`${base}/services`} className="btn btn-outline btn-sm"><Icon name="plus" size={15} /> Add service</Link>
          <Link href={`${base}/portfolio`} className="btn btn-outline btn-sm"><Icon name="image" size={15} /> Upload work</Link>
          <Link href={publicPath} className="btn btn-primary btn-sm"><Icon name="arrow" size={15} /> View public profile</Link>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-card accent">
          <p className="metric-label">Total bookings</p>
          <p className="metric-value">{metrics.totalBookings}</p>
          <p className="metric-note">{metrics.pendingBookings} awaiting confirmation</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Upcoming</p>
          <p className="metric-value">{metrics.upcomingAppointments}</p>
          <p className="metric-note">Confirmed &amp; pending visits</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Completed</p>
          <p className="metric-value">{metrics.completedAppointments}</p>
          <p className="metric-note">Finished appointments</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Revenue</p>
          <p className="metric-value" style={{ fontSize: 20 }}>{formatMoney(metrics.revenueKobo)}</p>
          <p className="metric-note">From successful payments</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Followers</p>
          <p className="metric-value">{metrics.followers}</p>
          <p className="metric-note">{metrics.profileViews} profile views</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Portfolio engagement</p>
          <p className="metric-value">{metrics.portfolioEngagement}</p>
          <p className="metric-note">Likes &amp; comments on {metrics.postsCount} posts</p>
        </div>
        {variant === "business" && (
          <>
            <div className="metric-card">
              <p className="metric-label">Team members</p>
              <p className="metric-value">{metrics.staffCount}</p>
              <p className="metric-note">Active staff</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Active services</p>
              <p className="metric-value">{metrics.activeServices}</p>
              <p className="metric-note">Bookable services</p>
            </div>
          </>
        )}
        <div className="metric-card">
          <p className="metric-label">Rating</p>
          <p className="metric-value">{metrics.reviewsCount > 0 ? metrics.averageRating.toFixed(1) : "—"}</p>
          <p className="metric-note">{metrics.reviewsCount} review{metrics.reviewsCount === 1 ? "" : "s"}</p>
        </div>
      </div>

      <div className="dash-grid" style={{ marginTop: 16 }}>
        <div className="dash-stack">
          <section className="panel" aria-labelledby="upcoming-heading">
            <div className="panel-head">
              <h2 id="upcoming-heading">Upcoming appointments</h2>
              <Link href={`${base}/appointments`} className="app-link" style={{ fontSize: 12 }}>View all</Link>
            </div>
            {data.upcomingBookings.length === 0 ? (
              <div className="empty-box" style={{ padding: "18px 8px" }}>
                <h3>No upcoming appointments yet</h3>
                <p>Share your public profile so customers can start booking you.</p>
                <Link href={publicPath} className="btn btn-outline btn-sm">Open public profile</Link>
              </div>
            ) : (
              data.upcomingBookings.map((booking) => (
                <div key={booking.id} className="list-row">
                  <div className="avatar avatar-sm">{booking.customer.image ? <img src={booking.customer.image} alt="" /> : booking.customer.name.slice(0, 1).toUpperCase()}</div>
                  <div className="list-row-main">
                    <p className="row-title">{booking.service.name} · {booking.customer.name}</p>
                    <p className="row-meta">{formatDateTime(booking.startAt, booking.timezone)}{booking.staff?.name ? ` · ${booking.staff.name}` : ""}</p>
                  </div>
                  <div className="row-end">
                    <strong>{formatMoney(booking.price, booking.currency)}</strong>
                    <span className={`badge ${statusTone(booking.status)}`}>{BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</span>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="panel" aria-labelledby="recent-heading">
            <div className="panel-head">
              <h2 id="recent-heading">Recent bookings</h2>
              <span>Latest activity</span>
            </div>
            {data.recentBookings.length === 0 ? (
              <p className="field-hint">No bookings yet. When a customer books, you&apos;ll see it here right away.</p>
            ) : (
              data.recentBookings.map((booking) => (
                <div key={booking.id} className="list-row">
                  <div className="list-row-main">
                    <p className="row-title">{booking.service.name} · {booking.customer.name}</p>
                    <p className="row-meta">{formatDateTime(booking.startAt, booking.timezone)}</p>
                  </div>
                  <div className="row-end">
                    <strong>{formatMoney(booking.price, booking.currency)}</strong>
                    <span className={`badge ${statusTone(booking.status)}`}>{BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</span>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>

        <div className="dash-stack">
          <section className="panel" aria-labelledby="completion-heading">
            <div className="panel-head">
              <h2 id="completion-heading">Profile completion</h2>
              <span>{data.profileCompletion.percent}%</span>
            </div>
            <div className="progress-bar" role="progressbar" aria-valuenow={data.profileCompletion.percent} aria-valuemin={0} aria-valuemax={100} aria-labelledby="completion-heading">
              <span style={{ width: `${data.profileCompletion.percent}%` }} />
            </div>
            {data.profileCompletion.missing.length === 0 ? (
              <p className="field-hint" style={{ marginTop: 10 }}>Your profile is complete. Nice work.</p>
            ) : (
              <>
                <p className="field-hint" style={{ marginTop: 10 }}>Still to add:</p>
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {data.profileCompletion.missing.map((item) => <span key={item} className="badge badge-warn">{item}</span>)}
                </div>
              </>
            )}
            <div className="dash-actions" style={{ marginTop: 14 }}>
              <Link href={`${base}/settings`} className="btn btn-outline btn-sm">Edit profile</Link>
              <Link href={`${base}/availability`} className="btn btn-outline btn-sm">Update availability</Link>
            </div>
          </section>

          <section className="panel" aria-labelledby="quick-heading">
            <div className="panel-head"><h2 id="quick-heading">Quick actions</h2></div>
            <div className="dash-stack" style={{ gap: 8 }}>
              <Link href={`${base}/services`} className="btn btn-outline btn-sm" style={{ justifyContent: "flex-start" }}><Icon name="scissors" size={15} /> Manage services</Link>
              <Link href={`${base}/portfolio`} className="btn btn-outline btn-sm" style={{ justifyContent: "flex-start" }}><Icon name="image" size={15} /> Portfolio</Link>
              <Link href={`${base}/appointments`} className="btn btn-outline btn-sm" style={{ justifyContent: "flex-start" }}><Icon name="calendar" size={15} /> Manage bookings</Link>
              {variant === "business" ? (
                <Link href={`${base}/team`} className="btn btn-outline btn-sm" style={{ justifyContent: "flex-start" }}><Icon name="users" size={15} /> Team</Link>
              ) : (
                <Link href={`${base}/availability`} className="btn btn-outline btn-sm" style={{ justifyContent: "flex-start" }}><Icon name="clock" size={15} /> Availability</Link>
              )}
            </div>
          </section>

          {data.notifications.length > 0 && (
            <section className="panel" aria-labelledby="activity-heading">
              <div className="panel-head"><h2 id="activity-heading">Recent activity</h2></div>
              {data.notifications.map((notification) => (
                <div key={notification.id} className="list-row">
                  <div className="list-row-main">
                    <p className="row-title">{notification.title}</p>
                    <p className="row-meta">{notification.body}</p>
                  </div>
                  <div className="row-end">{formatDateTime(notification.createdAt, provider.timezone)}</div>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
