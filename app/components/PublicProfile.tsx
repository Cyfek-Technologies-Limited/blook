"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiRequest, ApiError } from "@/app/lib/api";
import { BUSINESS_TYPE_LABELS, DAY_LABELS, formatDate, formatHour, formatMoney, WORK_ARRANGEMENT_LABELS, type HourRecord } from "@/app/lib/onboarding-client";
import { BookingPanel, type BookableService } from "./BookingPanel";
import { Icon } from "./Icons";

type PublicService = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  pricingType: "FIXED" | "STARTING_FROM" | "CONSULTATION";
  currency: string;
  durationMinutes: number;
  category: { id: string; name: string; slug: string } | null;
  staff?: { id: string; name: string }[];
};

type PublicPost = {
  id: string;
  caption: string | null;
  category: { id: string; name: string; slug: string } | null;
  service: { id: string; name: string } | null;
  staff?: { id: string; name: string } | null;
  media: { mediaUrl: string; thumbnailUrl?: string | null; mediaType: "IMAGE" | "VIDEO"; width?: number | null; height?: number | null }[];
  _count?: { likes: number; comments: number };
};

type PublicTeamMember = {
  id: string;
  name: string;
  title: string | null;
  profileImage: string | null;
  role: string;
  services: { id: string; name: string }[];
};

type PublicReview = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  customer: { name: string; username: string; image: string | null };
  booking: { service: { name: string } | null } | null;
};

type PublicProfileData = {
  kind: "PROFESSIONAL" | "BUSINESS";
  id: string;
  userId: string;
  handle: string;
  slug: string;
  displayName: string;
  bio?: string | null;
  description?: string | null;
  profileImage: string | null;
  coverImage: string | null;
  primaryCategory?: { id: string; name: string; slug: string } | null;
  categories: { id: string; name: string; slug: string }[];
  yearsExperience?: number | null;
  workArrangements?: string[];
  businessType?: string;
  businessEmail?: string | null;
  businessPhone?: string | null;
  website?: string | null;
  location: { name?: string; address?: string; area?: string | null; city?: string; state?: string; country?: string } | null;
  services: PublicService[];
  team?: PublicTeamMember[];
  portfolio: PublicPost[];
  hours: HourRecord[];
  reviews: PublicReview[];
  verified: boolean;
  averageRating: number;
  totalReviews: number;
  counts: { followers: number; posts: number; reviews: number; bookings: number };
  isFollowing: boolean;
  timezone: string;
};

