"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./Icons";

export type PortfolioCategory = { id: string; name: string; templates: { id: string; name: string }[] };

export type PortfolioDraft = {
  key: string;
  file: File | null;
  previewUrl: string;
  mediaType: "IMAGE" | "VIDEO";
  caption: string;
  categoryId: string;
  templateId: string;
  staffId: string;
};

export function makePortfolioDraft(file: File, categoryId = "", templateId = ""): PortfolioDraft {
  return {
    key: Math.random().toString(36).slice(2, 10),
    file,
    previewUrl: URL.createObjectURL(file),
    mediaType: file.type.startsWith("video/") ? "VIDEO" : "IMAGE",
    caption: "",
    categoryId,
    templateId,
    staffId: "",
  };
}

export function PortfolioEditor({
  categories,
  staff,
  drafts,
  onChange,
}: {
  categories: PortfolioCategory[];
  staff?: { id: string; name: string }[];
  drafts: PortfolioDraft[];
  onChange: (next: PortfolioDraft[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => () => {
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
  }, []);

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const next = [...drafts];
    for (const file of Array.from(files).slice(0, 12 - drafts.length)) {
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) continue;
      const draft = makePortfolioDraft(file);
      urlsRef.current.push(draft.previewUrl);
      next.push(draft);
    }
    onChange(next);
  };

  const update = (key: string, patch: Partial<PortfolioDraft>) => {
    onChange(drafts.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));
  };

  const remove = (key: string) => {
    const target = drafts.find((draft) => draft.key === key);
    if (target) URL.revokeObjectURL(target.previewUrl);
    onChange(drafts.filter((draft) => draft.key !== key));
  };

  return (
    <div>
      <div className="media-picker">
        <div className="media-picker-thumb">
          <Icon name="image" size={24} />
        </div>
        <div className="media-picker-copy">
          <strong>Add photos or videos of your work</strong>
          <span>Images up to 12 MB, videos up to 150 MB. Optional — you can upload later.</span>
          <div className="media-picker-actions">
            <button type="button" className="btn btn-outline btn-sm" disabled={drafts.length >= 12} onClick={() => inputRef.current?.click()}>
              <Icon name="plus" size={15} />
              {drafts.length ? "Add more media" : "Choose photos or videos"}
            </button>
          </div>
        </div>
        <input ref={inputRef} type="file" accept="image/*,video/*" multiple style={{ display: "none" }} aria-label="Add portfolio media" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
      </div>

      {drafts.length > 0 && (
        <div className="portfolio-drafts">
          {drafts.map((draft) => {
            const selectedCategory = categories.find((category) => category.id === draft.categoryId) ?? null;
            return (
              <div key={draft.key} className="portfolio-draft">
                {draft.mediaType === "VIDEO" ? (
                  <video src={draft.previewUrl} className="portfolio-draft-preview" muted playsInline />
                ) : (
                  <img src={draft.previewUrl} alt="Portfolio preview" className="portfolio-draft-preview" />
                )}
                <div className="portfolio-draft-fields">
                  <div className="portfolio-draft-head">
                    <span>{draft.mediaType === "VIDEO" ? "Video" : "Photo"}</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(draft.key)}>Remove</button>
                  </div>
                  <input value={draft.caption} maxLength={2000} placeholder="Caption (optional)" aria-label="Post caption" onChange={(event) => update(draft.key, { caption: event.target.value })} />
                  <select value={draft.categoryId} aria-label="Post category" onChange={(event) => update(draft.key, { categoryId: event.target.value, templateId: "" })}>
                    <option value="">Select category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                  <select value={draft.templateId} aria-label="Post sub-service" disabled={!selectedCategory?.templates.length} onChange={(event) => update(draft.key, { templateId: event.target.value })}>
                    <option value="">{selectedCategory ? "Select sub-service" : "Choose a category first"}</option>
                    {selectedCategory?.templates.map((template) => (
                      <option key={template.id} value={template.id}>{template.name}</option>
                    ))}
                  </select>
                  {staff && staff.length > 0 && (
                    <select value={draft.staffId} aria-label="Staff member" onChange={(event) => update(draft.key, { staffId: event.target.value })}>
                      <option value="">Team member not specified</option>
                      {staff.map((member) => (
                        <option key={member.id} value={member.id}>{member.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
