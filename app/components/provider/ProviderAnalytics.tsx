"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { formatMoney } from "@/app/lib/onboarding-client";
import { Icon } from "../Icons";

type AnalyticsData = {
  bookingTrends: { key: string; label: string; count: number }[];
  popularServices: { name: string; count: number; revenueKobo: number }[];
  staffPerformance: { name: string; total: number; completed: number }[];
  completionRate: number;
  revenueKobo: number;
  profileEngagement: { profileViews: number; followers: number; portfolioLikes: number; portfolioComments: number };
  totals: { totalBookings: number; completed: number; cancelled: number };
};

export function ProviderAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest<AnalyticsData>("/v1/onboarding/provider/analytics")
      .then((result) => {
        if (!cancelled) setData(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load analytics.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }
  if (error || !data) return <p className="alert alert-error" role="alert">{error || "Could not load analytics."}</p>;

  const maxBookings = Math.max(1, ...data.bookingTrends.map((month) => month.count));

  return (
    <>
      <div className="dash-head">
        <div>
          <h1 className="dash-title">Business analytics</h1>
          <p className="dash-sub">Real numbers from your bookings, payments and profile activity.</p>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-card accent">
          <p className="metric-label">Total bookings</p>
          <p className="metric-value">{data.totals.totalBookings}</p>
          <p className="metric-note">{data.totals.completed} completed · {data.totals.cancelled} cancelled</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Completion rate</p>
          <p className="metric-value">{data.completionRate}%</p>
          <p className="metric-note">Completed vs booked</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Revenue</p>
          <p className="metric-value" style={{ fontSize: 20 }}>{formatMoney(data.revenueKobo)}</p>
          <p className="metric-note">Successful payments</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Profile views</p>
          <p className="metric-value">{data.profileEngagement.profileViews}</p>
          <p className="metric-note">{data.profileEngagement.followers} followers</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Portfolio engagement</p>
          <p className="metric-value">{data.profileEngagement.portfolioLikes + data.profileEngagement.portfolioComments}</p>
          <p className="metric-note">{data.profileEngagement.portfolioLikes} likes · {data.profileEngagement.portfolioComments} comments</p>
        </div>
      </div>

      <div className="dash-grid even" style={{ marginTop: 16 }}>
        <section className="panel" aria-labelledby="trends-heading">
          <div className="panel-head">
            <h2 id="trends-heading">Booking trends</h2>
            <span>Last 6 months</span>
          </div>
          {data.totals.totalBookings === 0 ? (
            <div className="empty-box" style={{ padding: "18px 8px" }}>
              <h3>No booking data yet</h3>
              <p>Once customers start booking, your monthly trend will appear here.</p>
            </div>
          ) : (
            <div className="chart-bars" role="img" aria-label={`Bookings per month: ${data.bookingTrends.map((month) => `${month.label} ${month.count}`).join(", ")}`}>
              {data.bookingTrends.map((month) => (
                <div key={month.key} className="chart-col">
                  <strong>{month.count}</strong>
                  <div className="chart-bar-wrap" style={{ height: 110 }}>
                    <span className="chart-bar" style={{ height: `${Math.max(4, (month.count / maxBookings) * 100)}%` }} />
                  </div>
                  <span>{month.label}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" aria-labelledby="popular-heading">
          <div className="panel-head">
            <h2 id="popular-heading">Popular services</h2>
            <span>Top 5 by bookings</span>
          </div>
          {data.popularServices.length === 0 ? (
            <p className="field-hint">No service bookings yet. Popular services will rank here as bookings come in.</p>
          ) : (
            data.popularServices.map((service, index) => (
              <div key={service.name} className="list-row">
                <span className="avatar avatar-sm">{index + 1}</span>
                <div className="list-row-main">
                  <p className="row-title">{service.name}</p>
                  <p className="row-meta">{service.count} booking{service.count === 1 ? "" : "s"}</p>
                </div>
                <div className="row-end"><strong>{formatMoney(service.revenueKobo)}</strong><span>completed</span></div>
              </div>
            ))
          )}
        </section>

        <section className="panel" aria-labelledby="staff-heading" style={{ gridColumn: "1 / -1" }}>
          <div className="panel-head">
            <h2 id="staff-heading">Staff booking performance</h2>
            <span>Bookings by team member</span>
          </div>
          {data.staffPerformance.length === 0 ? (
            <p className="field-hint">No staff-assigned bookings yet. Assign staff to appointments to track their performance.</p>
          ) : (
            data.staffPerformance.map((member) => {
              const percent = member.total ? Math.round((member.completed / member.total) * 100) : 0;
              return (
                <div key={member.name} className="list-row">
                  <div className="avatar avatar-sm"><Icon name="user" size={15} /></div>
                  <div className="list-row-main">
                    <p className="row-title">{member.name}</p>
                    <p className="row-meta">{member.total} booking{member.total === 1 ? "" : "s"} · {member.completed} completed</p>
                    <div className="progress-bar" style={{ marginTop: 6, maxWidth: 260 }}><span style={{ width: `${percent}%` }} /></div>
                  </div>
                  <div className="row-end"><strong>{percent}%</strong><span>completion</span></div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}