export function PublicProfile({ kind }: { kind: "professional" | "business" }) {
  const params = useParams<{ username?: string; slug?: string }>();
  const rawHandle = kind === "professional" ? params.username : params.slug;
  const handle = typeof rawHandle === "string" ? rawHandle : Array.isArray(rawHandle) ? rawHandle[0] ?? "" : "";

  const [data, setData] = useState<PublicProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [followBusy, setFollowBusy] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");
  const [bookServiceId, setBookServiceId] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const [messageBusy, setMessageBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!handle) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setNotFound(false);
    const endpoint = kind === "professional" ? "professionals" : "businesses";
    apiRequest<PublicProfileData>(`/v1/profiles/${endpoint}/${encodeURIComponent(handle)}`)
      .then((result) => {
        if (cancelled) return;
        setData(result.data);
        setFollowing(result.data.isFollowing);
        setFollowers(result.data.counts.followers);
        setActiveCategory("all");
      })
      .catch((reason) => {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 404) setNotFound(true);
        else setError(reason instanceof Error ? reason.message : "Could not load this profile.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [handle, kind]);

  const bookableServices: BookableService[] = useMemo(
    () => (data?.services ?? []).map((service) => ({ id: service.id, name: service.name, price: service.price, pricingType: service.pricingType, currency: service.currency, durationMinutes: service.durationMinutes })),
    [data],
  );

  const filteredServices = useMemo(() => {
    if (!data) return [];
    if (activeCategory === "all") return data.services;
    return data.services.filter((service) => service.category?.slug === activeCategory);
  }, [data, activeCategory]);

  const filteredPortfolio = useMemo(() => {
    if (!data) return [];
    if (activeCategory === "all") return data.portfolio;
    return data.portfolio.filter((post) => post.category?.slug === activeCategory);
  }, [data, activeCategory]);

  const loginRedirect = () => {
    window.location.assign(`/auth?mode=sign-in&returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
  };

  const toggleFollow = async () => {
    if (!data) return;
    setFollowBusy(true);
    setNotice("");
    try {
      const result = await apiRequest<{ following: boolean }>(`/v1/vendors/${encodeURIComponent(data.id)}/follow`, { method: following ? "DELETE" : "POST" });
      const next = Boolean(result.data.following);
      setFollowing(next);
      setFollowers((current) => Math.max(0, current + (next ? 1 : -1)));
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) { loginRedirect(); return; }
      setNotice(reason instanceof Error ? reason.message : "Could not update follow. Please try again.");
    } finally {
      setFollowBusy(false);
    }
  };

  const share = async () => {
    if (!data) return;
    const url = window.location.href;
    const title = `${data.displayName} on Blook`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("Profile link copied to clipboard.");
      }
    } catch {
      // User dismissed the share sheet or clipboard is unavailable.
    }
  };

  const message = async () => {
    if (!data) return;
    setMessageBusy(true);
    setNotice("");
    try {
      await apiRequest("/v1/conversations", {
        method: "POST",
        body: JSON.stringify({ userId: data.userId, message: `Hi ${data.displayName}, I'd like to ask about your services on Blook.` }),
      });
      window.location.assign("/messages");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) { loginRedirect(); return; }
      setNotice(reason instanceof Error ? reason.message : "Could not start a conversation right now.");
      setMessageBusy(false);
    }
  };

  const scrollToBooking = (serviceId?: string) => {
    if (serviceId) setBookServiceId(serviceId);
    window.setTimeout(() => document.getElementById("booking")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };

  if (loading) {
    return (
      <div className="profile-page">
        <header className="profile-top"><Link href="/" aria-label="Blook home"><img src="/blook.png" alt="Blook" /></Link></header>
        <div className="profile-cover" />
        <div className="profile-wrap loading-stack" style={{ marginTop: 24 }}>
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="profile-page">
        <header className="profile-top"><Link href="/" aria-label="Blook home"><img src="/blook.png" alt="Blook" /></Link></header>
        <div className="profile-wrap">
          <div className="panel" style={{ marginTop: 40 }}>
            <div className="empty-box">
              <span className="empty-box-icon"><Icon name="search" size={22} /></span>
              <h3>{error || "We couldn't find that profile"}</h3>
              <p>{notFound ? "This profile doesn't exist or isn't public yet. Check the link or discover other professionals on Blook." : error}</p>
              <Link href="/" className="btn btn-primary btn-sm">Explore Blook</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isBusiness = data.kind === "BUSINESS";
  const locationText = data.location ? [data.location.area, data.location.city, data.location.state, data.location.country].filter(Boolean).join(", ") : "";
  const description = isBusiness ? data.description : data.bio;
  const categoryLabel = isBusiness
    ? data.categories.map((category) => category.name).slice(0, 3).join(" · ") || (data.businessType ? BUSINESS_TYPE_LABELS[data.businessType] ?? data.businessType : "Beauty business")
    : data.primaryCategory?.name ?? "Beauty professional";
  const publicUrl = typeof window !== "undefined" ? window.location.href : "";
  const websiteHref = data.website ? (/^https?:\/\//i.test(data.website) ? data.website : `https://${data.website}`) : null;

  return (
    <div className="profile-page">
      <header className="profile-top">
        <Link href="/" aria-label="Blook home"><img src="/blook.png" alt="Blook" /></Link>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Link href="/search" className="btn btn-ghost btn-sm"><Icon name="search" size={16} /> Explore</Link>
        </div>
      </header>
      <div className="profile-cover" style={data.coverImage ? { backgroundImage: `url(${data.coverImage})` } : undefined} />
      <div className="profile-wrap">
        <div className="profile-identity">
          <div className="profile-avatar">
            {data.profileImage ? <img src={data.profileImage} alt={data.displayName} /> : data.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="profile-id-main">
            <div className="chip-row" style={{ marginBottom: 6 }}>
              <span className="badge badge-brand">{isBusiness ? "Salon / business" : "Independent professional"}</span>
              {data.verified && <span className="badge badge-success"><Icon name="check" size={12} /> Verified on Blook</span>}
              {data.averageRating > 0 && <span className="badge"><span aria-hidden="true" style={{ color: "var(--brand)" }}>★</span> {data.averageRating.toFixed(1)} ({data.totalReviews})</span>}
            </div>
            <h1>{data.displayName}</h1>
            <div className="profile-id-meta">
              <span>{categoryLabel}</span>
              {locationText && <span><Icon name="pin" size={13} /> {locationText}</span>}
              {!isBusiness && data.yearsExperience ? <span>{data.yearsExperience} years experience</span> : null}
            </div>
          </div>
        </div>

        <div className="profile-actions">
          <button type="button" className="btn btn-primary" onClick={() => scrollToBooking()}>Book appointment</button>
          <button type="button" className="btn btn-outline" disabled={followBusy} onClick={() => void toggleFollow()}>{following ? "Following" : "Follow"}</button>
          <button type="button" className="btn btn-outline" onClick={() => void share()}><Icon name="share" size={15} /> Share</button>
          <button type="button" className="btn btn-outline" disabled={messageBusy} onClick={() => void message()}><Icon name="message" size={15} /> {messageBusy ? "Opening…" : "Message"}</button>
        </div>

        {notice && <p className="alert alert-info" role="status" style={{ marginTop: 10 }}>{notice}</p>}

        {description && <p className="profile-bio">{description}</p>}

        <div className="profile-stats">
          <span><b>{followers}</b> followers</span>
          <span><b>{data.counts.posts}</b> portfolio posts</span>
          <span><b>{data.totalReviews}</b> reviews</span>
          {isBusiness && <span><b>{data.team?.length ?? 0}</b> team members</span>}
        </div>

        {isBusiness && (data.businessEmail || data.businessPhone || websiteHref) && (
          <div className="contact-list">
            {data.businessEmail && <a href={`mailto:${data.businessEmail}`}><Icon name="mail" size={15} /> {data.businessEmail}</a>}
            {data.businessPhone && <a href={`tel:${data.businessPhone}`}><Icon name="phone" size={15} /> {data.businessPhone}</a>}
            {websiteHref && <a href={websiteHref} target="_blank" rel="noopener noreferrer"><Icon name="arrow" size={15} /> Website</a>}
          </div>
        )}

        <div className="profile-grid">
          <div>
            <section className="profile-section" aria-labelledby="services-heading">
              <h2 id="services-heading">Services &amp; prices</h2>
              {data.categories.length > 1 && (
                <div className="cat-strip" role="tablist" aria-label="Filter by category" style={{ marginBottom: 12 }}>
                  <button type="button" role="tab" aria-selected={activeCategory === "all"} className={`chip${activeCategory === "all" ? " brand selected" : ""}`} onClick={() => setActiveCategory("all")}>All</button>
                  {data.categories.map((category) => (
                    <button key={category.id} type="button" role="tab" aria-selected={activeCategory === category.slug} className={`chip${activeCategory === category.slug ? " brand selected" : ""}`} onClick={() => setActiveCategory(category.slug)}>
                      {category.name}
                    </button>
                  ))}
                </div>
              )}
              {filteredServices.length === 0 ? (
                <p className="field-hint">No services listed{activeCategory === "all" ? " yet" : " in this category"}.</p>
              ) : (
                <div className="service-card-grid">
                  {filteredServices.map((service) => (
                    <article key={service.id} className="pub-service">
                      <span className="badge badge-brand" style={{ alignSelf: "flex-start" }}>{service.category?.name ?? "Service"}</span>
                      <h3>{service.name}</h3>
                      {service.description && <p>{service.description}</p>}
                      <p><Icon name="clock" size={12} /> {service.durationMinutes} minutes</p>
                      <div className="pub-service-foot">
                        <strong>{service.pricingType === "CONSULTATION" ? "Price on consultation" : `${service.pricingType === "STARTING_FROM" ? "From " : ""}${formatMoney(service.price, service.currency)}`}</strong>
                        <button type="button" className="btn btn-dark btn-sm" onClick={() => scrollToBooking(service.id)}>Book</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="profile-section" aria-labelledby="portfolio-heading">
              <div className="panel-head" style={{ marginBottom: 12 }}>
                <h2 id="portfolio-heading" style={{ margin: 0 }}>Portfolio</h2>
                <span>{filteredPortfolio.length} post{filteredPortfolio.length === 1 ? "" : "s"}</span>
              </div>
              {filteredPortfolio.length === 0 ? (
                <p className="field-hint">{activeCategory === "all" ? "No portfolio posts yet." : "No portfolio posts in this category yet."}</p>
              ) : (
                <div className="masonry">
                  {filteredPortfolio.map((post) => {
                    const media = post.media[0];
                    return (
                      <article key={post.id} className="masonry-item">
                        <div className="look-card">
                          {media ? (
                            media.mediaType === "VIDEO" ? <video src={media.mediaUrl} controls playsInline preload="metadata" /> : <img src={media.thumbnailUrl || media.mediaUrl} alt={post.caption || `Work by ${data.displayName}`} loading="lazy" />
                          ) : <div style={{ paddingTop: "110%" }} />}
                        </div>
                        {(post.caption || post.category) && (
                          <div className="look-copy">
                            {post.caption && <h3>{post.caption}</h3>}
                            <p>
                              {[post.category?.name, post.service?.name, post.staff?.name].filter(Boolean).join(" · ")}
                            </p>
                            {post._count && <p>{post._count.likes} likes · {post._count.comments} comments</p>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {isBusiness && data.team && data.team.length > 0 && (
              <section className="profile-section" aria-labelledby="team-heading">
                <h2 id="team-heading">Meet the team</h2>
                <div className="team-grid">
                  {data.team.map((member) => (
                    <article key={member.id} className="pub-member">
                      <div className="avatar">{member.profileImage ? <img src={member.profileImage} alt="" /> : member.name.slice(0, 1).toUpperCase()}</div>
                      <div style={{ minWidth: 0 }}>
                        <h3>{member.name}</h3>
                        <p>{member.title || (member.role === "MANAGER" ? "Manager" : "Beauty professional")}{member.services.length ? ` · ${member.services.slice(0, 2).map((service) => service.name).join(", ")}` : ""}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <section className="profile-section" aria-labelledby="reviews-heading">
              <div className="panel-head" style={{ marginBottom: 12 }}>
                <h2 id="reviews-heading" style={{ margin: 0 }}>Reviews</h2>
                <span>{data.totalReviews} review{data.totalReviews === 1 ? "" : "s"}</span>
              </div>
              {data.reviews.length === 0 ? (
                <p className="field-hint">No reviews yet. Reviews come from customers after completed appointments.</p>
              ) : (
                data.reviews.map((review) => (
                  <article key={review.id} className="review-card" style={{ boxShadow: "none" }}>
                    <div className="review-head">
                      <div className="avatar avatar-sm">{review.customer.image ? <img src={review.customer.image} alt="" /> : review.customer.name.slice(0, 1).toUpperCase()}</div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p className="row-title">{review.customer.name}</p>
                        <p className="row-meta">{review.booking?.service?.name ?? "Appointment"} · {formatDate(review.createdAt)}</p>
                      </div>
                      <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}{"☆".repeat(Math.max(0, 5 - review.rating))}</span>
                    </div>
                    {review.comment && <p>{review.comment}</p>}
                  </article>
                ))
              )}
            </section>
          </div>

          <div>
            <BookingPanel vendorId={data.id} services={bookableServices} timezone={data.timezone} preselectServiceId={bookServiceId} />

            <section className="panel" style={{ marginTop: 14 }} aria-labelledby="hours-heading">
              <div className="panel-head">
                <h2 id="hours-heading">Hours</h2>
                <span>{data.timezone}</span>
              </div>
              {data.hours.length === 0 ? (
                <p className="field-hint">Opening hours haven&apos;t been set yet. Message the professional to confirm availability.</p>
              ) : (
                <div className="hours-list">
                  {DAY_LABELS.map((label, day) => {
                    const hour = data.hours.find((item) => item.dayOfWeek === day);
                    return (
                      <div key={label} className="hours-row">
                        <span>{label}</span>
                        <span>{hour ? formatHour(hour) : "Closed"}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {isBusiness && data.categories.length > 0 && (
              <section className="panel" style={{ marginTop: 14 }} aria-labelledby="about-heading">
                <div className="panel-head">
                  <h2 id="about-heading">About</h2>
                </div>
                <dl className="summary-list">
                  <div className="summary-row"><dt>Business type</dt><dd>{data.businessType ? BUSINESS_TYPE_LABELS[data.businessType] ?? data.businessType : "Beauty business"}</dd></div>
                  {locationText && <div className="summary-row"><dt>Location</dt><dd>{locationText}</dd></div>}
                  <div className="summary-row"><dt>Categories</dt><dd>{data.categories.map((category) => category.name).join(", ")}</dd></div>
                </dl>
              </section>
            )}

            {!isBusiness && (locationText || (data.workArrangements?.length ?? 0) > 0) && (
              <section className="panel" style={{ marginTop: 14 }} aria-labelledby="about-heading">
                <div className="panel-head">
                  <h2 id="about-heading">About</h2>
                </div>
                <dl className="summary-list">
                  {locationText && <div className="summary-row"><dt>Location</dt><dd>{locationText}</dd></div>}
                  {(data.workArrangements?.length ?? 0) > 0 && <div className="summary-row"><dt>Works</dt><dd>{(data.workArrangements ?? []).map((item) => WORK_ARRANGEMENT_LABELS[item] ?? item).join("; ")}</dd></div>}
                  <div className="summary-row"><dt>Profile</dt><dd><a className="app-link" href={publicUrl} onClick={(event) => { event.preventDefault(); void share(); }}>Share this profile</a></dd></div>
                </dl>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
