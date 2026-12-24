"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { fetchCatalog, fetchOnboardingStatus, formatDate, INTEREST_LABELS } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { MediaPicker } from "@/app/components/MediaPicker";
import { Icon } from "@/app/components/Icons";

type CustomerProfile = {
  firstName: string;
  lastName: string;
  city: string | null;
  state: string | null;
  country: string;
  bio: string | null;
  image: string | null;
  interests: string[];
  onboardingCompleted?: boolean;
};

type ReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  vendor: { businessName: string; slug: string; profileType?: string };
  booking: { service: { name: string } };
};

export default function ProfilePage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <ProfileContent />
      </CustomerShell>
    </AccountGate>
  );
}

function ProfileContent() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [user, setUser] = useState<{ name: string; username: string; email: string } | null>(null);
  const [interestsOptions, setInterestsOptions] = useState<string[]>(Object.keys(INTEREST_LABELS));
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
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
        const [status, profileResult, catalog, reviewsResult] = await Promise.all([
          fetchOnboardingStatus(),
          apiRequest<{ profile: CustomerProfile }>("/v1/onboarding/customer"),
          fetchCatalog().catch(() => null),
          apiRequest<ReviewItem[]>("/v1/onboarding/me/reviews").catch(() => ({ data: [] as ReviewItem[] })),
        ]);
        if (cancelled) return;
        setUser(status.user);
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
        setReviews(reviewsResult.data);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your profile.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/v1/onboarding/customer", {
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
      setNotice("Your profile has been updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-stack">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-block" />
      </div>
    );
  }

  return (
    <>
      {user && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
            <div className="avatar avatar-lg">{image ? <img src={image} alt="Profile" /> : (firstName || user.name || "B").slice(0, 1).toUpperCase()}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <h1 className="dash-title" style={{ marginTop: 0 }}>{firstName || user.name} {lastName}</h1>
              <p className="dash-sub">@{user.username} · {user.email}</p>
              <div className="chip-row" style={{ marginTop: 8 }}>
                <span className="badge badge-brand">Blook customer</span>
                {city && <span className="badge"><Icon name="pin" size={12} /> {city}{stateRegion ? `, ${stateRegion}` : ""}</span>}
              </div>
            </div>
            <Link href="/appointments" className="btn btn-outline btn-sm">Appointments</Link>
            <Link href="/settings" className="btn btn-outline btn-sm">Settings</Link>
          </div>
        </div>
      )}

      {notice && <p className="alert alert-success" role="status" style={{ marginBottom: 14 }}>{notice}</p>}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <form onSubmit={submit}>
        <div className="panel">
          <div className="panel-head">
            <h2>Personal details</h2>
            <span>Visible to professionals you book with</span>
          </div>
          <div className="form-grid">
            <div className="field-row">
              <label className="field">
                First name *
                <input required maxLength={60} value={firstName} onChange={(event) => setFirstName(event.target.value)} />
              </label>
              <label className="field">
                Last name *
                <input required maxLength={60} value={lastName} onChange={(event) => setLastName(event.target.value)} />
              </label>
            </div>
            <div className="field-row-3">
              <label className="field">
                City or general location *
                <input required maxLength={100} value={city} onChange={(event) => setCity(event.target.value)} />
              </label>
              <label className="field">
                State <span className="field-hint">(optional)</span>
                <input maxLength={100} value={stateRegion} onChange={(event) => setStateRegion(event.target.value)} />
              </label>
              <label className="field">
                Country
                <input maxLength={80} value={country} onChange={(event) => setCountry(event.target.value)} />
              </label>
            </div>
            <MediaPicker value={image} onChange={setImage} purpose="avatar" label="Profile picture" hint="JPG, PNG, WEBP or AVIF up to 12 MB." circular />
            <label className="field">
              Short bio <span className="field-hint">(optional)</span>
              <textarea maxLength={1000} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="A line about your beauty style or what you're looking for." />
            </label>
            <div className="field">
              <span>Beauty interests</span>
              <div className="chip-row" role="group" aria-label="Beauty interests">
                {interestsOptions.map((interest) => {
                  const active = interests.includes(interest);
                  return (
                    <button key={interest} type="button" className={`chip brand${active ? " selected" : ""}`} aria-pressed={active} onClick={() => setInterests((current) => (active ? current.filter((item) => item !== interest) : [...current, interest]))}>
                      {active && <Icon name="check" size={13} />}
                      {INTEREST_LABELS[interest] ?? interest}
                    </button>
                  );
                })}
              </div>
              <span className="field-hint">These help personalise your Discover feed.</span>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <button type="submit" className="btn btn-primary" disabled={busy || !firstName.trim() || !lastName.trim() || !(city ?? "").trim()}>{busy ? "Saving…" : "Save changes"}</button>
          </div>
        </div>
      </form>

      <div className="dash-grid" style={{ marginTop: 14 }}>
        <section className="panel" aria-labelledby="my-reviews-heading">
          <div className="panel-head">
            <h2 id="my-reviews-heading">Reviews you&apos;ve written</h2>
            <span>{reviews.length} review{reviews.length === 1 ? "" : "s"}</span>
          </div>
          {reviews.length === 0 ? (
            <div className="empty-box" style={{ padding: "20px 8px" }}>
              <span className="empty-box-icon"><Icon name="star" size={21} /></span>
              <h3>You haven&apos;t written any reviews yet</h3>
              <p>After a completed appointment, you can share your experience to help others.</p>
              <Link href="/appointments" className="btn btn-outline btn-sm">View appointments</Link>
            </div>
          ) : (
            reviews.map((review) => (
              <div key={review.id} className="review-card" style={{ boxShadow: "none" }}>
                <div className="review-head">
                  <div className="avatar avatar-sm">{review.vendor.businessName.slice(0, 1).toUpperCase()}</div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p className="row-title">{review.vendor.businessName}</p>
                    <p className="row-meta">{review.booking?.service?.name ?? "Appointment"} · {formatDate(review.createdAt)}</p>
                  </div>
                  <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                </div>
                {review.comment && <p>{review.comment}</p>}
              </div>
            ))
          )}
        </section>
        <div className="dash-stack">
          <Link href="/saved" className="panel" style={{ textDecoration: "none", display: "flex", gap: 12, alignItems: "center" }}>
            <span className="empty-box-icon"><Icon name="bookmark" size={20} /></span>
            <span style={{ flex: 1 }}>
              <span className="row-title" style={{ display: "block" }}>Saved looks &amp; following</span>
              <span className="row-meta" style={{ display: "block" }}>Revisit your favourite looks and professionals</span>
            </span>
            <Icon name="arrow" size={17} />
          </Link>
          <Link href="/appointments" className="panel" style={{ textDecoration: "none", display: "flex", gap: 12, alignItems: "center" }}>
            <span className="empty-box-icon"><Icon name="calendar" size={20} /></span>
            <span style={{ flex: 1 }}>
              <span className="row-title" style={{ display: "block" }}>Appointments</span>
              <span className="row-meta" style={{ display: "block" }}>Upcoming visits, deposits and history</span>
            </span>
            <Icon name="arrow" size={17} />
          </Link>
          <Link href="/messages" className="panel" style={{ textDecoration: "none", display: "flex", gap: 12, alignItems: "center" }}>
            <span className="empty-box-icon"><Icon name="message" size={20} /></span>
            <span style={{ flex: 1 }}>
              <span className="row-title" style={{ display: "block" }}>Messages</span>
              <span className="row-meta" style={{ display: "block" }}>Chat with your professionals and salons</span>
            </span>
            <Icon name="arrow" size={17} />
          </Link>
        </div>
      </div>
    </>
  );
}
