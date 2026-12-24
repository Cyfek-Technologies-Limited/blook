"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { DAY_SHORT, defaultHours, formatDate, formatHour, type HourRecord, type StaffRecord } from "@/app/lib/onboarding-client";
import { HoursEditor } from "../HoursEditor";
import { Icon } from "../Icons";

type TeamResponse = { role: "OWNER" | "MANAGER"; members: StaffRecord[] };
type VendorServices = { slug: string; services: { id: string; name: string; isActive: boolean }[] };
type InviteResult = { member: StaffRecord; inviteUrl: string; emailed: boolean };

function normalizeHours(hours: HourRecord[] | undefined | null): HourRecord[] {
  const base = defaultHours();
  if (!hours?.length) return base;
  return base.map((day) => {
    const found = hours.find((hour) => hour.dayOfWeek === day.dayOfWeek);
    return found ? { dayOfWeek: found.dayOfWeek, isClosed: found.isClosed, openTime: found.openTime, closeTime: found.closeTime, breakStart: found.breakStart ?? null, breakEnd: found.breakEnd ?? null } : day;
  });
}

export function BusinessTeam() {
  const [role, setRole] = useState<"OWNER" | "MANAGER">("OWNER");
  const [members, setMembers] = useState<StaffRecord[]>([]);
  const [services, setServices] = useState<{ id: string; name: string; isActive: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [serviceDrafts, setServiceDrafts] = useState<Record<string, string[]>>({});
  const [hoursDrafts, setHoursDrafts] = useState<Record<string, HourRecord[]>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffRecord | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: "", email: "", phoneNumber: "", title: "", role: "STAFF" as "STAFF" | "MANAGER" });
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [lastInvite, setLastInvite] = useState<{ name: string; email: string; inviteUrl: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    const [teamResult, vendorResult] = await Promise.all([
      apiRequest<TeamResponse>("/v1/onboarding/team"),
      apiRequest<VendorServices>("/v1/vendors/me"),
    ]);
    setRole(teamResult.data.role);
    setMembers(teamResult.data.members);
    setServices(vendorResult.data.services ?? []);
    return teamResult.data;
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<TeamResponse>("/v1/onboarding/team"),
      apiRequest<VendorServices>("/v1/vendors/me"),
    ])
      .then(([teamResult, vendorResult]) => {
        if (cancelled) return;
        setRole(teamResult.data.role);
        setMembers(teamResult.data.members);
        setServices(vendorResult.data.services ?? []);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your team.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleExpand = (member: StaffRecord) => {
    setError("");
    if (expandedId === member.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(member.id);
    setServiceDrafts((current) => ({ ...current, [member.id]: member.services.map((service) => service.id) }));
    setHoursDrafts((current) => ({ ...current, [member.id]: normalizeHours(member.hours) }));
  };

  const sendInvite = async () => {
    setInviteError("");
    if (inviteForm.name.trim().length < 2) { setInviteError("Enter the staff member's name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteForm.email.trim())) { setInviteError("Enter a valid email address."); return; }
    setInviting(true);
    try {
      const result = await apiRequest<InviteResult>("/v1/onboarding/team/invite", {
        method: "POST",
        body: JSON.stringify({
          name: inviteForm.name.trim(),
          email: inviteForm.email.trim(),
          phoneNumber: inviteForm.phoneNumber.trim() || null,
          title: inviteForm.title.trim() || null,
          role: role === "OWNER" ? inviteForm.role : "STAFF",
        }),
      });
      setLastInvite({ name: result.data.member.name, email: result.data.member.email ?? inviteForm.email.trim(), inviteUrl: result.data.inviteUrl, emailed: result.data.emailed });
      setInviteOpen(false);
      setInviteForm({ name: "", email: "", phoneNumber: "", title: "", role: "STAFF" });
      setCopied(false);
      await load();
    } catch (reason) {
      setInviteError(reason instanceof Error ? reason.message : "Could not send the invitation.");
    } finally {
      setInviting(false);
    }
  };

  const saveRole = async (member: StaffRecord, nextRole: "STAFF" | "MANAGER") => {
    setSavingKey(`${member.id}-role`);
    setError("");
    try {
      const result = await apiRequest<{ member: StaffRecord }>(`/v1/onboarding/team/${encodeURIComponent(member.id)}`, { method: "PATCH", body: JSON.stringify({ role: nextRole }) });
      setMembers((current) => current.map((item) => (item.id === member.id ? result.data.member : item)));
      setNotice(`${member.name} is now a ${nextRole.toLowerCase()}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this role.");
    } finally {
      setSavingKey(null);
    }
  };

  const saveServices = async (member: StaffRecord) => {
    setSavingKey(`${member.id}-services`);
    setError("");
    try {
      const result = await apiRequest<{ member: StaffRecord }>(`/v1/onboarding/team/${encodeURIComponent(member.id)}/services`, {
        method: "PUT",
        body: JSON.stringify({ serviceIds: serviceDrafts[member.id] ?? [] }),
      });
      setMembers((current) => current.map((item) => (item.id === member.id ? result.data.member : item)));
      setNotice("Assigned services updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update assigned services.");
    } finally {
      setSavingKey(null);
    }
  };

  const saveAvailability = async (member: StaffRecord) => {
    setSavingKey(`${member.id}-hours`);
    setError("");
    const hours = normalizeHours(hoursDrafts[member.id] ?? member.hours);
    for (const hour of hours) {
      if (hour.isClosed) continue;
      if (!hour.openTime || !hour.closeTime || hour.openTime >= hour.closeTime) { setError(`${DAY_SHORT[hour.dayOfWeek]} closing time must be after opening time.`); setSavingKey(null); return; }
    }
    try {
      const result = await apiRequest<{ member: StaffRecord }>(`/v1/onboarding/team/${encodeURIComponent(member.id)}/availability`, {
        method: "PUT",
        body: JSON.stringify({ hours: hours.map((hour) => ({ ...hour, breakStart: hour.isClosed ? null : hour.breakStart || null, breakEnd: hour.isClosed ? null : hour.breakEnd || null })) }),
      });
      setMembers((current) => current.map((item) => (item.id === member.id ? result.data.member : item)));
      setNotice(`${member.name}'s schedule has been saved.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this schedule.");
    } finally {
      setSavingKey(null);
    }
  };

  const removeMember = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError("");
    try {
      await apiRequest(`/v1/onboarding/team/${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" });
      setNotice(deleteTarget.acceptedAt ? `${deleteTarget.name} was removed from your team. Their personal Blook account is untouched.` : "Invitation revoked.");
      setMembers((current) => current.filter((item) => item.id !== deleteTarget.id));
      if (expandedId === deleteTarget.id) setExpandedId(null);
      setDeleteTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove this team member.");
    } finally {
      setBusyId(null);
    }
  };

  const copyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically. Select and copy the link manually.");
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
      {lastInvite && (
        <div className="alert alert-info" role="status" style={{ marginBottom: 14, display: "block" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <span>
              Invitation for <strong>{lastInvite.name}</strong> ({lastInvite.email}) {lastInvite.emailed ? "was emailed." : "was created, but email delivery isn't configured — share this link."}
            </span>
            <button type="button" className="icon-btn" aria-label="Dismiss invitation link" onClick={() => setLastInvite(null)}><Icon name="close" size={15} /></button>
          </div>
          <div className="team-invite-link">
            <code>{lastInvite.inviteUrl}</code>
            <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => void copyInvite(lastInvite.inviteUrl)}>{copied ? "Copied" : "Copy invite link"}</button>
          </div>
        </div>
      )}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <div className="dash-head">
        <div>
          <h1 className="dash-title">Team</h1>
          <p className="dash-sub">Invite staff, assign roles and services, and set their schedules. Invitations expire after 7 days.</p>
        </div>
        <div className="dash-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setInviteOpen(true); setInviteError(""); }}><Icon name="plus" size={15} /> Invite team member</button>
        </div>
      </div>

      {members.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="users" size={22} /></span>
            <h3>Invite your first team member</h3>
            <p>Add stylists, technicians and managers so they can see their schedules and manage their appointments.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setInviteOpen(true); setInviteError(""); }}>Invite team member</button>
          </div>
        </div>
      ) : (
        <div className="dash-stack">
          {members.map((member) => {
            const expanded = expandedId === member.id;
            const active = Boolean(member.acceptedAt);
            const draftServiceIds = serviceDrafts[member.id] ?? member.services.map((service) => service.id);
            return (
              <article key={member.id} className="team-card">
                <div className="team-card-top">
                  <div className="avatar">{member.profileImage ? <img src={member.profileImage} alt="" /> : member.name.slice(0, 1).toUpperCase()}</div>
                  <div className="team-card-main">
                    <h3>{member.name}</h3>
                    <p>{member.title ? `${member.title} · ` : ""}{member.email ?? "No email"}{member.phoneNumber ? ` · ${member.phoneNumber}` : ""}</p>
                    <div className="chip-row" style={{ marginTop: 6 }}>
                      <span className={`badge ${active ? "badge-success" : "badge-warn"}`}>{active ? "Active" : "Invited"}</span>
                      <span className={`badge ${member.role === "MANAGER" ? "badge-dark" : ""}`}>{member.role === "MANAGER" ? "Manager" : "Staff"}</span>
                      {!active && member.inviteExpiresAt && <span className="badge">Expires {formatDate(member.inviteExpiresAt)}</span>}
                    </div>
                  </div>
                  <div className="dash-actions">
                    <button type="button" className="btn btn-outline btn-sm" aria-expanded={expanded} onClick={() => toggleExpand(member)}>{expanded ? "Close" : "Manage"}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleteTarget(member)}>{active ? "Remove" : "Revoke"}</button>
                  </div>
                </div>

                {expanded && (
                  <div className="team-expand">
                    {role === "OWNER" && (
                      <div>
                        <p className="ob-section-title">Role</p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                          <select
                            value={member.role}
                            aria-label={`Role for ${member.name}`}
                            style={{ minHeight: 38, border: "1px solid var(--line)", borderRadius: 10, padding: "0 10px", background: "#fff", fontSize: 12.5 }}
                            onChange={(event) => { const nextRole = event.target.value as "STAFF" | "MANAGER"; void saveRole(member, nextRole); }}
                            disabled={savingKey === `${member.id}-role`}
                          >
                            <option value="STAFF">Staff — own schedule &amp; appointments</option>
                            <option value="MANAGER">Manager — bookings, services &amp; schedules</option>
                          </select>
                          {savingKey === `${member.id}-role` && <span className="field-hint">Saving role…</span>}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="ob-section-title">Services they provide</p>
                      {services.length === 0 ? (
                        <p className="field-hint">Add services first, then you can assign them to team members.</p>
                      ) : (
                        <>
                          <div className="check-grid">
                            {services.filter((service) => service.isActive).map((service) => {
                              const checked = draftServiceIds.includes(service.id);
                              return (
                                <label key={service.id} className={`check-card${checked ? " checked" : ""}`}>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => setServiceDrafts((current) => ({
                                      ...current,
                                      [member.id]: checked ? draftServiceIds.filter((id) => id !== service.id) : [...draftServiceIds, service.id],
                                    }))}
                                  />
                                  {service.name}
                                </label>
                              );
                            })}
                          </div>
                          <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} disabled={savingKey === `${member.id}-services`} onClick={() => void saveServices(member)}>
                            {savingKey === `${member.id}-services` ? "Saving…" : "Save assigned services"}
                          </button>
                        </>
                      )}
                    </div>

                    <div>
                      <p className="ob-section-title">Availability</p>
                      <HoursEditor hours={hoursDrafts[member.id] ?? normalizeHours(member.hours)} onChange={(next) => setHoursDrafts((current) => ({ ...current, [member.id]: next }))} />
                      <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} disabled={savingKey === `${member.id}-hours`} onClick={() => void saveAvailability(member)}>
                        {savingKey === `${member.id}-hours` ? "Saving…" : "Save schedule"}
                      </button>
                      {member.hours.length > 0 && savingKey !== `${member.id}-hours` && (
                        <p className="field-hint" style={{ marginTop: 8 }}>Current schedule: {member.hours.map((hour) => `${DAY_SHORT[hour.dayOfWeek]} ${formatHour(hour)}`).join(" · ")}</p>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {inviteOpen && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="invite-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="invite-heading">Invite team member</h2>
                <p>They&apos;ll get a secure link that expires in 7 days. Existing Blook users accept with their current account.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setInviteOpen(false)}><Icon name="close" size={16} /></button>
            </div>
            <div className="form-grid">
              <div className="field-row">
                <label className="field">
                  Full name *
                  <input value={inviteForm.name} maxLength={100} placeholder="e.g. Chioma Okafor" onChange={(event) => setInviteForm({ ...inviteForm, name: event.target.value })} />
                </label>
                <label className="field">
                  Email address *
                  <input type="email" value={inviteForm.email} maxLength={254} placeholder="chioma@example.com" onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  Phone <span className="field-hint">(optional)</span>
                  <input value={inviteForm.phoneNumber} maxLength={30} placeholder="+234..." onChange={(event) => setInviteForm({ ...inviteForm, phoneNumber: event.target.value })} />
                </label>
                <label className="field">
                  Job title <span className="field-hint">(optional)</span>
                  <input value={inviteForm.title} maxLength={80} placeholder="e.g. Nail technician" onChange={(event) => setInviteForm({ ...inviteForm, title: event.target.value })} />
                </label>
              </div>
              {role === "OWNER" && (
                <label className="field">
                  Role
                  <select value={inviteForm.role} onChange={(event) => setInviteForm({ ...inviteForm, role: event.target.value as "STAFF" | "MANAGER" })}>
                    <option value="STAFF">Staff — sees their own schedule and appointments</option>
                    <option value="MANAGER">Manager — can manage bookings, services and staff schedules</option>
                  </select>
                </label>
              )}
              {inviteError && <p className="alert alert-error" role="alert">{inviteError}</p>}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setInviteOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={inviting} onClick={() => void sendInvite()}>{inviting ? "Sending…" : "Send invitation"}</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="team-delete-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="team-delete-heading">{deleteTarget.acceptedAt ? `Remove ${deleteTarget.name}?` : "Revoke this invitation?"}</h2>
                <p>
                  {deleteTarget.acceptedAt
                    ? "They will lose access to your business workspace and schedule. Their personal Blook account is not deleted."
                    : `The invitation link sent to ${deleteTarget.email ?? deleteTarget.name} will stop working immediately.`}
                </p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setDeleteTarget(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="btn btn-danger" disabled={busyId === deleteTarget.id} onClick={() => void removeMember()}>{busyId === deleteTarget.id ? "Removing…" : deleteTarget.acceptedAt ? "Remove from team" : "Revoke invitation"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
