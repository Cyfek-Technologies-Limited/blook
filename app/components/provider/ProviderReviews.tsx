"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { formatDate } from "@/app/lib/onboarding-client";
import { Icon } from "../Icons";

type ReviewRow = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  customer: { username: string; name: string; image: string | null };
  booking: { service: { name: string } | null } | null;
};

export function ProviderReviews() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest<ReviewRow[]>("/v1/vendors/me/reviews?limit=50")
      .then((result) => {
        if (!cancelled) setReviews(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load reviews.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }

  const average = reviews.length ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length : 0;

  return (
    <>
      <div className="dash-head">
        <div>
          <h1 className="dash-title">Reviews</h1>
          <p className="dash-sub">What customers say after completed appointments.</p>
        </div>
        {reviews.length > 0 && (
          <div className="metric-card" style={{ minWidth: 150 }}>
            <p className="metric-label">Average rating</p>
            <p className="metric-value">{average.toFixed(1)} <span style={{ fontSize: 13, color: "var(--brand)" }}>★</span></p>
            <p className="metric-note">{reviews.length} review{reviews.length === 1 ? "" : "s"}</p>
          </div>
        )}
      </div>

      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      {reviews.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="star" size={22} /></span>
            <h3>No reviews yet</h3>
            <p>Complete appointments with customers to start collecting reviews.</p>
          </div>
        </div>
      ) : (
        <div className="dash-grid even">
          {reviews.map((review) => (
            <article key={review.id} className="review-card">
              <div className="review-head">
                <div className="avatar avatar-sm">{review.customer.image ? <img src={review.customer.image} alt="" /> : review.customer.name.slice(0, 1).toUpperCase()}</div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p className="row-title">{review.customer.name}</p>
                  <p className="row-meta">{review.booking?.service?.name ?? "Appointment"} · {formatDate(review.createdAt)}</p>
                </div>
                <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
              </div>
              {review.comment && <p>{review.comment}</p>}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
