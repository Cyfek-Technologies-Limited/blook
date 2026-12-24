"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest, type FeedPost } from "@/app/lib/api";
import { formatMoney, providerProfilePath } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { Icon } from "@/app/components/Icons";

type FeedItem = Omit<FeedPost, "vendor"> & {
  vendor?: { id: string; slug: string; businessName: string; profileImage?: string | null; profileType?: string; averageRating?: number };
  staff?: { id: string; name: string } | null;
};

const CATEGORIES: { label: string; slug?: string }[] = [
  { label: "All" },
  { label: "Braids", slug: "braids" },
  { label: "Locs", slug: "locs" },
  { label: "Natural hair", slug: "natural-hair" },
  { label: "Wigs", slug: "wigs" },
  { label: "Haircuts", slug: "haircuts" },
  { label: "Nails", slug: "nails" },
  { label: "Lashes", slug: "lashes" },
  { label: "Makeup", slug: "makeup" },
  { label: "Brows", slug: "brows" },
  { label: "Treatments", slug: "hair-treatments" },
];

export default function DiscoverPage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <DiscoverContent />
      </CustomerShell>
    </AccountGate>
  );
}

function DiscoverContent() {
  const [category, setCategory] = useState("All");
  const [posts, setPosts] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [welcome, setWelcome] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("welcome") === "1") setWelcome(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const slug = CATEGORIES.find((item) => item.label === category)?.slug;
    const params = new URLSearchParams({ limit: "30" });
    if (slug) params.set("category", slug);
    apiRequest<FeedItem[]>(`/v1/feed?${params.toString()}`)
      .then((result) => {
        if (!cancelled) setPosts(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load the Blook feed.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  const toggleLike = async (id: string) => {
    const target = posts.find((post) => post.id === id);
    if (!target) return;
    const liked = Boolean(target.likes?.length);
    setPosts((current) => current.map((post) => post.id === id
      ? { ...post, likes: liked ? [] : [{ id: "mine" }], _count: { likes: Math.max(0, (post._count?.likes ?? 0) + (liked ? -1 : 1)), comments: post._count?.comments ?? 0 } }
      : post));
    try {
      await apiRequest(`/v1/posts/${encodeURIComponent(id)}/like`, { method: liked ? "DELETE" : "POST" });
    } catch {
      setPosts((current) => current.map((post) => post.id === id
        ? { ...post, likes: liked ? [{ id: "mine" }] : [], _count: { likes: Math.max(0, (post._count?.likes ?? 0) + (liked ? 1 : -1)), comments: post._count?.comments ?? 0 } }
        : post));
      setError("Could not update that like. Please try again.");
    }
  };

  const toggleSave = async (id: string) => {
    const target = posts.find((post) => post.id === id);
    if (!target) return;
    const saved = Boolean(target.saves?.length);
    setPosts((current) => current.map((post) => (post.id === id ? { ...post, saves: saved ? [] : [{ id: "mine" }] } : post)));
    try {
      await apiRequest(`/v1/posts/${encodeURIComponent(id)}/save`, { method: saved ? "DELETE" : "POST" });
    } catch {
      setPosts((current) => current.map((post) => (post.id === id ? { ...post, saves: saved ? [{ id: "mine" }] : [] } : post)));
      setError("Could not save that post. Please try again.");
    }
  };

  return (
    <>
      {welcome && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span>You&apos;re all set! Discover your next favourite beauty professional on Blook.</span>
          <button type="button" className="icon-btn" aria-label="Dismiss welcome message" onClick={() => setWelcome(false)}><Icon name="close" size={15} /></button>
        </div>
      )}

      <div className="cat-strip" role="tablist" aria-label="Filter by category">
        {CATEGORIES.map((item) => (
          <button key={item.label} type="button" role="tab" aria-selected={category === item.label} className={`chip${category === item.label ? " selected" : ""}`} onClick={() => setCategory(item.label)}>
            {item.label}
          </button>
        ))}
      </div>

      {error && <p className="alert alert-error" role="alert" style={{ margin: "14px 0" }}>{error}</p>}

      {loading ? (
        <div className="masonry" style={{ marginTop: 14 }} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <div key={index} className="masonry-item"><div className="skeleton" style={{ height: 140 + (index % 3) * 44 }} /></div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="sparkle" size={22} /></span>
            <h3>No looks here yet</h3>
            <p>When professionals share their work, it will appear in your Discover feed. Try another category or explore the professionals already on Blook.</p>
            <Link href="/search" className="btn btn-primary btn-sm">Find professionals</Link>
          </div>
        </div>
      ) : (
        <div className="masonry" style={{ marginTop: 14 }}>
          {posts.map((post) => {
            const media = post.media?.[0];
            const liked = Boolean(post.likes?.length);
            const saved = Boolean(post.saves?.length);
            const profileHref = post.vendor ? providerProfilePath({ profileType: post.vendor.profileType, slug: post.vendor.slug }) : "/search";
            const title = post.caption?.split("\n")[0]?.trim() || post.service?.name || post.category?.name || "Beauty look";
            return (
              <article key={post.id} className="masonry-item">
                <div className="look-card">
                  {media ? (
                    media.mediaType === "VIDEO" ? (
                      <video src={media.mediaUrl} muted playsInline preload="metadata" />
                    ) : (
                      <img src={media.thumbnailUrl || media.mediaUrl} alt={post.caption || `${post.service?.name ?? post.category?.name ?? "Beauty"} by ${post.vendor?.businessName ?? "Blook professional"}`} loading="lazy" />
                    )
                  ) : (
                    <div style={{ paddingTop: "120%" }} />
                  )}
                  <div className="look-card-actions">
                    <button type="button" className={`look-btn${liked ? " active" : ""}`} aria-label={liked ? "Unlike this look" : "Like this look"} aria-pressed={liked} onClick={() => void toggleLike(post.id)}>
                      <Icon name="heart" size={16} />
                    </button>
                    <button type="button" className={`look-btn${saved ? " active" : ""}`} aria-label={saved ? "Remove from saved" : "Save this look"} aria-pressed={saved} onClick={() => void toggleSave(post.id)}>
                      <Icon name="bookmark" size={16} />
                    </button>
                  </div>
                </div>
                <div className="look-copy">
                  <Link href={profileHref} className="look-vendor-link">
                    <h3>{title}</h3>
                    <p>{post.vendor?.businessName ?? "Blook professional"}{post.category?.name ? ` · ${post.category.name}` : ""}</p>
                  </Link>
                  {post.service ? (
                    <strong>{post.service.price > 0 ? formatMoney(post.service.price, post.service.currency) : "Price on request"}</strong>
                  ) : null}
                  <p style={{ marginTop: 4 }}>{(post._count?.likes ?? 0)} likes · {(post._count?.comments ?? 0)} comments</p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
