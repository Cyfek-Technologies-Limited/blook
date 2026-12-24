"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest, ApiError } from "@/app/lib/api";
import { uploadMedia } from "@/app/lib/media";
import {
  BUSINESS_TYPE_LABELS,
  DAY_LABELS,
  defaultHours,
  fetchCatalog,
  formatHour,
  fetchOnboardingStatus,
  TIMEZONES,
  type Catalog,
  type HourRecord,
  type ProviderRecord,
} from "@/app/lib/onboarding-client";
import { OnboardingShell } from "@/app/components/OnboardingShell";
import { MediaPicker } from "@/app/components/MediaPicker";
import { ServiceEditor, serviceDraftToPayload, serviceRecordToDraft, type ServiceDraft } from "@/app/components/ServiceEditor";
import { HoursEditor } from "@/app/components/HoursEditor";
import { PortfolioEditor, type PortfolioDraft } from "@/app/components/PortfolioEditor";
import { Icon } from "@/app/components/Icons";

const STEPS = ["Business", "Categories", "Services", "Location", "Team", "Portfolio", "Review"];

type InviteDraft = { key: string; name: string; email: string; phoneNumber: string; title: string; role: "STAFF" | "MANAGER" };
type CreatedInvite = { id: string; email: string; name: string; inviteUrl: string; emailed: boolean };

