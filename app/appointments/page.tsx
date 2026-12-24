"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiRequest, ApiError } from "@/app/lib/api";
import { BOOKING_STATUS_LABELS, formatDateTime, formatMoney, providerProfilePath } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { Icon } from "@/app/components/Icons";

type BookingItem = {
  id: string;
  status: keyof typeof BOOKING_STATUS_LABELS;
  startAt: string;
  endAt: string;
  price: number;
  depositAmount: number;
  currency: string;
  timezone: string;
  cancellationReason?: string | null;
  createdAt: string;
  service: { name: string; durationMinutes: number };
  vendor: { id: string; slug: string; businessName: string; profileImage: string | null; profileType?: string };
  location?: { name: string; address: string; city: string; state: string } | null;
  payments?: { id: string; status: string; amount: number; type: string }[];
  review?: { id: string; rating: number; comment?: string | null } | null;
};

const TABS = [
  { key: "upcoming", label: "Upcoming", statuses: ["CONFIRMED"] },
  { key: "pending", label: "Pending", statuses: ["PENDING_PAYMENT"] },
  { key: "completed", label: "Completed", statuses: ["COMPLETED"] },
  { key: "cancelled", label: "Cancelled", statuses: ["CANCELLED", "REJECTED", "NO_SHOW"] },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function AppointmentsPage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <AppointmentsContent />
      </CustomerShell>
    </AccountGate>
  );
}

