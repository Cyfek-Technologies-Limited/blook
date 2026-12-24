"use client";

import { useRef, useState } from "react";
import { uploadMedia, type UploadPurpose } from "@/app/lib/media";

export function MediaPicker({
  value,
  onChange,
  purpose,
  label,
  hint,
  accept = "image/*",
  circular,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  purpose: UploadPurpose;
  label: string;
  hint?: string;
  accept?: string;
  circular?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const url = await uploadMedia(file, purpose);
      onChange(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The upload failed. Please try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={`media-picker${value ? " has-image" : ""}`}>
      <div className="media-picker-thumb" style={circular ? { borderRadius: "50%" } : undefined}>
        {value ? <img src={value} alt="Uploaded preview" /> : busy ? "…" : "None"}
      </div>
      <div className="media-picker-copy">
        <strong>{label}</strong>
        <span>{hint ?? "JPG, PNG, WEBP or AVIF up to 12 MB"}</span>
        {error && <span className="field-error" role="alert">{error}</span>}
        <div className="media-picker-actions">
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? "Uploading…" : value ? "Replace image" : "Choose image"}
          </button>
          {value && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </div>
      </div>
      <input ref={inputRef} type="file" accept={accept} aria-label={label} style={{ display: "none" }} disabled={busy} onChange={(event) => void onFile(event.target.files?.[0])} />
    </div>
  );
}