export default function BusinessOnboardingPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [provider, setProvider] = useState<ProviderRecord | null>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [publicName, setPublicName] = useState("");
  const [businessType, setBusinessType] = useState("SALON");
  const [registeredName, setRegisteredName] = useState("");
  const [country, setCountry] = useState("Nigeria");
  const [stateRegion, setStateRegion] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [description, setDescription] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");

  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [services, setServices] = useState<ServiceDraft[]>([]);

  const [locationName, setLocationName] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [locationCity, setLocationCity] = useState("");
  const [locationState, setLocationState] = useState("");
  const [locationCountry, setLocationCountry] = useState("Nigeria");
  const [hours, setHours] = useState<HourRecord[]>(defaultHours());
  const [timezone, setTimezone] = useState("Africa/Lagos");

  const [invites, setInvites] = useState<InviteDraft[]>([]);
  const [createdInvites, setCreatedInvites] = useState<CreatedInvite[]>([]);

  const [portfolioDrafts, setPortfolioDrafts] = useState<PortfolioDraft[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await fetchOnboardingStatus();
        if (cancelled) return;
        if (status.onboarding.purpose !== "BUSINESS") {
          window.location.replace(status.onboarding.destination === "/onboarding/business" ? "/onboarding" : status.onboarding.destination);
          return;
        }
        if (status.onboarding.status === "COMPLETED") {
          window.location.replace("/business/dashboard");
          return;
        }
        const [catalogData, businessResult] = await Promise.all([
          fetchCatalog(),
          apiRequest<{ step: number; completed: boolean; provider: ProviderRecord | null }>("/v1/onboarding/business"),
        ]);
        if (cancelled) return;
        setCatalog(catalogData);
        const draft = businessResult.data.provider;
        setProvider(draft);
        if (draft) {
          setPublicName(draft.businessName ?? "");
          setBusinessType(draft.businessType || "SALON");
          setRegisteredName(draft.registeredName ?? "");
          setDescription(draft.description ?? "");
          setLogo(draft.profileImage);
          setCover(draft.coverImage);
          setWebsite(draft.website ?? "");
          setBusinessEmail(draft.businessEmail ?? "");
          setBusinessPhone(draft.businessPhone ?? "");
          const primary = draft.locations?.[0];
          if (primary) {
            setCountry(primary.country || "Nigeria");
            setStateRegion(primary.state ?? "");
            setCity(primary.city ?? "");
            setArea(primary.area ?? "");
            setLocationName(primary.name ?? "");
            setLocationAddress(primary.address ?? "");
            setLocationArea(primary.area ?? "");
            setLocationCity(primary.city ?? "");
            setLocationState(primary.state ?? "");
            setLocationCountry(primary.country || "Nigeria");
          }
          setCategoryIds(draft.serviceCategories?.map((category) => category.id) ?? []);
          setServices(draft.services?.map(serviceRecordToDraft) ?? []);
          if (draft.hours?.length) setHours(draft.hours);
          setTimezone(draft.timezone || "Africa/Lagos");
          setStep(Math.min((draft.onboardingStep || 0) + 1, 7));
        }
        setLoading(false);
      } catch (reason) {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          window.location.replace("/auth?mode=sign-in&returnTo=%2Fonboarding%2Fbusiness");
          return;
        }
        setError(reason instanceof Error ? reason.message : "Could not load your onboarding.");
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCategories = useMemo(
    () => (catalog?.serviceCategories ?? []).filter((category) => categoryIds.includes(category.id)),
    [catalog, categoryIds],
  );
  const allowedCategories = useMemo(
    () => selectedCategories.map((category) => ({ id: category.id, name: category.name, templates: category.templates ?? [] })),
    [selectedCategories],
  );
  const allowedCategoryOptions = useMemo(
    () => selectedCategories.map((category) => ({ id: category.id, name: category.name })),
    [selectedCategories],
  );

  const saveStep = async (stepNumber: number, data: unknown) => {
    const result = await apiRequest<{ step: number; provider: ProviderRecord; invites?: CreatedInvite[] }>("/v1/onboarding/business", {
      method: "PUT",
      body: JSON.stringify({ step: stepNumber, data }),
    });
    setProvider(result.data.provider);
    return result.data;
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        window.location.replace("/auth?mode=sign-in&returnTo=%2Fonboarding%2Fbusiness");
        return;
      }
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const goTo = (next: number) => {
    setError("");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveBusinessStep = () =>
    run(async () => {
      if (publicName.trim().length < 2) throw new Error("Enter your public business name.");
      if (!country.trim() || !stateRegion.trim() || !city.trim() || !area.trim()) throw new Error("Enter your country, state, city and area.");
      if (businessEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail.trim())) throw new Error("Enter a valid business email address.");
      await saveStep(1, {
        publicName: publicName.trim(),
        businessType,
        registeredName: registeredName.trim() || null,
        country: country.trim(),
        state: stateRegion.trim(),
        city: city.trim(),
        area: area.trim(),
        description: description.trim() || null,
        logo,
        cover,
        website: website.trim() || null,
        email: businessEmail.trim() || null,
        phone: businessPhone.trim() || null,
      });
      goTo(2);
    });

  const saveCategoriesStep = () =>
    run(async () => {
      if (categoryIds.length === 0) throw new Error("Select at least one service category.");
      await saveStep(2, { categoryIds });
      goTo(3);
    });

  const saveServicesStep = () =>
    run(async () => {
      if (services.length === 0) {
        await saveStep(3, { services: [] });
        goTo(4);
        return;
      }
      if (services.some((service) => service.name.trim().length < 2)) throw new Error("Give every service a name of at least 2 characters.");
      for (const service of services) {
        if (service.pricingType !== "CONSULTATION") {
          const value = Number(service.price);
          if (service.price.trim() === "" || !Number.isFinite(value) || value < 0) throw new Error(`Add a price for “${service.name}” or choose Price on consultation.`);
        }
        const duration = Number.parseInt(service.durationMinutes, 10);
        if (!Number.isFinite(duration) || duration < 5) throw new Error(`Enter a duration of at least 5 minutes for “${service.name}”.`);
      }
      await saveStep(3, { services: services.map(serviceDraftToPayload) });
      goTo(4);
    });

  const saveLocationStep = () =>
    run(async () => {
      if (!locationCity.trim() || !locationState.trim() || !locationCountry.trim()) throw new Error("Enter your business city, state and country.");
      for (const hour of hours) {
        if (hour.isClosed) continue;
        if (!hour.openTime || !hour.closeTime || hour.openTime >= hour.closeTime) throw new Error(`${DAY_LABELS[hour.dayOfWeek]} closing time must be after opening time.`);
        if ((hour.breakStart && !hour.breakEnd) || (!hour.breakStart && hour.breakEnd)) throw new Error(`Add both a break start and end for ${DAY_LABELS[hour.dayOfWeek]}.`);
      }
      await saveStep(4, {
        location: {
          name: locationName.trim() || null,
          address: locationAddress.trim() || null,
          area: locationArea.trim() || null,
          city: locationCity.trim(),
          state: locationState.trim(),
          country: locationCountry.trim(),
        },
        hours,
        timezone,
      });
      goTo(5);
    });

  const addInvite = () => {
    setInvites((current) => [...current, { key: Math.random().toString(36).slice(2, 10), name: "", email: "", phoneNumber: "", title: "", role: "STAFF" }]);
  };

  const updateInvite = (key: string, patch: Partial<InviteDraft>) => {
    setInvites((current) => current.map((invite) => (invite.key === key ? { ...invite, ...patch } : invite)));
  };

  const saveTeamStep = (skip: boolean) =>
    run(async () => {
      if (!skip) {
        for (const invite of invites) {
          if (invite.name.trim().length < 2) throw new Error("Enter a name for every staff member.");
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.email.trim())) throw new Error("Enter a valid email address for every staff member.");
        }
      }
      const result = await saveStep(5, {
        skip: skip || invites.length === 0,
        invites: skip ? [] : invites.map((invite) => ({
          name: invite.name.trim(),
          email: invite.email.trim(),
          phoneNumber: invite.phoneNumber.trim() || null,
          title: invite.title.trim() || null,
          role: invite.role,
        })),
      });
      setInvites([]);
      setCreatedInvites((current) => [...current, ...(result.invites ?? [])]);
      goTo(6);
    });

  const savePortfolioStep = (skip = false) =>
    run(async () => {
      if (skip || portfolioDrafts.length === 0) {
        await saveStep(6, { posts: [] });
        setPortfolioDrafts([]);
        goTo(7);
        return;
      }
      if (portfolioDrafts.some((draft) => !draft.categoryId)) throw new Error("Choose a category for each portfolio post.");
      const posts = [];
      for (const draft of portfolioDrafts) {
        if (!draft.file) continue;
        const mediaUrl = await uploadMedia(draft.file, "post");
        posts.push({
          caption: draft.caption.trim() || null,
          categoryId: draft.categoryId,
          serviceId: draft.serviceId || null,
          staffId: draft.staffId || null,
          media: [{ mediaUrl, mediaType: draft.mediaType }],
        });
      }
      await saveStep(6, { posts });
      setPortfolioDrafts([]);
      goTo(7);
    });

  const completeOnboarding = () =>
    run(async () => {
      await apiRequest("/v1/onboarding/business/complete", { method: "POST", body: "{}" });
      window.location.assign("/business/dashboard?welcome=1");
    });

  if (loading) {
    return (
      <OnboardingShell eyebrow="Salon / beauty business" title="Setting up your business profile…">
        <div className="ob-card loading-stack">
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      </OnboardingShell>
    );
  }

  if (!catalog) {
    return (
      <OnboardingShell eyebrow="Salon / beauty business" title="We couldn't load onboarding">
        <div className="ob-card">
          <p className="alert alert-error" role="alert">{error || "Please refresh the page and try again."}</p>
          <div className="ob-actions"><a className="btn btn-primary" href="/onboarding/business">Try again</a></div>
        </div>
      </OnboardingShell>
    );
  }

  const headings: Record<number, { title: string; subtitle: string }> = {
    1: { title: "Tell us about your business", subtitle: "Your public business name is what customers see on Blook. Registered details stay private and are optional." },
    2: { title: "What services does your business offer?", subtitle: "Select every service category your business offers. You'll add individual services next." },
    3: { title: "Add your business services", subtitle: "Add the services customers can book across your selected categories. You can finish this later from your dashboard, but services must exist before customers can book them." },
    4: { title: "Location and operating hours", subtitle: "Set your main business location and the days and hours your doors are open." },
    5: { title: "Do you want to add staff members now?", subtitle: "Invite your team to Blook. Staff can sign in, see their schedule and manage their appointments. You can also do this later." },
    6: { title: "Show your business portfolio", subtitle: "Upload photos and videos of work across your categories. You can optionally tag a service and the team member who did the work." },
    7: { title: "Review and finish", subtitle: "Check your business details before publishing your profile on Blook. You can edit any section before completing." },
  };
  const heading = headings[step] ?? headings[1]!;

  return (
    <OnboardingShell eyebrow="Salon / beauty business" title={heading.title} subtitle={heading.subtitle} steps={STEPS} current={step} onStepClick={(next) => { if (next < step && !busy) goTo(next); }}>
      {step === 1 && (
        <div className="ob-card">
          <div className="form-grid">
            <div className="field-row">
              <label className="field">
                Public business name *
                <input value={publicName} maxLength={120} placeholder="e.g. Bola Beauty Lounge" onChange={(event) => setPublicName(event.target.value)} />
                <span className="field-hint">This is what customers will see on Blook.</span>
              </label>
              <label className="field">
                Business type *
                <select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
                  {catalog.businessTypes.map((type) => (
                    <option key={type} value={type}>{BUSINESS_TYPE_LABELS[type] ?? type}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                Registered business name <span className="field-hint">(optional)</span>
                <input value={registeredName} maxLength={160} placeholder="Only if registered — kept private" onChange={(event) => setRegisteredName(event.target.value)} />
              </label>
              <label className="field">
                Business description <span className="field-hint">(optional)</span>
                <input value={description} maxLength={5000} placeholder="What makes your salon special?" onChange={(event) => setDescription(event.target.value)} />
              </label>
            </div>
            <div className="field-row-3">
              <label className="field">
                Country *
                <input value={country} maxLength={80} onChange={(event) => setCountry(event.target.value)} placeholder="Nigeria" />
              </label>
              <label className="field">
                State *
                <input value={stateRegion} maxLength={100} onChange={(event) => setStateRegion(event.target.value)} placeholder="Lagos" />
              </label>
              <label className="field">
                City *
                <input value={city} maxLength={100} onChange={(event) => setCity(event.target.value)} placeholder="Lekki" />
              </label>
            </div>
            <label className="field">
              Area or neighbourhood *
              <input value={area} maxLength={120} onChange={(event) => setArea(event.target.value)} placeholder="Phase 1" />
            </label>
            <div className="field-row">
              <MediaPicker value={logo} onChange={setLogo} purpose="cover" label="Business logo (optional)" hint="Square images look best." circular />
              <MediaPicker value={cover} onChange={setCover} purpose="cover" label="Cover image (optional)" hint="Shown at the top of your public profile." />
            </div>
            <div className="field-row-3">
              <label className="field">
                Website <span className="field-hint">(optional)</span>
                <input value={website} maxLength={300} placeholder="https://" onChange={(event) => setWebsite(event.target.value)} />
              </label>
              <label className="field">
                Business email <span className="field-hint">(optional)</span>
                <input type="email" value={businessEmail} maxLength={254} placeholder="hello@salon.com" onChange={(event) => setBusinessEmail(event.target.value)} />
              </label>
              <label className="field">
                Business phone <span className="field-hint">(optional)</span>
                <input value={businessPhone} maxLength={30} placeholder="+234..." onChange={(event) => setBusinessPhone(event.target.value)} />
              </label>
            </div>
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <span className="ob-footnote" style={{ margin: 0 }}>Step 1 of 7</span>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void saveBusinessStep()}>
                {busy ? "Saving…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="ob-card">
          <p className="ob-card-sub">Select all that apply. Unlike independent professionals, a business can offer multiple categories.</p>
          <div className="check-grid" role="group" aria-label="Service categories">
            {catalog.serviceCategories.map((category) => {
              const checked = categoryIds.includes(category.id);
              return (
                <label key={category.id} className={`check-card${checked ? " checked" : ""}`}>
                  <input type="checkbox" checked={checked} onChange={() => setCategoryIds((current) => (checked ? current.filter((id) => id !== category.id) : [...current, category.id]))} />
                  {category.name}
                </label>
              );
            })}
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(1)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-primary btn-lg" disabled={busy || categoryIds.length === 0} onClick={() => void saveCategoriesStep()}>
                {busy ? "Saving…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="ob-card">
          {allowedCategories.length === 0 ? (
            <p className="alert alert-warn">Go back to step 2 and select your service categories first.</p>
          ) : (
            <ServiceEditor categories={allowedCategories} services={services} onChange={setServices} emptyNote="Add services for any of your selected categories. You can add more later from your dashboard." />
          )}
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(2)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-outline" disabled={busy || allowedCategories.length === 0} onClick={() => void saveServicesStep()}>Skip for now</button>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy || allowedCategories.length === 0} onClick={() => void saveServicesStep()}>
                {busy ? "Saving…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="ob-card">
          <div className="form-grid">
            <div className="field-row">
              <label className="field">
                Location name <span className="field-hint">(optional)</span>
                <input value={locationName} maxLength={120} placeholder="e.g. Lekki flagship" onChange={(event) => setLocationName(event.target.value)} />
              </label>
              <label className="field">
                Timezone
                <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                  {TIMEZONES.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                </select>
              </label>
            </div>
            <label className="field">
              Street address <span className="field-hint">(optional, shown publicly)</span>
              <input value={locationAddress} maxLength={300} placeholder="e.g. 12 Admiralty Way" onChange={(event) => setLocationAddress(event.target.value)} />
            </label>
            <div className="field-row">
              <label className="field">
                Area or neighbourhood
                <input value={locationArea} maxLength={120} onChange={(event) => setLocationArea(event.target.value)} placeholder="Phase 1" />
              </label>
              <label className="field">
                City *
                <input value={locationCity} maxLength={100} onChange={(event) => setLocationCity(event.target.value)} placeholder="Lekki" />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                State *
                <input value={locationState} maxLength={100} onChange={(event) => setLocationState(event.target.value)} placeholder="Lagos" />
              </label>
              <label className="field">
                Country *
                <input value={locationCountry} maxLength={80} onChange={(event) => setLocationCountry(event.target.value)} placeholder="Nigeria" />
              </label>
            </div>
          </div>
          <div className="ob-section">
            <p className="ob-section-title">Opening days and hours</p>
            <HoursEditor hours={hours} onChange={setHours} />
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(3)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void saveLocationStep()}>
                {busy ? "Saving…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="ob-card">
          <div className="ob-section">
            <div className="panel-head">
              <p className="ob-section-title" style={{ margin: 0 }}>Invite staff members</p>
              <span>Optional</span>
            </div>
            <p className="ob-card-sub">Each person receives a secure invitation link that expires in 7 days. Existing Blook users can accept with their current account — no duplicate accounts are created.</p>
            {provider && provider.staff?.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                {provider.staff.map((member) => (
                  <div key={member.id} className="list-row">
                    <div className="avatar avatar-sm">{(member.name || "?").slice(0, 1).toUpperCase()}</div>
                    <div className="list-row-main">
                      <p className="row-title">{member.name}</p>
                      <p className="row-meta">{member.title ? `${member.title} · ` : ""}{member.email ?? "No email"}</p>
                    </div>
                    <span className={`badge ${member.acceptedAt ? "badge-success" : "badge-warn"}`}>{member.acceptedAt ? "Active" : "Invited"}</span>
                  </div>
                ))}
              </div>
            )}
            {invites.map((invite) => (
              <div key={invite.key} className="service-item" style={{ marginBottom: 10 }}>
                <div className="service-item-head">
                  <strong>{invite.name || "New staff member"}</strong>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInvites((current) => current.filter((item) => item.key !== invite.key))}>Remove</button>
                </div>
                <div className="service-item-grid">
                  <label className="field">
                    Full name *
                    <input value={invite.name} maxLength={100} placeholder="e.g. Chioma Okafor" onChange={(event) => updateInvite(invite.key, { name: event.target.value })} />
                  </label>
                  <label className="field">
                    Email address *
                    <input type="email" value={invite.email} maxLength={254} placeholder="chioma@example.com" onChange={(event) => updateInvite(invite.key, { email: event.target.value })} />
                  </label>
                  <label className="field">
                    Phone <span className="field-hint">(optional)</span>
                    <input value={invite.phoneNumber} maxLength={30} placeholder="+234..." onChange={(event) => updateInvite(invite.key, { phoneNumber: event.target.value })} />
                  </label>
                  <label className="field">
                    Job title <span className="field-hint">(optional)</span>
                    <input value={invite.title} maxLength={80} placeholder="e.g. Nail technician" onChange={(event) => updateInvite(invite.key, { title: event.target.value })} />
                  </label>
                  <label className="field">
                    Role
                    <select value={invite.role} onChange={(event) => updateInvite(invite.key, { role: event.target.value as "STAFF" | "MANAGER" })}>
                      <option value="STAFF">Staff</option>
                      <option value="MANAGER">Manager</option>
                    </select>
                  </label>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-outline btn-sm" onClick={addInvite}>
              <Icon name="plus" size={15} />
              Add staff member
            </button>
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(4)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void saveTeamStep(true)}>I&apos;ll do this later</button>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy || invites.length === 0} onClick={() => void saveTeamStep(false)}>
                {busy ? "Sending…" : "Send invitations & continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 6 && (
        <div className="ob-card">
          {createdInvites.length > 0 && (
            <div className="alert alert-info" style={{ marginBottom: 14, display: "block" }}>
              <strong>Invitations sent</strong>
              {createdInvites.map((invite) => (
                <div key={invite.id} className="team-invite-link">
                  {invite.name} · {invite.email} — {invite.emailed ? "email sent" : "email not configured, share this link"}
                  <code>{invite.inviteUrl}</code>
                </div>
              ))}
            </div>
          )}
          {allowedCategoryOptions.length === 0 ? (
            <p className="alert alert-warn">Go back to step 2 and select your service categories first.</p>
          ) : (
            <PortfolioEditor
              categories={allowedCategoryOptions}
              services={(provider?.services ?? []).map((service) => ({ id: service.id, name: service.name }))}
              staff={(provider?.staff ?? []).filter((member) => member.isActive !== false).map((member) => ({ id: member.id, name: member.name }))}
              drafts={portfolioDrafts}
              onChange={setPortfolioDrafts}
            />
          )}
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(5)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void savePortfolioStep(true)}>Skip for now</button>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy || portfolioDrafts.some((draft) => !draft.categoryId)} onClick={() => void savePortfolioStep(false)}>
                {busy ? "Uploading…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 7 && provider && (
        <>
          <div className="ob-card">
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Business profile</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(1)}>Edit</button>
              </div>
              <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 12 }}>
                <div className="avatar avatar-lg">
                  {provider.profileImage ? <img src={provider.profileImage} alt="Business logo" /> : (provider.businessName || "B").slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, letterSpacing: "-.3px" }}>{provider.businessName}</h3>
                  <p className="row-meta" style={{ marginTop: 4 }}>{BUSINESS_TYPE_LABELS[provider.businessType] ?? provider.businessType}</p>
                  {provider.description && <p className="row-meta" style={{ marginTop: 6 }}>{provider.description}</p>}
                </div>
              </div>
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Service categories</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(2)}>Edit</button>
              </div>
              <div className="chip-row" style={{ marginTop: 10 }}>
                {provider.serviceCategories.length === 0 ? <span className="field-hint">None selected</span> : provider.serviceCategories.map((category) => <span key={category.id} className="badge badge-brand">{category.name}</span>)}
              </div>
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Services</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(3)}>Edit</button>
              </div>
              {provider.services.length === 0 ? (
                <p className="alert alert-warn" style={{ marginTop: 10 }}>You haven&apos;t added any services yet. Add services from your dashboard before customers can book.</p>
              ) : (
                <div className="summary-list" style={{ marginTop: 8 }}>
                  {provider.services.map((service) => (
                    <div key={service.id} className="summary-row">
                      <dt>{service.name} · {service.category?.name}</dt>
                      <dd>{service.pricingType === "CONSULTATION" ? "Price on consultation" : new Intl.NumberFormat("en-NG", { style: "currency", currency: service.currency || "NGN", maximumFractionDigits: 0 }).format(service.price / 100)}</dd>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Location & hours</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(4)}>Edit</button>
              </div>
              <div className="summary-list" style={{ marginTop: 8 }}>
                <div className="summary-row"><dt>Location</dt><dd>{[provider.locations[0]?.address, provider.locations[0]?.area, provider.locations[0]?.city, provider.locations[0]?.state, provider.locations[0]?.country].filter(Boolean).join(", ") || "Not set"}</dd></div>
                <div className="summary-row"><dt>Hours</dt><dd>{provider.hours.length === 0 ? "Not set" : provider.hours.map((hour) => `${DAY_LABELS[hour.dayOfWeek].slice(0, 3)} ${formatHour(hour)}`).join(" · ")}</dd></div>
              </div>
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Team</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(5)}>Edit</button>
              </div>
              {provider.staff.length === 0 ? (
                <p className="field-hint" style={{ marginTop: 8 }}>No staff added yet. You can invite your team from your dashboard.</p>
              ) : (
                <div className="summary-list" style={{ marginTop: 8 }}>
                  {provider.staff.map((member) => (
                    <div key={member.id} className="summary-row">
                      <dt>{member.name}{member.title ? ` · ${member.title}` : ""}</dt>
                      <dd>{member.acceptedAt ? "Active" : "Invitation pending"}</dd>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Portfolio</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(6)}>Edit</button>
              </div>
              {provider.posts.length === 0 ? (
                <p className="field-hint" style={{ marginTop: 8 }}>No portfolio posts yet — add your first work from your dashboard.</p>
              ) : (
                <div className="preview-strip">
                  {provider.posts.slice(0, 8).map((post) => post.media[0] && <img key={post.id} src={post.media[0].thumbnailUrl || post.media[0].mediaUrl} alt={post.caption || "Portfolio item"} />)}
                </div>
              )}
            </div>
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(6)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <span className="ob-footnote" style={{ margin: 0 }}>Your business profile becomes public when you finish.</span>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void completeOnboarding()}>
                {busy ? "Finishing…" : "Complete onboarding"}
                <Icon name="check" size={17} />
              </button>
            </div>
          </div>
        </>
      )}
    </OnboardingShell>
  );
}
