"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { formatMoney, PRICING_LABELS, type ServiceRecord } from "@/app/lib/onboarding-client";
import { MediaPicker } from "../MediaPicker";
import { Icon } from "../Icons";

type VendorMe = {
  id: string;
  businessName: string;
  profileType: "PROFESSIONAL" | "BUSINESS";
  primaryCategory: { id: string; name: string; slug: string; allowedCategorySlugs?: string[] } | null;
  serviceCategories: { id: string; name: string; slug: string }[];
  services: ServiceRecord[];
};

type CatalogCategory = { id: string; name: string; slug: string; kind?: string; templates?: { id: string; name: string }[] };

type ServiceForm = {
  id?: string;
  name: string;
  categoryId: string;
  pricingType: "FIXED" | "STARTING_FROM" | "CONSULTATION";
  price: string;
  durationMinutes: string;
  description: string;
  image: string | null;
  isActive: boolean;
};

export function ProviderServices() {
  const [vendor, setVendor] = useState<VendorMe | null>(null);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<ServiceForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceRecord | null>(null);

  const load = async () => {
    const [vendorResult, categoryResult] = await Promise.all([
      apiRequest<VendorMe>("/v1/vendors/me"),
      apiRequest<CatalogCategory[]>("/v1/categories"),
    ]);
    setVendor(vendorResult.data);
    setCategories(categoryResult.data);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<VendorMe>("/v1/vendors/me"),
      apiRequest<CatalogCategory[]>("/v1/categories"),
    ])
      .then(([vendorResult, categoryResult]) => {
        if (cancelled) return;
        setVendor(vendorResult.data);
        setCategories(categoryResult.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your services.");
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
    setFormError("");
    setForm({
      name: "",
      categoryId: allowedCategories[0]?.id ?? "",
      pricingType: "FIXED",
      price: "",
      durationMinutes: "60",
      description: "",
      image: null,
      isActive: true,
    });
  };

  const openEdit = (service: ServiceRecord) => {
    setFormError("");
    setForm({
      id: service.id,
      name: service.name,
      categoryId: service.categoryId,
      pricingType: service.pricingType ?? "FIXED",
      price: service.pricingType === "CONSULTATION" ? "" : String(Math.round(service.price / 100)),
      durationMinutes: String(service.durationMinutes),
      description: service.description ?? "",
      image: service.image,
      isActive: service.isActive,
    });
  };

  const saveForm = async () => {
    if (!form) return;
    setFormError("");
    if (form.name.trim().length < 2) { setFormError("Enter a service name of at least 2 characters."); return; }
    if (!form.categoryId) { setFormError("Choose a service category."); return; }
    if (!allowedCategories.some((category) => category.id === form.categoryId)) { setFormError("Your account category does not allow that service category."); return; }
    let priceKobo = 0;
    if (form.pricingType !== "CONSULTATION") {
      const value = Number(form.price);
      if (form.price.trim() === "" || !Number.isFinite(value) || value < 0) { setFormError("Enter a valid price, or choose Price on consultation."); return; }
      priceKobo = Math.round(value * 100);
    }
    const duration = Number.parseInt(form.durationMinutes, 10);
    if (!Number.isFinite(duration) || duration < 5 || duration > 1440) { setFormError("Duration must be between 5 and 1440 minutes."); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        categoryId: form.categoryId,
        description: form.description.trim() || null,
        pricingType: form.pricingType,
        price: priceKobo,
        durationMinutes: duration,
        image: form.image,
        isActive: form.isActive,
      };
      if (form.id) {
        await apiRequest(`/v1/vendors/me/services/${encodeURIComponent(form.id)}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Service updated.");
      } else {
        await apiRequest("/v1/vendors/me/services", { method: "POST", body: JSON.stringify(payload) });
        setNotice("Service added.");
      }
      setForm(null);
      await load();
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Could not save this service.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (service: ServiceRecord) => {
    setBusyId(service.id);
    setError("");
    try {
      await apiRequest(`/v1/vendors/me/services/${encodeURIComponent(service.id)}`, { method: "PATCH", body: JSON.stringify({ isActive: !service.isActive }) });
      setVendor((current) => current ? { ...current, services: current.services.map((item) => (item.id === service.id ? { ...item, isActive: !item.isActive } : item)) } : current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this service.");
    } finally {
      setBusyId(null);
    }
  };

  const removeService = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError("");
    try {
      await apiRequest(`/v1/vendors/me/services/${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" });
      setVendor((current) => current ? { ...current, services: current.services.map((item) => (item.id === deleteTarget.id ? { ...item, isActive: false } : item)) } : current);
      setNotice("Service removed from your listings.");
      setDeleteTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove this service.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }

  const services = vendor?.services ?? [];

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
          <h1 className="dash-title">Services</h1>
          <p className="dash-sub">
            {vendor?.profileType === "PROFESSIONAL"
              ? `You can only add services in categories allowed for ${vendor?.primaryCategory?.name ?? "your professional category"}.`
              : "Add and manage the services customers can book across your selected categories."}
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate} disabled={allowedCategories.length === 0}><Icon name="plus" size={15} /> Add service</button>
        </div>
      </div>

      {allowedCategories.length === 0 ? (
        <div className="panel"><div className="empty-box"><span className="empty-box-icon"><Icon name="scissors" size={22} /></span><h3>No permitted categories yet</h3><p>{vendor?.profileType === "PROFESSIONAL" ? "Choose your primary professional category in onboarding or settings." : "Select your business service categories in settings before adding services."}</p></div></div>
      ) : services.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="scissors" size={22} /></span>
            <h3>You haven&apos;t added any services yet</h3>
            <p>Customers can only book you after you add at least one service with a price and duration.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>Add your first service</button>
          </div>
        </div>
      ) : (
        <div className="dash-stack">
          {services.map((service) => (
            <article key={service.id} className="panel" style={{ padding: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }}>
                {service.image ? <img src={service.image} alt="" style={{ width: 58, height: 58, borderRadius: 12, objectFit: "cover" }} /> : <span className="empty-box-icon" style={{ width: 58, height: 58, borderRadius: 14 }}><Icon name="scissors" size={20} /></span>}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 650 }}>{service.name}</h3>
                    <span className="badge badge-brand">{service.category?.name ?? "Service"}</span>
                    {!service.isActive && <span className="badge badge-danger">Inactive</span>}
                  </div>
                  <p className="row-meta" style={{ marginTop: 4 }}>
                    {service.pricingType === "CONSULTATION" ? "Price on consultation" : `${PRICING_LABELS[service.pricingType] ?? "Price"}: ${formatMoney(service.price, service.currency)}`} · {service.durationMinutes} min
                  </p>
                  {service.description && <p className="row-meta" style={{ marginTop: 4 }}>{service.description}</p>}
                </div>
                <div className="dash-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(service)}>Edit</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === service.id} onClick={() => void toggleActive(service)}>{service.isActive ? "Deactivate" : "Reactivate"}</button>
                  {service.isActive && <button type="button" className="btn btn-danger btn-sm" disabled={busyId === service.id} onClick={() => setDeleteTarget(service)}>Delete</button>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {form && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="service-form-heading">
          <div className="modal wide">
            <div className="modal-head">
              <div>
                <h2 id="service-form-heading">{form.id ? "Edit service" : "Add a service"}</h2>
                <p>Only categories allowed for your account are listed.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setForm(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="form-grid">
              <label className="field">
                Service name *
                <input value={form.name} maxLength={120} placeholder="e.g. Knotless braids" onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </label>
              <div className="field-row">
                <label className="field">
                  Category *
                  <select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>
                    {allowedCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  Duration (minutes) *
                  <input type="number" min={5} max={1440} value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })} />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  Pricing *
                  <select value={form.pricingType} onChange={(event) => setForm({ ...form, pricingType: event.target.value as ServiceForm["pricingType"] })}>
                    <option value="FIXED">Fixed price</option>
                    <option value="STARTING_FROM">Starting from</option>
                    <option value="CONSULTATION">Price on consultation</option>
                  </select>
                </label>
                {form.pricingType !== "CONSULTATION" && (
                  <label className="field">
                    Price (₦) *
                    <input type="number" min={0} step="500" value={form.price} placeholder="0" onChange={(event) => setForm({ ...form, price: event.target.value })} />
                  </label>
                )}
              </div>
              <label className="field">
                Description <span className="field-hint">(optional)</span>
                <textarea maxLength={3000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What's included, prep notes, add-ons…" />
              </label>
              <MediaPicker value={form.image} onChange={(url) => setForm({ ...form, image: url })} purpose="post" label="Service image (optional)" hint="Shown on your profile and booking details." />
              <label className="field-inline">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
                Service is available for booking
              </label>
              {formError && <p className="alert alert-error" role="alert">{formError}</p>}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setForm(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveForm()}>{saving ? "Saving…" : form.id ? "Save changes" : "Add service"}</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-scrim" role="dialog" aria-modal="true" aria-labelledby="delete-service-heading">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="delete-service-heading">Delete {deleteTarget.name}?</h2>
                <p>It will be removed from your public profile and customers won&apos;t be able to book it.</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setDeleteTarget(null)}><Icon name="close" size={16} /></button>
            </div>
            <p className="confirm-copy">Existing appointments for this service are not affected.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)}>Keep service</button>
              <button type="button" className="btn btn-danger" disabled={busyId === deleteTarget.id} onClick={() => void removeService()}>{busyId === deleteTarget.id ? "Deleting…" : "Delete service"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
