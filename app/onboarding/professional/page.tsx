"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest, ApiError } from "@/app/lib/api";
import { uploadMedia } from "@/app/lib/media";
import {
  DAY_LABELS,
  defaultHours,
  fetchCatalog,
  formatHour,
  fetchOnboardingStatus,
  type Catalog,
  type HourRecord,
  type ProviderRecord,
} from "@/app/lib/onboarding-client";
import { OnboardingShell } from "@/app/components/OnboardingShell";
import { MediaPicker } from "@/app/components/MediaPicker";
import { HoursEditor } from "@/app/components/HoursEditor";
import { PortfolioEditor, type PortfolioDraft } from "@/app/components/PortfolioEditor";
import { Icon } from "@/app/components/Icons";

const STEPS = ["Profile", "Location", "Portfolio", "Availability", "Review"];
const ARRANGEMENT_COPY: Record<string, string> = {
  OWN_SALON: "I work from my own salon or studio",
  FROM_HOME: "I work from home",
  TRAVEL_TO_CUSTOMERS: "I travel to customers",
  MOBILE: "I offer mobile services",
  MULTIPLE_LOCATIONS: "I work from multiple locations",
};

export default function ProfessionalOnboardingPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [provider, setProvider] = useState<ProviderRecord | null>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [displayName, setDisplayName] = useState("");
  const [primaryCategoryId, setPrimaryCategoryId] = useState("");
  const [bio, setBio] = useState("");
  const [profileImage, setProfileImage] = useState<string | null>(null);

  const [country, setCountry] = useState("Nigeria");
  const [stateRegion, setStateRegion] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [workArrangements, setWorkArrangements] = useState<string[]>([]);

  const [portfolioDrafts, setPortfolioDrafts] = useState<PortfolioDraft[]>([]);
  const [hours, setHours] = useState<HourRecord[]>(defaultHours());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await fetchOnboardingStatus();
        if (cancelled) return;
        if (status.onboarding.purpose !== "PROFESSIONAL") {
          window.location.replace(status.onboarding.destination === "/onboarding/professional" ? "/onboarding" : status.onboarding.destination);
          return;
        }
        if (status.onboarding.status === "COMPLETED") {
          window.location.replace("/dashboard");
          return;
        }
        const [catalogData, professionalResult] = await Promise.all([
          fetchCatalog(),
          apiRequest<{ step: number; completed: boolean; provider: ProviderRecord | null }>("/v1/onboarding/professional"),
        ]);
        if (cancelled) return;
        setCatalog(catalogData);
        const draft = professionalResult.data.provider;
        setProvider(draft);
        if (draft) {
          setDisplayName(draft.businessName ?? "");
          setPrimaryCategoryId(draft.primaryCategoryId ?? "");
          setBio(draft.description ?? "");
          setProfileImage(draft.profileImage);
          const primaryLocation = draft.locations?.[0];
          if (primaryLocation) {
            setCountry(primaryLocation.country || "Nigeria");
            setStateRegion(primaryLocation.state ?? "");
            setCity(primaryLocation.city ?? "");
            setArea(primaryLocation.area ?? "");
            setAddress(primaryLocation.address ?? "");
          }
          setWorkArrangements(draft.workArrangements ?? []);
          if (draft.hours?.length) setHours(draft.hours);
          setStep(Math.min((draft.onboardingStep || 0) + 1, 5));
        }
        setLoading(false);
      } catch (reason) {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          window.location.replace("/auth?mode=sign-in&returnTo=%2Fonboarding%2Fprofessional");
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

  const primaryCategory = useMemo(
    () => catalog?.professionalCategories.find((category) => category.id === primaryCategoryId) ?? null,
    [catalog, primaryCategoryId],
  );

  const allowedCategories = useMemo(() => {
    if (!catalog) return [];
    const allowedSlugs = primaryCategory?.slug === "other-professional" ? [] : primaryCategory?.allowedCategorySlugs ?? [];
    return catalog.serviceCategories
      .filter((category) => allowedSlugs.length === 0 || allowedSlugs.includes(category.slug))
      .map((category) => ({ id: category.id, name: category.name, templates: category.templates ?? [] }));
  }, [catalog, primaryCategory]);

  const saveStep = async (stepNumber: number, data: unknown) => {
    const result = await apiRequest<{ step: number; provider: ProviderRecord }>("/v1/onboarding/professional", {
      method: "PUT",
      body: JSON.stringify({ step: stepNumber, data }),
    });
    setProvider(result.data.provider);
    return result.data.provider;
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        window.location.replace("/auth?mode=sign-in&returnTo=%2Fonboarding%2Fprofessional");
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

  const saveProfileStep = () =>
    run(async () => {
      if (displayName.trim().length < 2) throw new Error("Enter your professional display name.");
      if (!primaryCategoryId) throw new Error("Choose your primary professional category.");
      await saveStep(1, { displayName: displayName.trim(), primaryCategoryId, bio: bio.trim() || null, profileImage });
      goTo(2);
    });

  const saveLocationStep = () =>
    run(async () => {
      if (!country.trim() || !stateRegion.trim() || !city.trim()) throw new Error("Enter your country, state and city.");
      if (workArrangements.length === 0) throw new Error("Choose at least one way you provide services.");
      await saveStep(2, {
        country: country.trim(),
        state: stateRegion.trim(),
        city: city.trim(),
        area: area.trim() || null,
        address: address.trim() || null,
        workArrangements,
      });
      goTo(3);
    });

  const savePortfolioStep = (skip = false) =>
    run(async () => {
      if (skip || portfolioDrafts.length === 0) {
        await saveStep(3, { posts: [] });
        setPortfolioDrafts([]);
        goTo(4);
        return;
      }
      if (portfolioDrafts.some((draft) => !draft.categoryId || !draft.templateId)) throw new Error("Choose a category and sub-service for each portfolio post.");
      const posts = [];
      for (const draft of portfolioDrafts) {
        if (!draft.file) continue;
        const mediaUrl = await uploadMedia(draft.file, "post");
        posts.push({
          caption: draft.caption.trim() || null,
          categoryId: draft.categoryId,
          templateId: draft.templateId,
          media: [{ mediaUrl, mediaType: draft.mediaType }],
        });
      }
      await saveStep(3, { posts });
      setPortfolioDrafts([]);
      goTo(4);
    });

  const saveAvailabilityStep = (skip = false) =>
    run(async () => {
      const payload = skip ? [] : hours;
      if (!skip) {
        for (const hour of payload) {
          if (hour.isClosed) continue;
          if (!hour.openTime || !hour.closeTime || hour.openTime >= hour.closeTime) throw new Error(`${DAY_LABELS[hour.dayOfWeek]} closing time must be after opening time.`);
          if ((hour.breakStart && !hour.breakEnd) || (!hour.breakStart && hour.breakEnd)) throw new Error(`Add both a break start and end for ${DAY_LABELS[hour.dayOfWeek]}.`);
        }
      }
      await saveStep(4, { availability: payload });
      goTo(5);
    });

  const completeOnboarding = () =>
    run(async () => {
      await apiRequest("/v1/onboarding/professional/complete", { method: "POST", body: "{}" });
      window.location.assign("/dashboard?welcome=1");
    });

  if (loading) {
    return (
      <OnboardingShell eyebrow="Independent professional" title="Setting up your professional profile…">
        <div className="ob-card loading-stack">
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      </OnboardingShell>
    );
  }

  if (!catalog) {
    return (
      <OnboardingShell eyebrow="Independent professional" title="We couldn't load onboarding">
        <div className="ob-card">
          <p className="alert alert-error" role="alert">{error || "Please refresh the page and try again."}</p>
          <div className="ob-actions"><a className="btn btn-primary" href="/onboarding/professional">Try again</a></div>
        </div>
      </OnboardingShell>
    );
  }

  const headings: Record<number, { title: string; subtitle: string }> = {
    1: { title: "Tell customers who you are", subtitle: "Your professional display name is how you'll appear on Blook — it can be your own name or your studio name. Your primary category decides which categories and sub-services you can post under." },
    2: { title: "Where do you work?", subtitle: "Tell customers where you're based and how you provide services. Your home address is never required." },
    3: { title: "Show off your work", subtitle: "Add photos or videos of your work. Choose a category and sub-service for each post so customers see exactly what the look is. This step is optional." },
    4: { title: "When are you available?", subtitle: "Set your typical working hours and optional breaks. You can block specific dates later from your dashboard." },
    5: { title: "Review and finish", subtitle: "Check everything below before publishing your profile. You can edit any section before you complete." },
  };
  const heading = headings[step] ?? headings[1]!;

  return (
    <OnboardingShell eyebrow="Independent professional" title={heading.title} subtitle={heading.subtitle} steps={STEPS} current={step} onStepClick={(next) => { if (next < step && !busy) goTo(next); }}>
      {step === 1 && (
        <div className="ob-card">
          <div className="form-grid">
            <label className="field">
              Professional display name *
              <input value={displayName} maxLength={80} placeholder="e.g. Grace Hair Studio" onChange={(event) => setDisplayName(event.target.value)} />
              <span className="field-hint">This is different from your legal name. Customers will see it on your profile and posts.</span>
            </label>
            <div className="field">
              <span>Primary professional category *</span>
              <div className="chip-row" role="group" aria-label="Primary professional category">
                {catalog.professionalCategories.map((category) => (
                  <button key={category.id} type="button" className={`chip brand${primaryCategoryId === category.id ? " selected" : ""}`} aria-pressed={primaryCategoryId === category.id} onClick={() => setPrimaryCategoryId(category.id)}>
                    {category.name}
                  </button>
                ))}
              </div>
              <span className="field-hint">This controls which categories and sub-services you can post under. Choose carefully — it can only be changed while your profile has no work outside the new category.</span>
            </div>
            <label className="field">
              Professional bio <span className="field-hint">(optional)</span>
              <textarea maxLength={1500} value={bio} placeholder="Tell customers about your style, experience and what makes your work special." onChange={(event) => setBio(event.target.value)} />
            </label>
            <MediaPicker value={profileImage} onChange={setProfileImage} purpose="avatar" label="Profile picture (optional)" hint="This is the photo customers see on your public profile." circular />
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <span className="ob-footnote" style={{ margin: 0 }}>Step 1 of 5</span>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void saveProfileStep()}>
                {busy ? "Saving…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="ob-card">
          <div className="form-grid">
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
            <div className="field-row">
              <label className="field">
                Area or neighbourhood <span className="field-hint">(optional)</span>
                <input value={area} maxLength={120} onChange={(event) => setArea(event.target.value)} placeholder="Phase 1" />
              </label>
              <label className="field">
                Full address <span className="field-hint">(optional)</span>
                <input value={address} maxLength={300} onChange={(event) => setAddress(event.target.value)} placeholder="Only add a public address you're happy to share" />
              </label>
            </div>
            <div className="field">
              <span>How do you provide your services? * <span className="field-hint">Select all that apply</span></span>
              <div className="check-grid" role="group" aria-label="Service arrangements">
                {catalog.workArrangements.map((arrangement) => {
                  const checked = workArrangements.includes(arrangement);
                  return (
                    <label key={arrangement} className={`check-card${checked ? " checked" : ""}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setWorkArrangements((current) => (checked ? current.filter((item) => item !== arrangement) : [...current, arrangement]))}
                      />
                      {ARRANGEMENT_COPY[arrangement] ?? arrangement}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(1)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void saveLocationStep()}>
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
            <p className="alert alert-warn">Go back to step 1 and choose your primary professional category first.</p>
          ) : (
            <PortfolioEditor
              categories={allowedCategories}
              drafts={portfolioDrafts}
              onChange={setPortfolioDrafts}
            />
          )}
          {provider && provider.posts?.length > 0 && (
            <div className="ob-section">
              <p className="ob-section-title">Already on your profile</p>
              <div className="preview-strip">
                {provider.posts.slice(0, 8).map((post) => post.media[0] && <img key={post.id} src={post.media[0].thumbnailUrl || post.media[0].mediaUrl} alt="Portfolio item" />)}
              </div>
            </div>
          )}
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(2)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void savePortfolioStep(true)}>Skip for now</button>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy || portfolioDrafts.some((draft) => !draft.categoryId || !draft.templateId)} onClick={() => void savePortfolioStep(false)}>
                {busy ? "Uploading…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="ob-card">
          <HoursEditor hours={hours} onChange={setHours} />
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(3)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void saveAvailabilityStep(true)}>Skip for now</button>
              <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void saveAvailabilityStep(false)}>
                {busy ? "Saving…" : "Save and continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 5 && provider && (
        <>
          <div className="ob-card">
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Professional profile</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(1)}>Edit</button>
              </div>
              <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 12 }}>
                <div className="avatar avatar-lg">
                  {provider.profileImage ? <img src={provider.profileImage} alt="Profile" /> : (provider.businessName || "B").slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, letterSpacing: "-.3px" }}>{provider.businessName}</h3>
                  <p className="row-meta" style={{ marginTop: 4 }}>{provider.primaryCategory?.name ?? "Category not set"}</p>
                  {provider.description && <p className="row-meta" style={{ marginTop: 6 }}>{provider.description}</p>}
                </div>
              </div>
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Location & arrangements</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(2)}>Edit</button>
              </div>
              <div className="summary-list" style={{ marginTop: 8 }}>
                <div className="summary-row"><dt>Location</dt><dd>{[provider.locations[0]?.area, provider.locations[0]?.city, provider.locations[0]?.state, provider.locations[0]?.country].filter(Boolean).join(", ") || "Not set"}</dd></div>
                <div className="summary-row"><dt>Service arrangements</dt><dd>{(provider.workArrangements ?? []).map((item) => ARRANGEMENT_COPY[item] ?? item).join("; ") || "Not set"}</dd></div>
              </div>
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Portfolio</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(3)}>Edit</button>
              </div>
              {provider.posts.length === 0 ? (
                <p className="field-hint" style={{ marginTop: 8 }}>No portfolio posts yet — you can add your first work from your dashboard.</p>
              ) : (
                <div className="preview-strip">
                  {provider.posts.slice(0, 8).map((post) => post.media[0] && <img key={post.id} src={post.media[0].thumbnailUrl || post.media[0].mediaUrl} alt={post.caption || "Portfolio item"} />)}
                </div>
              )}
            </div>
            <div className="ob-section">
              <div className="panel-head">
                <p className="ob-section-title" style={{ margin: 0 }}>Availability</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTo(4)}>Edit</button>
              </div>
              {provider.hours.length === 0 ? (
                <p className="field-hint" style={{ marginTop: 8 }}>No working hours set yet. Customers won't be able to book until you add hours.</p>
              ) : (
                <div className="summary-list" style={{ marginTop: 8 }}>
                  {provider.hours.map((hour) => (
                    <div key={hour.dayOfWeek} className="summary-row">
                      <dt>{DAY_LABELS[hour.dayOfWeek]}</dt>
                      <dd>{formatHour(hour)}{hour.breakStart && hour.breakEnd ? ` · break ${hour.breakStart}–${hour.breakEnd}` : ""}</dd>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => goTo(4)}><Icon name="back" size={16} /> Back</button>
            <div className="ob-actions-right">
              <span className="ob-footnote" style={{ margin: 0 }}>Your profile becomes public when you finish.</span>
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