function AppointmentsContent() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<TabKey>("upcoming");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [reviewTarget, setReviewTarget] = useState<BookingItem | null>(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest<BookingItem[]>("/v1/bookings?limit=50")
      .then((result) => {
        if (!cancelled) setBookings(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your appointments.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const statuses = TABS.find((item) => item.key === tab)?.statuses ?? [];
    return bookings.filter((booking) => (statuses as readonly string[]).includes(booking.status));
  }, [bookings, tab]);

  const counts = useMemo(() => {
    const result: Record<TabKey, number> = { upcoming: 0, pending: 0, completed: 0, cancelled: 0 };
    for (const item of TABS) result[item.key] = bookings.filter((booking) => (item.statuses as readonly string[]).includes(booking.status)).length;
    return result;
  }, [bookings]);

  const payDeposit = async (booking: BookingItem) => {
    setBusyId(booking.id);
    setError("");
    try {
      const result = await apiRequest<{ checkoutUrl: string }>("/v1/payments/initialize", {
        method: "POST",
        body: JSON.stringify({ bookingId: booking.id, callbackUrl: window.location.href }),
      });
      window.location.assign(result.data.checkoutUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start the payment. Please try again.");
      setBusyId(null);
    }
  };

  const cancelBooking = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    setError("");
    try {
      await apiRequest(`/v1/bookings/${encodeURIComponent(cancelTarget.id)}`, { method: "PATCH", body: JSON.stringify({ cancellationReason: "Cancelled by customer" }) });
      setBookings((current) => current.map((booking) => (booking.id === cancelTarget.id ? { ...booking, status: "CANCELLED" } : booking)));
      setCancelTarget(null);
      setNotice("Your appointment has been cancelled.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel the appointment.");
    } finally {
      setBusyId(null);
    }
  };

  const submitReview = async () => {
    if (!reviewTarget) return;
    setBusyId(reviewTarget.id);
    setError("");
    try {
      await apiRequest("/v1/reviews", { method: "POST", body: JSON.stringify({ bookingId: reviewTarget.id, rating: Number(rating), comment: comment.trim() || undefined }) });
      setBookings((current) => current.map((booking) => (booking.id === reviewTarget.id ? { ...booking, review: { id: "new", rating: Number(rating), comment: comment.trim() || null } } : booking)));
      setReviewTarget(null);
      setRating("5");
      setComment("");
      setNotice("Thanks — your review has been published.");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) setError("You have already reviewed this appointment.");
      else setError(reason instanceof Error ? reason.message : "Could not submit your review.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      {notice && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span>{notice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss message" onClick={() => setNotice("")}><Icon name="close" size={15} /></button>
        </div>
      )}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <div className="tabs" role="tablist" aria-label="Appointment status">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className={`tab${tab === item.key ? " active" : ""}`} onClick={() => setTab(item.key)}>
            {item.label}{counts[item.key] > 0 ? ` (${counts[item.key]})` : ""}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="loading-stack">
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      ) : visible.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="calendar" size={22} /></span>
            <h3>You don&apos;t have any {tab === "upcoming" ? "upcoming" : tab} appointments yet</h3>
            <p>When you book a professional or salon on Blook, every detail and payment status will show up here.</p>
            <Link href="/discover" className="btn btn-primary btn-sm">Discover beauty professionals</Link>
          </div>
        </div>
      ) : (
        <div>
          {visible.map((booking) => {
            const payment = booking.payments?.find((item) => item.type === "DEPOSIT") ?? booking.payments?.[0];
            const statusTone = ["CONFIRMED"].includes(booking.status) ? "badge-success" : ["PENDING_PAYMENT"].includes(booking.status) ? "badge-warn" : ["CANCELLED", "REJECTED", "NO_SHOW"].includes(booking.status) ? "badge-danger" : "badge";
            return (
              <article key={booking.id} className="booking-card">
                <div className="booking-top">
                  <div>
                    <h3>{booking.service.name}</h3>
                    <p>{booking.vendor.businessName} · {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</p>
                  </div>
                  <span className={`badge ${statusTone}`}>{BOOKING_STATUS_LABELS[booking.status] ?? booking.status}</span>
                </div>
                <div className="booking-meta">
                  <span><Icon name="calendar" size={14} /> {formatDateTime(booking.startAt, booking.timezone)}</span>
                  <span><Icon name="clock" size={14} /> {booking.service.durationMinutes} min</span>
                  <span><Icon name="wallet" size={14} /> {formatMoney(booking.price, booking.currency)}{booking.depositAmount > 0 ? ` · deposit ${formatMoney(booking.depositAmount, booking.currency)}` : ""}</span>
                  {payment && <span>Payment: {payment.status.toLowerCase()}</span>}
                  {booking.location && <span><Icon name="pin" size={14} /> {[booking.location.name, booking.location.city].filter(Boolean).join(", ")}</span>}
                </div>
                {booking.status === "COMPLETED" && booking.review && (
                  <p className="row-meta" style={{ marginTop: 10 }}>Your review: <span className="review-stars" aria-label={`${booking.review.rating} out of 5 stars`}>{"★".repeat(booking.review.rating)}{"☆".repeat(5 - booking.review.rating)}</span></p>
                )}
                {booking.cancellationReason && ["CANCELLED", "REJECTED"].includes(booking.status) && (
                  <p className="row-meta" style={{ marginTop: 10 }}>Reason: {booking.cancellationReason}</p>
                )}
                <div className="booking-actions">
                  <Link href={providerProfilePath({ profileType: booking.vendor.profileType, slug: booking.vendor.slug })} className="btn btn-outline btn-sm">View {booking.vendor.profileType === "PROFESSIONAL" ? "professional" : "salon"}</Link>
                  {booking.status === "PENDING_PAYMENT" && booking.depositAmount > 0 && (
                    <button type="button" className="btn btn-primary btn-sm" disabled={busyId === booking.id} onClick={() => void payDeposit(booking)}>
                      {busyId === booking.id ? "Starting…" : `Pay deposit ${formatMoney(booking.depositAmount, booking.currency)}`}
                    </button>
                  )}
                  {["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status) && (
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === booking.id} onClick={() => setCancelTarget(booking)}>Cancel appointment</button>
                  )}
                  {booking.status === "COMPLETED" && !booking.review && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => { setReviewTarget(booking); setRating("5"); setComment(""); }}>Leave a review</button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {cancelTarget && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="cancel-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="cancel-heading">Cancel this appointment?</h2>
                <p>{cancelTarget.service.name} with {cancelTarget.vendor.businessName} on {formatDateTime(cancelTarget.startAt, cancelTarget.timezone)}.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setCancelTarget(null)}><Icon name="close" size={16} /></button>
            </div>
            <p className="confirm-copy">Cancelling releases your slot. Refund eligibility depends on the professional&apos;s cancellation policy.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)}>Keep appointment</button>
              <button type="button" className="btn btn-danger" disabled={busyId === cancelTarget.id} onClick={() => void cancelBooking()}>{busyId === cancelTarget.id ? "Cancelling…" : "Cancel appointment"}</button>
            </div>
          </div>
        </div>
      )}

      {reviewTarget && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="review-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="review-heading">Leave a review</h2>
                <p>{reviewTarget.service.name} with {reviewTarget.vendor.businessName}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setReviewTarget(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="form-grid">
              <label className="field">
                Rating
                <select value={rating} onChange={(event) => setRating(event.target.value)}>
                  <option value="5">5 — Excellent</option>
                  <option value="4">4 — Very good</option>
                  <option value="3">3 — Good</option>
                  <option value="2">2 — Fair</option>
                  <option value="1">1 — Poor</option>
                </select>
              </label>
              <label className="field">
                Comment <span className="field-hint">(optional)</span>
                <textarea maxLength={3000} value={comment} placeholder="How was your experience?" onChange={(event) => setComment(event.target.value)} />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setReviewTarget(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={busyId === reviewTarget.id} onClick={() => void submitReview()}>{busyId === reviewTarget.id ? "Publishing…" : "Publish review"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
