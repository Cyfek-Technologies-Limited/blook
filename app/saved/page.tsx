"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { formatMoney, providerProfilePath } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { Icon } from "@/app/components/Icons";

type SavedItem = {
  id: string;
  savedAt: string;
  post: {
    id: string;
    caption: string | null;
    media: { mediaUrl: string; thumbnailUrl?: string | null; mediaType: "IMAGE" | "VIDEO" }[];
    vendor: { id: string; slug: string; businessName: string; profileImage: string | null; profileType?: string; averageRating: number };
    service: { name: string; price: number; currency: string } | null;
    category: { name: string; slug: string } | null;
    _count?: { likes: number; comments: number };
  };
};

type FollowingItem = {
  id: string;
  followedAt: string;
  vendor: {
    id: string;
    slug: string;
    businessName: string;
    description: string | null;
    profileImage: string | null;
    profileType?: string;
    averageRating: number;
    primaryCategory?: { name: string } | null;
    serviceCategories?: { id: string; name: string; slug: string }[];
    locations?: { city: string; state: string }[];
  };
};

export default function SavedPage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <SavedContent />
      </CustomerShell>
    </AccountGate>
  );
}

function SavedContent() {
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [following, setFollowing] = useState<FollowingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<SavedItem[]>("/v1/onboarding/me/saved"),
      apiRequest<FollowingItem[]>("/v1/onboarding/me/following"),
    ])
      .then(([savedResult, followingResult]) => {
        if (cancelled) return;
        setSaved(savedResult.data);
        setFollowing(followingResult.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your saved items.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unsave = async (postId: string) => {
    const previous = saved;
    setSaved((current) => current.filter((item) => item.post.id !== postId));
    try {
      await apiRequest(`/v1/posts/${encodeURIComponent(postId)}/save`, { method: "DELETE" });
    } catch {
      setSaved(previous);
      setError("Could not remove that saved look. Please try again.");
    }
  };

  const unfollow = async (vendorId: string) => {
    const previous = following;
    setFollowing((current) => current.filter((item) => item.vendor.id !== vendorId));
    try {
      await apiRequest(`/v1/vendors/${encodeURIComponent(vendorId)}/follow`, { method: "DELETE" });
    } catch {
      setFollowing(previous);
      setError("Could not unfollow right now. Please try again.");
    }
  };

  if (loading) {
    return (
      <div className="loading-stack">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-block" />
        <div className="skeleton skeleton-block" />
      </div>
    );
  }

  return (
    <>
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <section aria-labelledby="saved-looks-heading">
        <div className="section-title-row" style={{ marginTop: 0 }}>
          <h2 className="section-title" id="saved-looks-heading">Saved looks</h2>
          <span className="row-meta" style={{ margin: 0 }}>{saved.length} saved</span>
        </div>
        {saved.length === 0 ? (
          <div className="panel">
            <div className="empty-box">
              <span className="empty-box-icon"><Icon name="bookmark" size={22} /></span>
              <h3>Nothing saved yet</h3>
              <p>Tap the bookmark on any look in Discover to keep it here for later.</p>
              <Link href="/discover" className="btn btn-primary btn-sm">Browse Discover</Link>
            </div>
          </div>
        ) : (
          <div className="masonry">
            {saved.map(({ post }) => {
              const media = post.media[0];
              const profileHref = providerProfilePath({ profileType: post.vendor.profileType, slug: post.vendor.slug });
              const title = post.caption?.split("\n")[0]?.trim() || post.service?.name || post.category?.name || "Beauty look";
              return (
                <article key={post.id} className="masonry-item">
                  <div className="look-card">
                    {media ? (
                      media.mediaType === "VIDEO" ? <video src={media.mediaUrl} muted playsInline preload="metadata" /> : <img src={media.thumbnailUrl || media.mediaUrl} alt={post.caption || title} loading="lazy" />
                    ) : <div style={{ paddingTop: "120%" }} />}
                    <div className="look-card-actions">
                      <button type="button" className="look-btn active" aria-label="Remove from saved" onClick={() => void unsave(post.id)}>
                        <Icon name="bookmark" size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="look-copy">
                    <Link href={profileHref} className="look-vendor-link">
                      <h3>{title}</h3>
                      <p>{post.vendor.businessName}{post.category?.name ? ` · ${post.category.name}` : ""}</p>
                    </Link>
                    {post.service && post.service.price > 0 && <strong>{formatMoney(post.service.price, post.service.currency)}</strong>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="following-heading" style={{ marginTop: 28 }}>
        <div className="section-title-row" style={{ marginTop: 0 }}>
          <h2 className="section-title" id="following-heading">Professionals you follow</h2>
          <span className="row-meta" style={{ margin: 0 }}>{following.length} following</span>
        </div>
        {following.length === 0 ? (
          <div className="panel">
            <div className="empty-box">
              <span className="empty-box-icon"><Icon name="users" size={22} /></span>
              <h3>You&apos;re not following anyone yet</h3>
              <p>Follow professionals and salons to keep up with their newest work.</p>
              <Link href="/search" className="btn btn-primary btn-sm">Find people to follow</Link>
            </div>
          </div>
        ) : (
          <div className="provider-grid">
            {following.map(({ vendor }) => {
              const href = providerProfilePath({ profileType: vendor.profileType, slug: vendor.slug });
              const categories = vendor.profileType === "PROFESSIONAL"
                ? [vendor.primaryCategory?.name].filter(Boolean)
                : (vendor.serviceCategories ?? []).slice(0, 3).map((item) => item.name);
              const location = vendor.locations?.[0] ? [vendor.locations[0].city, vendor.locations[0].state].filter(Boolean).join(", ") : "";
              return (
                <div key={vendor.id} className="provider-card" style={{ flexDirection: "column" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <div className="avatar" style={{ width: 54, height: 54, fontSize: 18 }}>
                      {vendor.profileImage ? <img src={vendor.profileImage} alt={vendor.businessName} /> : vendor.businessName.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="provider-card-main">
                      <h3>{vendor.businessName}</h3>
                      <p className="meta">{(categories as string[]).join(" · ") || "Beauty services"}{location ? ` · ${location}` : ""}</p>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    <Link href={href} className="btn btn-outline btn-sm" style={{ flex: 1 }}>View profile</Link>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => void unfollow(vendor.id)}>Unfollow</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
