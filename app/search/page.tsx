"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { formatMoney, providerProfilePath } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { Icon } from "@/app/components/Icons";

type CategoryItem = { id: string; name: string; slug: string; kind?: string };
type VendorItem = {
  id: string;
  slug: string;
  businessName: string;
  description: string | null;
  profileType?: "PROFESSIONAL" | "BUSINESS";
  profileImage: string | null;
  averageRating: number;
  totalReviews: number;
  primaryCategory?: { name: string } | null;
  serviceCategories?: { id: string; name: string; slug: string }[];
  locations?: { city: string; state: string }[];
  services?: { name: string; price: number; currency: string }[];
  _count?: { follows: number };
};

export default function SearchPage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <SearchContent />
      </CustomerShell>
    </AccountGate>
  );
}

function SearchContent() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [providerType, setProviderType] = useState("ALL");
  const [sort, setSort] = useState("newest");
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [items, setItems] = useState<VendorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<CategoryItem[]>("/v1/categories")
      .then((result) => setCategories(result.data.filter((item) => !item.kind || item.kind === "SERVICE")))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      if (city.trim()) params.set("city", city.trim());
      if (providerType !== "ALL") params.set("providerType", providerType);
      if (sort) params.set("sort", sort);
      apiRequest<VendorItem[]>(`/v1/vendors?${params.toString()}`)
        .then((result) => {
          if (!cancelled) setItems(result.data);
        })
        .catch((reason) => {
          if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not search Blook right now.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, category, city, providerType, sort]);

  return (
    <>
      <div className="search-bar">
        <Icon name="search" size={19} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search professionals, salons or services" aria-label="Search Blook" />
        {query && (
          <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => setQuery("")}><Icon name="close" size={15} /></button>
        )}
      </div>

      <div className="form-grid" style={{ marginTop: 12 }}>
        <div className="field-row">
          <label className="field">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((item) => (
                <option key={item.id} value={item.slug}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            City or area
            <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="e.g. Lagos" />
          </label>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
          <div className="segmented" role="tablist" aria-label="Provider type">
            {[["ALL", "Everyone"], ["PROFESSIONAL", "Professionals"], ["BUSINESS", "Salons"]].map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={providerType === value} className={providerType === value ? "active" : undefined} onClick={() => setProviderType(value!)}>
                {label}
              </button>
            ))}
          </div>
          <label className="field-inline">
            Sort by
            <select value={sort} onChange={(event) => setSort(event.target.value)} style={{ minHeight: 38, border: "1px solid var(--line)", borderRadius: 10, padding: "0 10px", background: "#fff", fontSize: 12.5 }}>
              <option value="newest">Newest</option>
              <option value="rating">Top rated</option>
              <option value="popular">Most booked</option>
            </select>
          </label>
        </div>
      </div>

      {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}

      <div className="section-title-row">
        <h2 className="section-title">Professionals &amp; salons</h2>
        <span className="row-meta" style={{ margin: 0 }}>{loading ? "Searching…" : `${items.length} result${items.length === 1 ? "" : "s"}`}</span>
      </div>

      {loading ? (
        <div className="provider-grid">
          {[0, 1, 2, 3].map((index) => <div key={index} className="skeleton skeleton-block" style={{ height: 112 }} />)}
        </div>
      ) : items.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="search" size={22} /></span>
            <h3>No matches yet</h3>
            <p>No professionals or salons match these filters. Try a different category, city or search word.</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { setQuery(""); setCategory(""); setCity(""); setProviderType("ALL"); }}>Clear filters</button>
          </div>
        </div>
      ) : (
        <div className="provider-grid">
          {items.map((vendor) => {
            const href = providerProfilePath({ profileType: vendor.profileType, slug: vendor.slug });
            const catNames = vendor.profileType === "PROFESSIONAL"
              ? [vendor.primaryCategory?.name].filter(Boolean)
              : (vendor.serviceCategories ?? []).slice(0, 3).map((item) => item.name);
            const location = vendor.locations?.[0] ? [vendor.locations[0].city, vendor.locations[0].state].filter(Boolean).join(", ") : "";
            const cheapest = vendor.services?.[0];
            return (
              <Link key={vendor.id} href={href} className="provider-card">
                <div className="avatar avatar-lg" style={{ width: 60, height: 60, border: 0, fontSize: 20 }}>
                  {vendor.profileImage ? <img src={vendor.profileImage} alt={vendor.businessName} /> : vendor.businessName.slice(0, 1).toUpperCase()}
                </div>
                <div className="provider-card-main">
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    <h3>{vendor.businessName}</h3>
                    <span className="badge badge-brand">{vendor.profileType === "PROFESSIONAL" ? "Professional" : "Salon"}</span>
                  </div>
                  <p className="meta">{(catNames as string[]).join(" · ") || "Beauty services"}{location ? ` · ${location}` : ""}</p>
                  <div className="cats">
                    {vendor.totalReviews > 0 ? <span className="badge"><span aria-hidden="true">★</span> {vendor.averageRating.toFixed(1)} ({vendor.totalReviews})</span> : <span className="badge">New on Blook</span>}
                    {cheapest && <span className="badge">{cheapest.price > 0 ? `From ${formatMoney(cheapest.price, cheapest.currency)}` : "Price on request"}</span>}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
