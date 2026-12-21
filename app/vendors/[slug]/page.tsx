'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiRequest } from '../../lib/api';

type Vendor = {
  id: string;
  slug: string;
  businessName: string;
  businessType: string;
  description?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  profileImage?: string | null;
  coverImage?: string | null;
  averageRating?: number;
  totalReviews?: number;
  locations: { id: string; name: string; address: string; city: string; state: string; country: string; latitude?: number | null; longitude?: number | null }[];
  services: { id: string; name: string; description?: string | null; price: number; currency: string; durationMinutes: number; image?: string | null; category: { name: string } }[];
  posts: { id: string; caption?: string | null; media: { mediaUrl: string; thumbnailUrl?: string | null }[]; _count: { likes: number; comments: number } }[];
  _count: { follows: number };
};

function money(amount: number, currency: string) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount / 100);
}

export default function VendorPage() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug);
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiRequest<Vendor>(`/v1/vendors/${encodeURIComponent(slug)}`)
      .then(result => { if (!cancelled) setVendor(result.data); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load this business profile.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug]);

  return <main className="business-page">
    <header className="business-header"><a href="/" aria-label="Back to Blook"><img src="/blook.png" alt="Blook"/></a><a className="business-back" href="/">Explore beauty</a></header>
    {loading && <p className="business-state">Loading business profile…</p>}
    {!loading && error && <section className="business-state business-error"><h1>Business profile unavailable</h1><p>{error}</p><a href="/">Back to discovery</a></section>}
    {!loading && vendor && <>
      <div className="business-cover" style={vendor.coverImage ? { backgroundImage: `url("${vendor.coverImage}")` } : undefined}/>
      <section className="business-main">
        <div className="business-identity">
          {vendor.profileImage ? <img className="business-avatar" src={vendor.profileImage} alt=""/> : <div className="business-avatar business-avatar-fallback">{vendor.businessName.slice(0, 1)}</div>}
          <div className="business-heading"><p className="eyebrow">Beauty professional</p><h1>{vendor.businessName}</h1><p className="business-meta">{vendor.businessType.replaceAll('_', ' ').toLowerCase()} · {vendor._count.follows} followers{vendor.totalReviews ? ` · ${vendor.averageRating?.toFixed(1)}★ (${vendor.totalReviews} reviews)` : ''}</p></div>
          <div className="business-contact">{vendor.businessPhone && <a href={`tel:${vendor.businessPhone}`}>Call</a>}{vendor.businessEmail && <a href={`mailto:${vendor.businessEmail}`}>Email</a>}</div>
        </div>
        {vendor.description && <p className="business-description">{vendor.description}</p>}

        <section className="business-section"><div className="business-section-title"><div><p className="eyebrow">What they do</p><h2>Services</h2></div><span>{vendor.services.length} services</span></div>
          {vendor.services.length ? <div className="business-services">{vendor.services.map(service => <article className="business-service" key={service.id}>{service.image && <img src={service.image} alt=""/>}<div className="business-service-copy"><span className="business-service-category">{service.category.name}</span><h3>{service.name}</h3>{service.description && <p>{service.description}</p>}<span>{service.durationMinutes} min</span></div><strong>{money(service.price, service.currency)}</strong></article>)}</div> : <p className="business-empty">This business has not listed services yet.</p>}
        </section>

        <section className="business-section"><div className="business-section-title"><div><p className="eyebrow">Visit the business</p><h2>Locations</h2></div><span>{vendor.locations.length} locations</span></div>
          {vendor.locations.length ? <div className="business-locations">{vendor.locations.map(location => <article className="business-location" key={location.id}><span className="business-location-pin">⌖</span><div><h3>{location.name}</h3><p>{location.address}</p><p>{[location.city, location.state, location.country].filter(Boolean).join(', ')}</p></div>{typeof location.latitude === 'number' && typeof location.longitude === 'number' && <a target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${location.latitude},${location.longitude}`}>Directions ↗</a>}</article>)}</div> : <p className="business-empty">Location details have not been added yet.</p>}
        </section>

        <section className="business-section"><div className="business-section-title"><div><p className="eyebrow">A look at their work</p><h2>Portfolio</h2></div><span>{vendor.posts.length} posts</span></div>
          {vendor.posts.length ? <div className="business-portfolio">{vendor.posts.map(post => { const media = post.media[0]; return media ? <article className="business-work" key={post.id}><img src={media.thumbnailUrl || media.mediaUrl} alt={post.caption || 'Work by ' + vendor.businessName}/>{post.caption && <p>{post.caption}</p>}</article> : null; })}</div> : <p className="business-empty">This business has not shared portfolio posts yet.</p>}
        </section>
      </section>
    </>}
  </main>;
}
