"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { BOOKING_STATUS_LABELS, formatDateTime, formatMoney, type StaffRecord } from "@/app/lib/onboarding-client";
import { Icon } from "../Icons";

type BookingRow = {
  id: string;
  status: string;
  startAt: string;
  endAt: string;
  price: number;
  depositAmount: number;
  currency: string;
  timezone: string;
  staffId?: string | null;
  customerNote?: string | null;
  cancellationReason?: string | null;
  customer: { name: string; username: string; image: string | null };
  service: { name: string; durationMinutes: number };
  staff?: { id: string; name: string } | null;
  location?: { name: string; city: string } | null;
  payments?: { id: string; status: string; type: string }[];
};

const FILTERS = [
  { key: "all", label: "All", statuses: [] as string[] },
  { key: "pending", label: "Requests", statuses: ["PENDING_PAYMENT"] },
  { key: "upcoming", label: "Confirmed", statuses: ["CONFIRMED"] },
  { key: "completed", label: "Completed", statuses: ["COMPLETED"] },
  { key: "cancelled", label: "Cancelled", statuses: ["CANCELLED", "REJECTED", "NO_SHOW"] },
];

function dateKey(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function ProviderAppointments({ variant }: { variant: "professional" | "business" }) {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [monthCursor, setMonthCursor] = useState(() => { const now = new Date(); return { year: now.getFullYear(), month: now.getMonth() }; });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ booking: BookingRow; status: "CANCELLED" | "REJECTED" | "NO_SHOW" | "COMPLETED" } | null>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loads: Promise<unknown>[] = [
      apiRequest<BookingRow[]>("/v1/vendors/me/bookings?limit=50").then((result) => {
        if (!cancelled) setBookings(result.data);
      }),
    ];
    if (variant === "business") {
      loads.push(apiRequest<{ members: StaffRecord[] }>("/v1/onboarding/team").then((result) => {
        if (!cancelled) setStaff(result.data.members.filter((member) => member.status !== "REMOVED"));
      }).catch(() => undefined));
    }
    Promise.all(loads)
      .catch((reasonError) => {
        if (!cancelled) setError(reasonError instanceof Error ? reasonError.message : "Could not load appointments.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [variant]);

  const updateBooking = async (booking: BookingRow, payload: { status?: string; staffId?: string | null; cancellationReason?: string }) => {
    setBusyId(booking.id);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ booking: BookingRow }>(`/v1/onboarding/provider/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setBookings((current) => current.map((item) => (item.id === booking.id ? { ...item, ...result.data.booking, payments: item.payments } : item)));
      setNotice(payload.status ? `Appointment marked as ${(BOOKING_STATUS_LABELS[payload.status] ?? payload.status).toLowerCase()}.` : "Appointment updated.");
    } catch (reasonError) {
      setError(reasonError instanceof Error ? reasonError.message : "Could not update this appointment.");
    } finally {
      setBusyId(null);
      setConfirm(null);
      setReason("");
    }
  };

  const visible = useMemo(() => {
    const statuses = FILTERS.find((item) => item.key === filter)?.statuses ?? [];
    return bookings.filter((booking) => {
      if (statuses.length && !statuses.includes(booking.status)) return false;
      if (selectedDate && dateKey(booking.startAt) !== selectedDate) return false;
      return true;
    });
  }, [bookings, filter, selectedDate]);

  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const booking of bookings) {
      if (!["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status)) continue;
      const key = dateKey(booking.startAt);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [bookings]);

  const calendarCells = useMemo(() => {
    const first = new Date(monthCursor.year, monthCursor.month, 1);
    const daysInMonth = new Date(monthCursor.year, monthCursor.month + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(`${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    }
    return cells;
  }, [monthCursor]);

  const statusTone = (status: string) => (status === "CONFIRMED" ? "badge-success" : status === "PENDING_PAYMENT" ? "badge-warn" : status === "COMPLETED" ? "badge" : "badge-danger");

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /><div className="skeleton skeleton-block" /></div>;
  }

  return (
    <>
      {notice && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span>{notice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setNotice("")}><Icon name="close" size={15} /></button>
        </div>
      )}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div className="tabs" style={{ margin: 0, flex: 1, minWidth: 240 }}>
          {FILTERS.map((item) => (
            <button key={item.key} type="button" className={`tab${filter === item.key ? " active" : ""}`} onClick={() => setFilter(item.key)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="segmented" role="tablist" aria-label="Appointment view">
          <button type="button" role="tab" aria-selected={view === "list"} className={view === "list" ? "active" : undefined} onClick={() => setView("list")}>List</button>
          <button type="button" role="tab" aria-selected={view === "calendar"} className={view === "calendar" ? "active" : undefined} onClick={() => setView("calendar")}>Calendar</button>
        </div>
      </div>

      {view === "calendar" && (
        <section className="panel" style={{ marginBottom: 14 }}>
          <div className="panel-head">
            <h2>{new Date(monthCursor.year, monthCursor.month, 1).toLocaleString("en", { month: "long", year: "numeric" })}</h2>
            <div className="dash-actions">
              {selectedDate && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedDate(null)}>Clear day filter</button>}
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonthCursor((current) => current.month === 0 ? { year: current.year - 1, month: 11 } : { ...current, month: current.month - 1 })}><Icon name="back" size={15} /></button>
              <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonthCursor((current) => current.month === 11 ? { year: current.year + 1, month: 0 } : { ...current, month: current.month + 1 })}><Icon name="arrow" size={15} /></button>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <span key={day} className="field-hint" style={{ textAlign: "center", fontWeight: 700 }}>{day}</span>
            ))}
            {calendarCells.map((key, index) => key ? (
              <button
                key={key}
                type="button"
                className={`slot-chip${selectedDate === key ? " selected" : ""}`}
                style={{ minHeight: 48, display: "grid", gap: 2, justifyItems: "center", alignContent: "center" }}
                onClick={() => setSelectedDate(selectedDate === key ? null : key)}
                aria-pressed={selectedDate === key}
              >
                <span>{Number(key.slice(-2))}</span>
                {countsByDate.get(key) ? <span style={{ fontSize: 9.5 }}>{countsByDate.get(key)} appt{countsByDate.get(key) === 1 ? "" : "s"}</span> : null}
              </button>
            ) : <span key={`empty-${index}`} />)}
          </div>
        </section>
      )}

      {selectedDate && <p className="field-hint" style={{ marginBottom: 10 }}>Showing appointments on {selectedDate}. <button type="button" className="link-button" onClick={() => setSelectedDate(null)}>Show all dates</button></p>}

      {visible.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="calendar" size={22} /></span>
            <h3>No appointments here yet</h3>
            <p>{filter === "pending" ? "Booking requests waiting for your confirmation will show up here." : "When customers book your services, you'll be able to manage them here."}</p>
          </div>
        </div>
      ) : (
        visible.map((booking) => {
          const payment = booking.payments?.find((item) => item.type === "DEPOSIT") ?? booking.payments?.[0];
          const busy = busyId === booking.id;
          const isBusiness = variant === "business";
          const assignable = isBusiness ? staff.filter((member) => member.status !== "REMOVED" && member.isActive !== false) : [];
          return (
            <article key={booking.id} className="booking-card">
              <div className="booking-top">
                <div style={{ display: "flex", gap: 11, alignItems: "center" }}>
                  <div className="avatar avatar-sm">{booking.customer.image ? <img src={booking.customer.image} alt="" /> : booking.customer.name.slice(0, 1).toUpperCase()}</div>
                  <div>
                    <h3>{booking.service.name}</h3>
                    <p>{booking.customer.name} (@{booking.customer.username}) · {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</p>
                  </div>
                </div>
                <span className={`badge ${statusTone(booking.status)}`}>{BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</span>
              </div>
              <div className="booking-meta">
                <span><Icon name="calendar" size={14} /> {formatDateTime(booking.startAt, booking.timezone)}</span>
                <span><Icon name="clock" size={14} /> {booking.service.durationMinutes} min</span>
                <span><Icon name="wallet" size={14} /> {formatMoney(booking.price, booking.currency)} · deposit {formatMoney(booking.depositAmount, booking.currency)}</span>
                {payment && <span>Payment: {payment.status.toLowerCase()}</span>}
                {booking.location && <span><Icon name="pin" size={14} /> {booking.location.name}</span>}
                {booking.staff && <span>Staff: {booking.staff.name}</span>}
              </div>
              {booking.customerNote && <p className="row-meta" style={{ marginTop: 10 }}>Customer note: {booking.customerNote}</p>}
              {booking.cancellationReason && ["CANCELLED", "REJECTED"].includes(booking.status) && <p className="row-meta" style={{ marginTop: 6 }}>Reason: {booking.cancellationReason}</p>}
              <div className="booking-actions">
                {booking.status === "PENDING_PAYMENT" && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void updateBooking(booking, { status: "CONFIRMED" })}>Accept request</button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => { setConfirm({ booking, status: "REJECTED" }); setReason(""); }}>Decline</button>
                  </>
                )}
                {booking.status === "CONFIRMED" && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void updateBooking(booking, { status: "COMPLETED" })}>Mark completed</button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => { setConfirm({ booking, status: "CANCELLED" }); setReason(""); }}>Cancel</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setConfirm({ booking, status: "NO_SHOW" }); setReason(""); }}>No show</button>
                  </>
                )}
                {booking.status === "PENDING_PAYMENT" && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setConfirm({ booking, status: "CANCELLED" }); setReason(""); }}>Cancel</button>
                )}
                {isBusiness && ["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status) && assignable.length > 0 && (
                  <label className="field-inline">
                    Staff
                    <select
                      value={booking.staffId ?? ""}
                      disabled={busy}
                      aria-label={`Assign staff for ${booking.service.name}`}
                      style={{ minHeight: 34, border: "1px solid var(--line)", borderRadius: 999, padding: "0 10px", background: "#fff", fontSize: 12 }}
                      onChange={(event) => void updateBooking(booking, { staffId: event.target.value || null })}
                    >
                      <option value="">Unassigned</option>
                      {assignable.map((member) => (
                        <option key={member.id} value={member.id}>{member.name}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </article>
          );
        })
      )}

      {confirm && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="booking-confirm-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="booking-confirm-heading">
                  {confirm.status === "CANCELLED" ? "Cancel this appointment?" : confirm.status === "REJECTED" ? "Decline this request?" : confirm.status === "NO_SHOW" ? "Mark as no show?" : "Complete this appointment?"}
                </h2>
                <p>{confirm.booking.service.name} with {confirm.booking.customer.name} on {formatDateTime(confirm.booking.startAt, confirm.booking.timezone)}.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setConfirm(null)}><Icon name="close" size={16} /></button>
            </div>
            {["CANCELLED", "REJECTED"].includes(confirm.status) && (
              <label className="field">
                Reason <span className="field-hint">(optional, shared with the customer)</span>
                <input value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Let the customer know why" />
              </label>
            )}
            <p className="confirm-copy" style={{ marginTop: 10 }}>
              {confirm.status === "COMPLETED" ? "The customer will be able to leave a review." : "The customer will be notified of this change."}
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setConfirm(null)}>Keep as is</button>
              <button
                type="button"
                className={`btn ${confirm.status === "COMPLETED" ? "btn-primary" : "btn-danger"}`}
                disabled={busyId === confirm.booking.id}
                onClick={() => void updateBooking(confirm.booking, { status: confirm.status, ...(reason.trim() ? { cancellationReason: reason.trim() } : {}) })}
              >
                {busyId === confirm.booking.id ? "Updating…" : confirm.status === "COMPLETED" ? "Mark completed" : confirm.status === "CANCELLED" ? "Cancel appointment" : confirm.status === "REJECTED" ? "Decline request" : "Mark no show"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
