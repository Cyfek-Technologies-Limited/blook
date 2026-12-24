"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { DAY_LABELS, defaultHours, formatDate, type HourRecord } from "@/app/lib/onboarding-client";
import { HoursEditor } from "../HoursEditor";
import { Icon } from "../Icons";

type ExceptionRecord = { id: string; date: string; openTime: string | null; closeTime: string | null; isClosed: boolean; reason: string | null };

export function ProviderAvailability() {
  const [hours, setHours] = useState<HourRecord[]>(defaultHours());
  const [exceptions, setExceptions] = useState<ExceptionRecord[]>([]);
  const [timezone, setTimezone] = useState("Africa/Lagos");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [blockDate, setBlockDate] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [addingBlock, setAddingBlock] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<{ hours: HourRecord[]; exceptions: ExceptionRecord[] }>("/v1/vendors/me/availability"),
      apiRequest<{ timezone: string }>("/v1/vendors/me").catch(() => null),
    ])
      .then(([availability, vendor]) => {
        if (cancelled) return;
        const base = defaultHours();
        setHours(base.map((day) => availability.data.hours.find((hour) => hour.dayOfWeek === day.dayOfWeek) ?? day));
        setExceptions(availability.data.exceptions ?? []);
        if (vendor?.data?.timezone) setTimezone(vendor.data.timezone);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your availability.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveHours = async () => {
    setError("");
    setNotice("");
    for (const hour of hours) {
      if (hour.isClosed) continue;
      if (!hour.openTime || !hour.closeTime || hour.openTime >= hour.closeTime) { setError(`${DAY_LABELS[hour.dayOfWeek]} closing time must be after opening time.`); return; }
      if ((hour.breakStart && !hour.breakEnd) || (!hour.breakStart && hour.breakEnd)) { setError(`Add both a break start and end for ${DAY_LABELS[hour.dayOfWeek]}.`); return; }
    }
    setSaving(true);
    try {
      const payload = hours.map((hour) => ({
        dayOfWeek: hour.dayOfWeek,
        isClosed: hour.isClosed,
        openTime: hour.openTime || "09:00",
        closeTime: hour.closeTime || "18:00",
        breakStart: hour.isClosed ? null : hour.breakStart || null,
        breakEnd: hour.isClosed ? null : hour.breakEnd || null,
      }));
      await apiRequest("/v1/vendors/me/availability", { method: "PUT", body: JSON.stringify(payload) });
      setNotice("Working hours saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your working hours.");
    } finally {
      setSaving(false);
    }
  };

  const addBlock = async () => {
    if (!blockDate) { setError("Choose a date to block."); return; }
    setAddingBlock(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<ExceptionRecord>("/v1/vendors/me/availability/exceptions", {
        method: "POST",
        body: JSON.stringify({ date: blockDate, isClosed: true, reason: blockReason.trim() || undefined }),
      });
      setExceptions((current) => [...current.filter((item) => item.id !== result.data.id && item.date.slice(0, 10) !== blockDate), result.data].sort((a, b) => a.date.localeCompare(b.date)));
      setBlockDate("");
      setBlockReason("");
      setNotice("Date blocked. Customers won't be able to book that day.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not block that date.");
    } finally {
      setAddingBlock(false);
    }
  };

  const removeBlock = async (id: string) => {
    setError("");
    try {
      await apiRequest(`/v1/availability/exceptions/${encodeURIComponent(id)}`, { method: "DELETE" });
      setExceptions((current) => current.filter((item) => item.id !== id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove that blocked date.");
    }
  };

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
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

      <div className="dash-head">
        <div>
          <h1 className="dash-title">Availability</h1>
          <p className="dash-sub">Set your weekly hours and block dates you can&apos;t take appointments. Times are shown in {timezone}.</p>
        </div>
      </div>

      <div className="dash-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Weekly working hours</h2>
            <span>Use 24-hour times</span>
          </div>
          <HoursEditor hours={hours} onChange={setHours} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveHours()}>{saving ? "Saving…" : "Save working hours"}</button>
          </div>
        </section>

        <div className="dash-stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Block a date</h2>
              <span>Holidays, travel, rest days</span>
            </div>
            <p className="panel-sub">Blocked dates override your weekly hours for that day.</p>
            <div className="form-grid">
              <label className="field">
                Date
                <input type="date" value={blockDate} onChange={(event) => setBlockDate(event.target.value)} />
              </label>
              <label className="field">
                Reason <span className="field-hint">(optional)</span>
                <input value={blockReason} maxLength={300} placeholder="e.g. Public holiday" onChange={(event) => setBlockReason(event.target.value)} />
              </label>
              <button type="button" className="btn btn-dark" disabled={addingBlock || !blockDate} onClick={() => void addBlock()}>{addingBlock ? "Blocking…" : "Block date"}</button>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Blocked dates</h2>
              <span>{exceptions.length} upcoming</span>
            </div>
            {exceptions.length === 0 ? (
              <p className="field-hint">You haven&apos;t blocked any dates. One-off exceptions you add will appear here.</p>
            ) : (
              exceptions.map((item) => (
                <div key={item.id} className="list-row">
                  <div className="list-row-main">
                    <p className="row-title">{formatDate(item.date)}</p>
                    <p className="row-meta">{item.isClosed ? "Closed all day" : "Custom hours"}{item.reason ? ` · ${item.reason}` : ""}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void removeBlock(item.id)}>Remove</button>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </>
  );
}
