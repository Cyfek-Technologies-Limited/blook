"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { uploadMedia } from "@/app/lib/media";
import { formatDate, type PostRecord } from "@/app/lib/onboarding-client";
import { Icon } from "../Icons";

type VendorMe = {
  id: string;
  businessName: string;
  profileType: "PROFESSIONAL" | "BUSINESS";
  primaryCategory: { id: string; name: string; slug: string; allowedCategorySlugs?: string[] } | null;
  serviceCategories: { id: string; name: string; slug: string }[];
  services: { id: string; name: string; isActive: boolean }[];
  staff: { id: string; name: string; isActive?: boolean }[];
};

type CatalogCategory = { id: string; name: string; slug: string; kind?: string };

type PostRow = PostRecord & { createdAt?: string; status?: string; categoryId?: string };

export function ProviderPortfolio() {
  const [vendor, setVendor] = useState<VendorMe | null>(null);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<"IMAGE" | "VIDEO">("IMAGE");
  const [uploading, setUploading] = useState(false);
  const [caption, setCaption] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [editTarget, setEditTarget] = useState<PostRow | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editStatus, setEditStatus] = useState("PUBLISHED");
  const [deleteTarget, setDeleteTarget] = useState<PostRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<VendorMe>("/v1/vendors/me"),
      apiRequest<CatalogCategory[]>("/v1/categories"),
      apiRequest<PostRow[]>("/v1/vendors/me/posts?limit=50"),
    ])
      .then(([vendorResult, categoryResult, postsResult]) => {
        if (cancelled) return;
        setVendor(vendorResult.data);
        setCategories(categoryResult.data);
        setPosts(postsResult.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your portfolio.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allowedCategories = useMemo(() => {
    if (!vendor) return [];
    const serviceCategories = categories.filter((category) => (!category.kind || category.kind === "SERVICE"));
    if (vendor.profileType === "PROFESSIONAL") {
      const slugs = vendor.primaryCategory?.allowedCategorySlugs ?? [];
      if (!slugs.length || vendor.primaryCategory?.slug === "other-professional") return serviceCategories;
      return serviceCategories.filter((category) => slugs.includes(category.slug));
    }
    const allowed = new Set(vendor.serviceCategories.map((category) => category.slug));
    return serviceCategories.filter((category) => allowed.has(category.slug));
  }, [vendor, categories]);

  const openCreate = () => {
    setMediaUrl(null);
    setMediaType("IMAGE");
    setCaption("");
    setCategoryId(allowedCategories[0]?.id ?? "");
    setServiceId("");
    setStaffId("");
    setSubmitError("");
    setShowCreate(true);
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setSubmitError("");
    try {
      const url = await uploadMedia(file, "post");
      setMediaUrl(url);
      setMediaType(file.type.startsWith("video/") ? "VIDEO" : "IMAGE");
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : "The upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submitPost = async () => {
    setSubmitError("");
    if (!mediaUrl) { setSubmitError("Upload a photo or video of your work first."); return; }
    if (!categoryId || !allowedCategories.some((category) => category.id === categoryId)) { setSubmitError("Choose a category for this post."); return; }
    setSaving(true);
    try {
      await apiRequest("/v1/posts", {
        method: "POST",
        body: JSON.stringify({
          categoryId,
          ...(serviceId ? { serviceId } : {}),
          ...(staffId ? { staffId } : {}),
          caption: caption.trim() || undefined,
          media: [{ mediaUrl, mediaType }],
        }),
      });
      const refreshed = await apiRequest<PostRow[]>("/v1/vendors/me/posts?limit=50");
      setPosts(refreshed.data);
      setShowCreate(false);
      setNotice("Portfolio post published.");
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : "Could not publish this post.");
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    if (!editTarget) return;
    setBusyId(editTarget.id);
    setError("");
    try {
      await apiRequest(`/v1/vendors/me/posts/${encodeURIComponent(editTarget.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ caption: editCaption.trim() || null, status: editStatus }),
      });
      setPosts((current) => current.map((post) => (post.id === editTarget.id ? { ...post, caption: editCaption.trim() || null, status: editStatus } : post)));
      setNotice("Post updated.");
      setEditTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this post.");
    } finally {
      setBusyId(null);
    }
  };

  const deletePost = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError("");
    try {
      await apiRequest(`/v1/vendors/me/posts/${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" });
      setPosts((current) => current.filter((post) => post.id !== deleteTarget.id));
      setNotice("Post removed from your portfolio.");
      setDeleteTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this post.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }

  return (
    <>
      {notice && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span>{notice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setNotice("")}><Icon name="close" size={15} /></button>
        </div>
      )}
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}

      <div className="dash-head">
        <div>
          <h1 className="dash-title">Portfolio</h1>
          <p className="dash-sub">
            {vendor?.profileType === "PROFESSIONAL"
              ? "Show work that matches your professional category. Posts in other categories are blocked by Blook."
              : "Share your business's work across your service categories and tag the team member who did it."}
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate} disabled={allowedCategories.length === 0}><Icon name="plus" size={15} /> Upload work</button>
        </div>
      </div>

      {posts.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="image" size={22} /></span>
            <h3>Your portfolio is empty</h3>
            <p>Upload your first piece of work so customers can see what you do.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate} disabled={allowedCategories.length === 0}>Upload your first work</button>
          </div>
        </div>
      ) : (
        <div className="masonry">
          {posts.map((post) => {
            const media = post.media?.[0];
            return (
              <article key={post.id} className="masonry-item">
                <div className="look-card">
                  {media ? (
                    media.mediaType === "VIDEO" ? <video src={media.mediaUrl} muted playsInline preload="metadata" /> : <img src={media.thumbnailUrl || media.mediaUrl} alt={post.caption || "Portfolio post"} loading="lazy" />
                  ) : <div style={{ paddingTop: "110%" }} />}
                  {post.status && post.status !== "PUBLISHED" && <span className="badge badge-warn" style={{ position: "absolute", top: 8, left: 8 }}>{post.status}</span>}
                </div>
                <div className="look-copy">
                  <h3>{post.caption || "Untitled post"}</h3>
                  <p>{post.category?.name ?? "Uncategorised"}{post.staff?.name ? ` · ${post.staff.name}` : ""}{post.createdAt ? ` · ${formatDate(post.createdAt)}` : ""}</p>
                  <p>{post._count?.likes ?? 0} likes · {post._count?.comments ?? 0} comments</p>
                  <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => { setEditTarget(post); setEditCaption(post.caption ?? ""); setEditStatus(post.status === "DRAFT" ? "DRAFT" : "PUBLISHED"); }}>Edit</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleteTarget(post)}>Delete</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="post-create-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="post-create-heading">Upload portfolio work</h2>
                <p>One photo or video per post. You can upload more afterwards.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setShowCreate(false)}><Icon name="close" size={16} /></button>
            </div>
            <div className="form-grid">
              <div className="media-picker" style={{ display: "block" }}>
                {mediaUrl ? (
                  mediaType === "VIDEO" ? <video src={mediaUrl} controls playsInline style={{ width: "100%", borderRadius: 12, maxHeight: 260 }} /> : <img src={mediaUrl} alt="Selected work" style={{ width: "100%", borderRadius: 12, maxHeight: 260, objectFit: "cover" }} />
                ) : (
                  <div className="media-picker-thumb" style={{ width: "100%", height: 140 }}><Icon name="image" size={24} /></div>
                )}
                <div className="media-picker-actions">
                  <button type="button" className="btn btn-outline btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? "Uploading…" : mediaUrl ? "Replace media" : "Choose photo or video"}</button>
                </div>
                <input ref={fileRef} type="file" accept="image/*,video/*" style={{ display: "none" }} aria-label="Choose portfolio media" onChange={(event) => void onFile(event.target.files?.[0])} />
              </div>
              <label className="field">
                Caption <span className="field-hint">(optional)</span>
                <textarea maxLength={2000} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Describe the look, service or transformation." />
              </label>
              <div className="field-row">
                <label className="field">
                  Category *
                  <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                    {allowedCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  Linked service <span className="field-hint">(optional)</span>
                  <select value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
                    <option value="">None</option>
                    {vendor?.services.filter((service) => service.isActive).map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                  </select>
                </label>
              </div>
              {vendor?.profileType === "BUSINESS" && vendor.staff.filter((member) => member.isActive !== false).length > 0 && (
                <label className="field">
                  Team member who did the work <span className="field-hint">(optional)</span>
                  <select value={staffId} onChange={(event) => setStaffId(event.target.value)}>
                    <option value="">Not specified</option>
                    {vendor.staff.filter((member) => member.isActive !== false).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                  </select>
                </label>
              )}
              {submitError && <p className="alert alert-error" role="alert">{submitError}</p>}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={saving || uploading || !mediaUrl} onClick={() => void submitPost()}>{saving ? "Publishing…" : "Publish post"}</button>
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="post-edit-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="post-edit-heading">Edit post</h2>
                <p>Update the caption or visibility of this portfolio post.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setEditTarget(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="form-grid">
              <label className="field">
                Caption
                <textarea maxLength={2000} value={editCaption} onChange={(event) => setEditCaption(event.target.value)} />
              </label>
              <label className="field">
                Visibility
                <select value={editStatus} onChange={(event) => setEditStatus(event.target.value)}>
                  <option value="PUBLISHED">Published on my profile</option>
                  <option value="DRAFT">Draft — hidden from customers</option>
                  <option value="ARCHIVED">Archived — hidden from customers</option>
                </select>
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setEditTarget(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={busyId === editTarget.id} onClick={() => void saveEdit()}>{busyId === editTarget.id ? "Saving…" : "Save changes"}</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="post-delete-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="post-delete-heading">Delete this post?</h2>
                <p>It will be removed from your public portfolio and the Blook feed.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setDeleteTarget(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)}>Keep post</button>
              <button type="button" className="btn btn-danger" disabled={busyId === deleteTarget.id} onClick={() => void deletePost()}>{busyId === deleteTarget.id ? "Deleting…" : "Delete post"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
