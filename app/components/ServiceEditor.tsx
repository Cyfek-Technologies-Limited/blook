"use client";

import { useMemo, useState } from "react";
import type { ServiceRecord } from "@/app/lib/onboarding-client";
import { Icon } from "./Icons";

export type PricingType = "FIXED" | "STARTING_FROM" | "CONSULTATION";

export type ServiceDraft = {
  key: string;
  id?: string;
  name: string;
  categoryId: string;
  description: string;
  pricingType: PricingType;
  price: string;
  durationMinutes: string;
  image: string | null;
  isActive: boolean;
};

export type TemplateCategory = { id: string; name: string; templates: { id: string; name: string }[] };

export function makeServiceDraft(partial: Partial<ServiceDraft> & { categoryId: string }): ServiceDraft {
  return {
    key: Math.random().toString(36).slice(2, 10),
    name: "",
    description: "",
    pricingType: "FIXED",
    price: "",
    durationMinutes: "60",
    image: null,
    isActive: true,
    ...partial,
  };
}

export function serviceRecordToDraft(service: ServiceRecord): ServiceDraft {
  return {
    key: service.id,
    id: service.id,
    name: service.name,
    categoryId: service.categoryId,
    description: service.description ?? "",
    pricingType: service.pricingType ?? "FIXED",
    price: service.pricingType === "CONSULTATION" ? "" : String(Math.round(service.price / 100)),
    durationMinutes: String(service.durationMinutes),
    image: service.image,
    isActive: service.isActive,
  };
}

export function serviceDraftToPayload(draft: ServiceDraft) {
  const priced = Number(draft.price);
  const priceKobo = draft.pricingType === "CONSULTATION" ? 0 : Number.isFinite(priced) ? Math.round(priced * 100) : 0;
  const duration = Number.parseInt(draft.durationMinutes, 10);
  return {
    ...(draft.id ? { id: draft.id } : {}),
    name: draft.name.trim(),
    categoryId: draft.categoryId,
    description: draft.description.trim() || null,
    pricingType: draft.pricingType,
    price: priceKobo,
    durationMinutes: Number.isFinite(duration) && duration >= 5 ? duration : 60,
    ...(draft.image ? { image: draft.image } : {}),
    isActive: draft.isActive,
  };
}

export function ServiceEditor({
  categories,
  services,
  onChange,
  emptyNote,
}: {
  categories: TemplateCategory[];
  services: ServiceDraft[];
  onChange: (next: ServiceDraft[]) => void;
  emptyNote?: string;
}) {
  const [activeCategoryId, setActiveCategoryId] = useState(categories[0]?.id ?? "");
  const [customName, setCustomName] = useState("");
  const [customCategoryId, setCustomCategoryId] = useState(categories[0]?.id ?? "");

  const activeCategory = useMemo(() => categories.find((category) => category.id === activeCategoryId) ?? categories[0], [categories, activeCategoryId]);

  const update = (key: string, patch: Partial<ServiceDraft>) => {
    onChange(services.map((service) => (service.key === key ? { ...service, ...patch } : service)));
  };

  const addDraft = (categoryId: string, name: string) => {
    onChange([...services, makeServiceDraft({ categoryId, name })]);
  };

  const toggleTemplate = (categoryId: string, name: string) => {
    const existing = services.find((service) => service.categoryId === categoryId && service.name.toLowerCase() === name.toLowerCase());
    if (existing) onChange(services.filter((service) => service.key !== existing.key));
    else addDraft(categoryId, name);
  };

  const addCustom = () => {
    const name = customName.trim();
    if (name.length < 2) return;
    addDraft(customCategoryId || categories[0]?.id || "", name);
    setCustomName("");
    setActiveCategoryId(customCategoryId || categories[0]?.id || "");
  };

  return (
    <div>
      {categories.length > 1 && (
        <div className="chip-row" role="tablist" aria-label="Service categories">
          {categories.map((category) => (
            <button key={category.id} type="button" role="tab" aria-selected={category.id === activeCategory?.id} className={`chip${category.id === activeCategory?.id ? " brand selected" : ""}`} onClick={() => setActiveCategoryId(category.id)}>
              {category.name}
            </button>
          ))}
        </div>
      )}

      {activeCategory && (
        <div className="template-panel">
          <h4>{activeCategory.name} services</h4>
          <div className="chip-row">
            {activeCategory.templates.filter((template) => template.name.toLowerCase() !== "other").map((template) => {
              const selected = services.some((service) => service.categoryId === activeCategory.id && service.name.toLowerCase() === template.name.toLowerCase());
              return (
                <button key={template.id} type="button" className={`chip template-chip${selected ? " selected" : ""}`} aria-pressed={selected} onClick={() => toggleTemplate(activeCategory.id, template.name)}>
                  <span className="plus">{selected ? <Icon name="check" size={13} /> : "+"}</span>
                  {template.name}
                </button>
              );
            })}
          </div>
          {activeCategory.templates.length <= 1 && <p className="field-hint">No preset services in this category yet. Add your own below.</p>}
        </div>
      )}

      <div className="editor-add-row">
        <div className="field-row" style={{ alignItems: "end" }}>
          <label className="field">
            Custom service name
            <input value={customName} maxLength={120} placeholder="e.g. Bridal nail set" onChange={(event) => setCustomName(event.target.value)} />
          </label>
          <label className="field">
            Category
            <select value={customCategoryId} onChange={(event) => setCustomCategoryId(event.target.value)}>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <button type="button" className="btn btn-outline btn-sm" disabled={customName.trim().length < 2} onClick={addCustom}>
            <Icon name="plus" size={15} />
            Add custom service
          </button>
        </div>
      </div>

      {services.length === 0 ? (
        <p className="field-hint" style={{ marginTop: 14 }}>{emptyNote ?? "Select the services you offer above, or add your own. You can add prices and details later."}</p>
      ) : (
        <div className="service-list">
          {services.map((service) => (
            <div key={service.key} className="service-item">
              <div className="service-item-head">
                <strong>{service.name || "Untitled service"}</strong>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(services.filter((item) => item.key !== service.key))}>
                  Remove
                </button>
              </div>
              <div className="service-item-grid">
                <label className="field">
                  Service name
                  <input value={service.name} maxLength={120} placeholder="Service name" onChange={(event) => update(service.key, { name: event.target.value })} />
                </label>
                <label className="field">
                  Category
                  <select value={service.categoryId} onChange={(event) => update(service.key, { categoryId: event.target.value })}>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Pricing
                  <select value={service.pricingType} onChange={(event) => update(service.key, { pricingType: event.target.value as PricingType })}>
                    <option value="FIXED">Fixed price</option>
                    <option value="STARTING_FROM">Starting from</option>
                    <option value="CONSULTATION">Price on consultation</option>
                  </select>
                </label>
                {service.pricingType !== "CONSULTATION" && (
                  <label className="field">
                    Price (₦)
                    <input type="number" inputMode="decimal" min={0} step="500" value={service.price} placeholder="0" onChange={(event) => update(service.key, { price: event.target.value })} />
                  </label>
                )}
                <label className="field">
                  Duration (minutes)
                  <input type="number" inputMode="numeric" min={5} max={1440} value={service.durationMinutes} onChange={(event) => update(service.key, { durationMinutes: event.target.value })} />
                </label>
                <label className="field">
                  Short description <span className="field-hint">(optional)</span>
                  <input value={service.description} maxLength={3000} placeholder="What's included?" onChange={(event) => update(service.key, { description: event.target.value })} />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
