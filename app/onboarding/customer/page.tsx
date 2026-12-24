"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiRequest, ApiError } from "@/app/lib/api";
import { fetchCatalog, fetchOnboardingStatus, INTEREST_LABELS } from "@/app/lib/onboarding-client";
import { OnboardingShell } from "@/app/components/OnboardingShell";
import { MediaPicker } from "@/app/components/MediaPicker";
import { Icon } from "@/app/components/Icons";

type CustomerProfileForm = {
  firstName: string;
  lastName: string;
  city: string;
  state: string | null;
  country: string;
  bio: string | null;
  image: string | null;
  interests: string[];
  onboardingCompleted?: boolean;
};

export default function CustomerOnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [interestsOptions, setInterestsOptions] = useState<string[]>(Object.keys(INTEREST_LABELS));
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("");
  const [country, setCountry] = useState("Nigeria");
  const [bio, setBio] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [interests, setInterests] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await fetchOnboardingStatus();
        if (cancelled) return;
        if (status.onboarding.purpose !== "CUSTOMER") {
          window.location.replace(status.onboarding.destination === "/onboarding/customer" ? "/onboarding" : status.onboarding.destination);
          return;
        }
        if (status.onboarding.destination === "/discover") {
          window.location.replace("/discover");
          return;
        }
        const [profileResult, catalog] = await Promise.all([
          apiRequest<{ profile: CustomerProfileForm }>("/v1/onboarding/customer"),
          fetchCatalog().catch(() => null),
        ]);
        if (cancelled) return;
        if (catalog?.interests?.length) setInterestsOptions(catalog.interests);
        const profile = profileResult.data.profile;
        setFirstName(profile.firstName ?? "");
        setLastName(profile.lastName ?? "");
        setCity(profile.city ?? "");
        setStateRegion(profile.state ?? "");
        setCountry(profile.country || "Nigeria");
        setBio(profile.bio ?? "");
        setImage(profile.image ?? null);
        setInterests(profile.interests ?? []);
        setLoading(false);
      } catch (reason) {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          window.location.replace("/auth?mode=sign-in&returnTo=%2Fonboarding%2Fcustomer");
          return;
        }
        setError(reason instanceof Error ? reason.message : "Could not load your onboarding details.");
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleInterest = (interest: string) => {
    setInterests((current) => (current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest]));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ destination: string }>("/v1/onboarding/customer", {
        method: "PUT",
        body: JSON.stringify({
          firstName,
          lastName,
          city,
          state: stateRegion.trim() || null,
          country,
          bio: bio.trim() || null,
          image,
          interests,
        }),
      });
      window.location.assign(`${result.data.destination || "/discover"}?welcome=1`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your profile. Please try again.");
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Customer setup"
      title="Let's set up your Blook profile"
      subtitle="This takes less than a minute. Your name and city help us show professionals near you."
    >
      {loading ? (
        <div className="ob-card loading-stack">
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="ob-card">
            <div className="ob-section">
              <p className="ob-section-title">About you</p>
              <div className="form-grid">
                <div className="field-row">
                  <label className="field">
                    First name *
                    <input required autoComplete="given-name" maxLength={60} value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="e.g. Ada" />
                  </label>
                  <label className="field">
                    Last name *
                    <input required autoComplete="family-name" maxLength={60} value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="e.g. Obi" />
                  </label>
                </div>
                <div className="field-row-3">
                  <label className="field">
                    City or general location *
                    <input required autoComplete="address-level2" maxLength={100} value={city} onChange={(event) => setCity(event.target.value)} placeholder="e.g. Lagos" />
                  </label>
                  <label className="field">
                    State <span className="field-hint">(optional)</span>
                    <input maxLength={100} value={stateRegion} onChange={(event) => setStateRegion(event.target.value)} placeholder="e.g. Lagos" />
                  </label>
                  <label className="field">
                    Country
                    <input maxLength={80} value={country} onChange={(event) => setCountry(event.target.value)} placeholder="Nigeria" />
                  </label>
                </div>
                <MediaPicker value={image} onChange={setImage} purpose="avatar" label="Profile picture (optional)" hint="Add a photo so professionals recognise your bookings." circular />
                <label className="field">
                  Short bio <span className="field-hint">(optional)</span>
                  <textarea maxLength={1000} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="A line about your beauty style or what you're looking for." />
                </label>
              </div>
            </div>
            <div className="ob-section">
              <p className="ob-section-title">What beauty do you love?</p>
              <p className="ob-card-sub" style={{ marginBottom: 12 }}>Pick as many as you like. These personalise your Discover feed and recommendations.</p>
              <div className="chip-row" role="group" aria-label="Beauty interests">
                {interestsOptions.map((interest) => {
                  const active = interests.includes(interest);
                  return (
                    <button key={interest} type="button" className={`chip brand${active ? " selected" : ""}`} aria-pressed={active} onClick={() => toggleInterest(interest)}>
                      {active && <Icon name="check" size={13} />}
                      {INTEREST_LABELS[interest] ?? interest}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <span className="ob-footnote" style={{ margin: 0 }}>You can change these details anytime from your profile.</span>
            <div className="ob-actions-right">
              <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !firstName.trim() || !lastName.trim() || !city.trim()}>
                {busy ? "Saving…" : "Complete setup"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </form>
      )}
    </OnboardingShell>
  );
}
