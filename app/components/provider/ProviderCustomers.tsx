"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { formatDate, formatDateTime, formatMoney } from "@/app/lib/onboarding-client";
import { Icon } from "../Icons";

type CustomerRow = {
  id: string;
  name: string;
  username: string;
  image: string | null;
  phoneNumber: string | null;
  totalBookings: number;
  completedBookings: number;
  upcomingBookings: number;
  totalSpentKobo: number;
  lastVisitAt: string | null;
  nextAppointmentAt: string | null;
  lastBookingAt: string;
};

export function ProviderCustomers() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest<CustomerRow[]>("/v1/onboarding/provider/customers")
      .then((result) => {
        if (!cancelled) setCustomers(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your customers.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter((customer) => `${customer.name} ${customer.username}`.toLowerCase().includes(term));
  }, [customers, query]);

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }

  return (
    <>
      <div className="dash-head">
        <div>
          <h1 className="dash-title">Customers</h1>
          <p className="dash-sub">People who have booked appointments with you, with their booking history.</p>
        </div>
      </div>

      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      {customers.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="users" size={22} /></span>
            <h3>No customers yet</h3>
            <p>When someone books an appointment with you, their details and history will appear here.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="search-bar" style={{ marginBottom: 14, maxWidth: 420 }}>
            <Icon name="search" size={18} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customers" aria-label="Search customers" />
          </div>
          {visible.length === 0 ? (
            <p className="field-hint">No customers match &ldquo;{query}&rdquo;.</p>
          ) : (
            <div className="provider-grid">
              {visible.map((customer) => (
                <article key={customer.id} className="panel" style={{ padding: 15 }}>
                  <div style={{ display: "flex", gap: 11, alignItems: "center" }}>
                    <div className="avatar">{customer.image ? <img src={customer.image} alt="" /> : customer.name.slice(0, 1).toUpperCase()}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 650 }}>{customer.name}</h3>
                      <p className="row-meta" style={{ marginTop: 2 }}>@{customer.username}</p>
                    </div>
                    {customer.upcomingBookings > 0 && <span className="badge badge-success">{customer.upcomingBookings} upcoming</span>}
                  </div>
                  <dl className="summary-list" style={{ marginTop: 10 }}>
                    <div className="summary-row"><dt>Total bookings</dt><dd>{customer.totalBookings}</dd></div>
                    <div className="summary-row"><dt>Completed</dt><dd>{customer.completedBookings}</dd></div>
                    <div className="summary-row"><dt>Total spent</dt><dd>{formatMoney(customer.totalSpentKobo)}</dd></div>
                    <div className="summary-row"><dt>Last visit</dt><dd>{customer.lastVisitAt ? formatDate(customer.lastVisitAt) : "—"}</dd></div>
                    {customer.nextAppointmentAt && <div className="summary-row"><dt>Next appointment</dt><dd>{formatDateTime(customer.nextAppointmentAt)}</dd></div>}
                    {customer.phoneNumber && (
                      <div className="summary-row"><dt>Phone</dt><dd><a className="app-link" href={`tel:${customer.phoneNumber}`}>{customer.phoneNumber}</a></dd></div>
                    )}
                  </dl>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
