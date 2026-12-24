"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest, ApiError } from "@/app/lib/api";
import { formatMoney } from "@/app/lib/onboarding-client";
import { Icon } from "./Icons";

export type BookableService = {
  id: string;
  name: string;
  price: number;
  pricingType: string;
  currency: string;
  durationMinutes: number;
};

type Slot = { startAt: string; endAt: string; staffId: string | null };

function dateInputValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function timeLabel(value: string, timezone: string) {
  try {
    return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: timezone });
  } catch {
    return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
}

export function BookingPanel({
  vendorId,
  services,
  timezone,
  preselectServiceId,
}: {
  vendorId: string;
  services: BookableService[];
  timezone: string;
  preselectServiceId?: string;
}) {
  const today = useMemo(() => dateInputValue(new Date()), []);
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [date, setDate] = useState(() => { const next = new Date(); next.setDate(next.getDate() + 1); return dateInputValue(next); });
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotKey, setSlotKey] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedService = services.find((service) => service.id === serviceId) ?? services[0];
  const selectedSlot = useMemo(() => slots.find((slot) => slot.startAt === slotKey) ?? null, [slots, slotKey]);

  useEffect(() => {
    if (preselectServiceId && services.some((service) => service.id === preselectServiceId)) setServiceId(preselectServiceId);
  }, [preselectServiceId, services]);

  useEffect(() => {
    if (services.length && !services.some((service) => service.id === serviceId)) setServiceId(services[0]!.id);
  }, [services, serviceId]);

  useEffect(() => {
    if (!vendorId || !serviceId || !date) return;
    let cancelled = false;
    setLoadingSlots(true);
    setSlotError("");
    setSlots([]);
    setSlotKey("");
    const params = new URLSearchParams({ vendorId, serviceId, date });
    apiRequest<{ slots: Slot[] }>(`/v1/availability/slots?${params.toString()}`)
      .then((result) => {
        if (!cancelled) setSlots(result.data.slots);
      })
      .catch((reason) => {
        if (!cancelled) setSlotError(reason instanceof Error ? reason.message : "Could not load available times.");
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vendorId, serviceId, date]);

  const book = async () => {
    if (!selectedService || !selectedSlot) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const hold = await apiRequest<{ token: string }>("/v1/bookings/holds", {
        method: "POST",
        body: JSON.stringify({ serviceId: selectedService.id, startAt: selectedSlot.startAt, ...(selectedSlot.staffId ? { staffId: selectedSlot.staffId } : {}) }),
      });
      const booking = await apiRequest<{ id: string; depositAmount: number; status: string }>("/v1/bookings", {
        method: "POST",
        body: JSON.stringify({ serviceId: selectedService.id, startAt: selectedSlot.startAt, timezone, holdToken: hold.data.token }),
      });
      if (booking.data.depositAmount > 0) {
        const payment = await apiRequest<{ checkoutUrl: string }>("/v1/payments/initialize", {
          method: "POST",
          body: JSON.stringify({ bookingId: booking.data.id, callbackUrl: window.location.href }),
        });
        window.location.assign(payment.data.checkoutUrl);
        return;
      }
      setNotice("Your appointment is booked! You can see it in Appointments.");
      setSlots([]);
      setSlotKey("");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        window.location.assign(`/auth?mode=sign-in&returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
        return;
      }
      setError(reason instanceof Error ? reason.message : "Could not book this appointment. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="booking-panel" id="booking" aria-labelledby="booking-panel-heading">
      <h3 id="booking-panel-heading">Book an appointment</h3>
      {services.length === 0 || !selectedService ? (
        <p className="field-hint">This professional hasn&apos;t listed any bookable services yet.</p>
      ) : (
        <>
          {notice && <p className="alert alert-success" role="status">{notice}</p>}
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          <label className="field">
            Service
            <select value={selectedService.id} onChange={(event) => setServiceId(event.target.value)}>
              {services.map((service) => (
                <option key={service.id} value={service.id}>{service.name} — {service.pricingType === "CONSULTATION" ? "Price on consultation" : formatMoney(service.price, service.currency)}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Date
            <input type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <div>
            <p className="field-hint" style={{ marginBottom: 7, fontWeight: 600 }}>Available times ({timezone})</p>
            {loadingSlots ? (
              <div className="loading-stack" style={{ gap: 8 }}><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /></div>
            ) : slotError ? (
              <p className="alert alert-error" role="alert">{slotError}</p>
            ) : slots.length === 0 ? (
              <p className="field-hint">No available times on this date. Try another day.</p>
            ) : (
              <div className="slot-grid" role="group" aria-label="Available appointment times">
                {slots.map((slot) => (
                  <button
                    key={slot.startAt}
                    type="button"
                    className={`slot-chip${slotKey === slot.startAt ? " selected" : ""}`}
                    aria-pressed={slotKey === slot.startAt}
                    onClick={() => setSlotKey(slot.startAt)}
                  >
                    {timeLabel(slot.startAt, timezone)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <div>
              <p className="row-title">{selectedService.pricingType === "CONSULTATION" ? "Price on consultation" : formatMoney(selectedService.price, selectedService.currency)}</p>
              <p className="row-meta">{selectedService.durationMinutes} minutes{selectedService.pricingType === "STARTING_FROM" ? " · starting price" : ""}</p>
            </div>
            <button type="button" className="btn btn-primary" disabled={busy || !selectedSlot} onClick={() => void book()}>
              <Icon name="calendar" size={16} />
              {busy ? "Booking…" : "Book appointment"}
            </button>
          </div>
          <p className="field-hint">A deposit may be requested to confirm your appointment. You&apos;ll see the exact amount before paying.</p>
        </>
      )}
    </section>
  );
}
