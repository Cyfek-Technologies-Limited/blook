"use client";

import { DAY_LABELS, type HourRecord } from "@/app/lib/onboarding-client";

export function HoursEditor({ hours, onChange }: { hours: HourRecord[]; onChange: (next: HourRecord[]) => void }) {
  const byDay = new Map(hours.map((hour) => [hour.dayOfWeek, hour]));
  const rows: HourRecord[] = DAY_LABELS.map((_, day) => byDay.get(day) ?? {
    dayOfWeek: day,
    isClosed: day === 0,
    openTime: "09:00",
    closeTime: "18:00",
    breakStart: null,
    breakEnd: null,
  });

  const update = (day: number, patch: Partial<HourRecord>) => {
    onChange(rows.map((row) => (row.dayOfWeek === day ? { ...row, ...patch } : row)));
  };

  return (
    <div className="day-list">
      {rows.map((row) => {
        const hasBreak = Boolean(row.breakStart && row.breakEnd);
        return (
          <div key={row.dayOfWeek} className="day-row">
            <div className="day-row-top">
              <strong>{DAY_LABELS[row.dayOfWeek]}</strong>
              <div className="chip-row" style={{ gap: 12 }}>
                <label className="switch">
                  <input type="checkbox" checked={!row.isClosed} onChange={(event) => update(row.dayOfWeek, { isClosed: !event.target.checked })} />
                  Available
                </label>
                {!row.isClosed && (
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={hasBreak}
                      onChange={(event) => update(row.dayOfWeek, event.target.checked ? { breakStart: "13:00", breakEnd: "14:00" } : { breakStart: null, breakEnd: null })}
                    />
                    Break
                  </label>
                )}
              </div>
            </div>
            {!row.isClosed && (
              <div className={`day-times${hasBreak ? " break" : ""}`}>
                <label>
                  Opens
                  <input type="time" step={900} value={row.openTime} aria-label={`${DAY_LABELS[row.dayOfWeek]} opening time`} onChange={(event) => update(row.dayOfWeek, { openTime: event.target.value })} />
                </label>
                <label>
                  Closes
                  <input type="time" step={900} value={row.closeTime} aria-label={`${DAY_LABELS[row.dayOfWeek]} closing time`} onChange={(event) => update(row.dayOfWeek, { closeTime: event.target.value })} />
                </label>
                {hasBreak && (
                  <>
                    <label>
                      Break from
                      <input type="time" step={900} value={row.breakStart ?? ""} aria-label={`${DAY_LABELS[row.dayOfWeek]} break start`} onChange={(event) => update(row.dayOfWeek, { breakStart: event.target.value || null })} />
                    </label>
                    <label>
                      Break to
                      <input type="time" step={900} value={row.breakEnd ?? ""} aria-label={`${DAY_LABELS[row.dayOfWeek]} break end`} onChange={(event) => update(row.dayOfWeek, { breakEnd: event.target.value || null })} />
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
