"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { BUSINESS_TYPE_LABELS, TIMEZONES, WORK_ARRANGEMENT_LABELS, type Catalog } from "@/app/lib/onboarding-client";
import { MediaPicker } from "../MediaPicker";
import { Icon } from "../Icons";

type SettingsProvider = {
  id: string;
  slug: string;
  businessName: string;
  description: string | null;
  profileType: "PROFESSIONAL" | "BUSINESS";
  businessType: string;
  profileImage: string | null;
  coverImage: string | null;
  businessEmail: string | null;
  businessPhone: string | null;
  website: string | null;
  registeredName: string | null;
  yearsExperience: number | null;
  workArrangements: string[];
  primaryCategory: { id: string; name: string } | null;
  serviceCategories: { id: string; name: string }[];
  primaryLocation: { name: string; address: string; area: string | null; city: string; state: string; country: string } | null;
  timezone: string;
};

type OverviewResponse = { provider: SettingsProvider };

export function ProviderSettings() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [provider, setProvider] = useState<SettingsProvider | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [businessName, setBusinessName] = useState("");
  const [description, setDescription] = useState("");
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [businessEmail, setBusinessEmail] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [registeredName, setRegisteredName] = useState("");
  const [businessType, setBusinessType] = useState("SALON");
  const [yearsExperience, setYearsExperience] = useState("");
  const [workArrangements, setWorkArrangements] = useState<string[]>([]);
  const [primaryCategoryId, setPrimaryCategoryId] = useState("");
  const [serviceCategoryIds, setServiceCategoryIds] = useState<string[]>([]);
  const [locationName, setLocationName] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [locationCity, setLocationCity] = useState("");
  const [locationState, setLocationState] = useState("");
  const [locationCountry, setLocationCountry] = useState("Nigeria");
  const [timezone, setTimezone] = useState("Africa/Lagos");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<OverviewResponse>("/v1/onboarding/provider/overview"),
      apiRequest<Catalog>("/v1/onboarding/catalog"),
    ])
      .then(([overview, catalogResult]) => {
        if (cancelled) return;
        const data = overview.data.provider;
        setProvider(data);
        setCatalog(catalogResult.data);
        setBusinessName(data.businessName ?? "");
        setDescription(data.description ?? "");
        setProfileImage(data.profileImage);
        setCoverImage(data.coverImage);
        setBusinessEmail(data.businessEmail ?? "");
        setBusinessPhone(data.businessPhone ?? "");
        setWebsite(data.website ?? "");
        setRegisteredName(data.registeredName ?? "");
        setBusinessType(data.businessType || "SALON");
        setYearsExperience(data.yearsExperience != null ? String(data.yearsExperience) : "");
        setWorkArrangements(data.workArrangements ?? []);
        setPrimaryCategoryId(data.primaryCategory?.id ?? "");
        setServiceCategoryIds(data.serviceCategories?.map((category) => category.id) ?? []);
        const location = data.primaryLocation;
        if (location) {
          setLocationName(location.name ?? "");
          setLocationAddress(location.address ?? "");
          setLocationArea(location.area ?? "");
          setLocationCity(location.city ?? "");
          setLocationState(location.state ?? "");
          setLocationCountry(location.country || "Nigeria");
        }
        setTimezone(data.timezone || "Africa/Lagos");
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    if (!provider) return;
    setError("");
    setNotice("");
    if (businessName.trim().length < 2) { setError("Enter a display name of at least 2 characters."); return; }
    if (!locationCity.trim() || !locationState.trim() || !locationCountry.trim()) { setError("Enter your city, state and country."); return; }
    if (provider.profileType === "BUSINESS" && serviceCategoryIds.length === 0) { setError("Select at least one service category."); return; }
    if (provider.profileType === "PROFESSIONAL" && !primaryCategoryId) { setError("Choose your primary professional category."); return; }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        businessName: businessName.trim(),
        description: description.trim() || null,
        profileImage,
        businessEmail: businessEmail.trim() || null,
        businessPhone: businessPhone.trim() || null,
        website: website.trim() || null,
        timezone,
        location: {
          name: locationName.trim() || null,
          address: locationAddress.trim() || null,
          area: locationArea.trim() || null,
          city: locationCity.trim(),
          state: locationState.trim(),
          country: locationCountry.trim(),
        },
      };
      if (provider.profileType === "BUSINESS") {
        payload.coverImage = coverImage;
        payload.registeredName = registeredName.trim() || null;
        payload.businessType = businessType;
        payload.serviceCategoryIds = serviceCategoryIds;
      } else {
        const years = yearsExperience.trim() === "" ? null : Number.parseInt(yearsExperience, 10);
        if (years !== null && (!Number.isFinite(years) || years < 0 || years > 70)) { setError("Years of experience must be between 0 and 70."); setSaving(false); return; }
        payload.yearsExperience = years;
        payload.workArrangements = workArrangements;
        payload.primaryCategoryId = primaryCategoryId;
      }
      const result = await apiRequest<{ provider: SettingsProvider }>("/v1/onboarding/provider", { method: "PATCH", body: JSON.stringify(payload) });
      setProvider(result.data.provider);
      setNotice("Your settings have been saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !provider) {
    return error ? <p className="alert alert-error" role="alert">{error}</p> : <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }

  const isBusiness = provider.profileType === "BUSINESS";

  return (
    <>
      <div className="dash-head">
        <div>
          <h1 className="dash-title">Settings</h1>
          <p className="dash-sub">Edit your {isBusiness ? "business" : "professional"} profile, location and categories.</p>
        </div>
        <div className="dash-actions">
          <Link href={isBusiness ? `/businesses/${provider.slug}` : `/professionals/${provider.slug}`} className="btn btn-outline btn-sm"><Icon name="arrow" size={15} /> View public profile</Link>
        </div>
      </div>

      {notice && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span>{notice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setNotice("")}><Icon name="close" size={15} /></button>
        </div>
      )}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <div className="dash-grid">
        <div className="dash-stack">
          <section className="panel">
            <div className="panel-head"><h2>{isBusiness ? "Business profile" : "Professional profile"}</h2></div>
            <div className="form-grid">
              <label className="field">
                {isBusiness ? "Public business name *" : "Professional display name *"}
                <input value={businessName} maxLength={120} onChange={(event) => setBusinessName(event.target.value)} />
              </label>
              <label className="field">
                {isBusiness ? "Business description" : "Professional bio"}
                <textarea maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} />
              </label>
              {isBusiness ? (
                <>
                  <div className="field-row">
                    <label className="field">
                      Business type
                      <select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
                        {(catalog?.businessTypes ?? []).map((type) => <option key={type} value={type}>{BUSINESS_TYPE_LABELS[type] ?? type}</option>)}
                      </select>
                    </label>
                    <label className="field">
                      Registered business name <span className="field-hint">(private, optional)</span>
                      <input value={registeredName} maxLength={160} onChange={(event) => setRegisteredName(event.target.value)} />
                    </label>
                  </div>
                  <div className="field-row">
                    <MediaPicker value={profileImage} onChange={setProfileImage} purpose="cover" label="Business logo" circular />
                    <MediaPicker value={coverImage} onChange={setCoverImage} purpose="cover" label="Cover image" />
                  </div>
                </>
              ) : (
                <>
                  <div className="field-row">
                    <label className="field">
                      Years of experience <span className="field-hint">(optional)</span>
                      <input type="number" min={0} max={70} value={yearsExperience} onChange={(event) => setYearsExperience(event.target.value)} />
                    </label>
                    <MediaPicker value={profileImage} onChange={setProfileImage} purpose="avatar" label="Profile picture" circular />
                  </div>
                  <div className="field">
                    <span>Primary professional category</span>
                    <div className="chip-row" role="group" aria-label="Primary professional category">
                      {(catalog?.professionalCategories ?? []).map((category) => (
                        <button key={category.id} type="button" className={`chip brand${primaryCategoryId === category.id ? " selected" : ""}`} aria-pressed={primaryCategoryId === category.id} onClick={() => setPrimaryCategoryId(category.id)}>
                          {category.name}
                        </button>
                      ))}
                    </div>
                    <span className="field-hint">Changing your primary category is only allowed when you have no services or posts outside it.</span>
                  </div>
                  <div className="field">
                    <span>How you provide services</span>
                    <div className="check-grid" role="group" aria-label="Service arrangements">
                      {(catalog?.workArrangements ?? []).map((arrangement) => {
                        const checked = workArrangements.includes(arrangement);
                        return (
                          <label key={arrangement} className={`check-card${checked ? " checked" : ""}`}>
                            <input type="checkbox" checked={checked} onChange={() => setWorkArrangements((current) => (checked ? current.filter((item) => item !== arrangement) : [...current, arrangement]))} />
                            {WORK_ARRANGEMENT_LABELS[arrangement] ?? arrangement}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
              <div className="field-row-3">
                <label className="field">
                  Business email <span className="field-hint">(public, optional)</span>
                  <input type="email" value={businessEmail} maxLength={254} onChange={(event) => setBusinessEmail(event.target.value)} />
                </label>
                <label className="field">
                  Business phone <span className="field-hint">(public, optional)</span>
                  <input value={businessPhone} maxLength={30} onChange={(event) => setBusinessPhone(event.target.value)} />
                </label>
                <label className="field">
                  Website <span className="field-hint">(optional)</span>
                  <input value={website} maxLength={300} onChange={(event) => setWebsite(event.target.value)} placeholder="https://" />
                </label>
              </div>
            </div>
          </section>

          {isBusiness && (
            <section className="panel">
              <div className="panel-head"><h2>Service categories</h2><span>Businesses can offer multiple categories</span></div>
              <div className="check-grid" role="group" aria-label="Service categories">
                {(catalog?.serviceCategories ?? []).map((category) => {
                  const checked = serviceCategoryIds.includes(category.id);
                  return (
                    <label key={category.id} className={`check-card${checked ? " checked" : ""}`}>
                      <input type="checkbox" checked={checked} onChange={() => setServiceCategoryIds((current) => (checked ? current.filter((id) => id !== category.id) : [...current, category.id]))} />
                      {category.name}
                    </label>
                  );
                })}
              </div>
              <p className="field-hint" style={{ marginTop: 10 }}>You can only deselect a category after removing its services and portfolio posts.</p>
            </section>
          )}
        </div>

        <div className="dash-stack">
          <section className="panel">
            <div className="panel-head"><h2>Location</h2></div>
            <div className="form-grid">
              <label className="field">
                Location name <span className="field-hint">(optional)</span>
                <input value={locationName} maxLength={120} onChange={(event) => setLocationName(event.target.value)} />
              </label>
              <label className="field">
                Street address <span className="field-hint">(shown publicly)</span>
                <input value={locationAddress} maxLength={300} onChange={(event) => setLocationAddress(event.target.value)} />
              </label>
              <label className="field">
                Area or neighbourhood
                <input value={locationArea} maxLength={120} onChange={(event) => setLocationArea(event.target.value)} />
              </label>
              <div className="field-row">
                <label className="field">
                  City *
                  <input value={locationCity} maxLength={100} onChange={(event) => setLocationCity(event.target.value)} />
                </label>
                <label className="field">
                  State *
                  <input value={locationState} maxLength={100} onChange={(event) => setLocationState(event.target.value)} />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  Country *
                  <input value={locationCountry} maxLength={80} onChange={(event) => setLocationCountry(event.target.value)} />
                </label>
                <label className="field">
                  Timezone
                  <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                    {Array.from(new Set([timezone, ...TIMEZONES])).map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                  </select>
                </label>
              </div>
            </div>
          </section>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 9 }}>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save settings"}</button>
          </div>
        </div>
      </div>
    </>
  );
}
