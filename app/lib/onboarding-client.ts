"use client";

import { apiRequest } from "./api";

export type Purpose = "CUSTOMER" | "PROFESSIONAL" | "BUSINESS";

export type OnboardingState = {
  purpose: Purpose | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  step: number;
  destination: string;
  ownedProvider: { id: string; slug: string; businessName: string; profileType: "PROFESSIONAL" | "BUSINESS"; onboardingCompleted: boolean; onboardingStep: number } | null;
  staffAt: { id: string; role: string; vendorId: string; businessName: string; slug: string } | null;
};

export type StatusResponse = {
  user: { id: string; name: string; username: string; email: string; image: string | null };
  onboarding: OnboardingState;
};

export type CategoryRecord = {
  id: string;
  name: string;
  slug: string;
  kind?: "SERVICE" | "PROFESSIONAL";
  allowedCategorySlugs?: string[];
  templates?: { id: string; name: string }[];
};

export type Catalog = {
  professionalCategories: CategoryRecord[];
  serviceCategories: (CategoryRecord & { templates: { id: string; name: string }[] })[];
  businessTypes: string[];
  workArrangements: string[];
  interests: string[];
  staffRoles: string[];
};

export type HourRecord = {
  dayOfWeek: number;
  isClosed: boolean;
  openTime: string;
  closeTime: string;
  breakStart?: string | null;
  breakEnd?: string | null;
};

export type LocationRecord = {
  id?: string;
  name: string;
  address: string;
  area?: string | null;
  city: string;
  state: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  isPrimary?: boolean;
};

export type ServiceRecord = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  pricingType: "FIXED" | "STARTING_FROM" | "CONSULTATION";
  currency: string;
  durationMinutes: number;
  image: string | null;
  isActive: boolean;
  categoryId: string;
  category?: { id: string; name: string; slug: string } | null;
  staff?: { id: string; name: string }[];
};

export type PostRecord = {
  id: string;
  caption: string | null;
  status?: string;
  categoryId?: string;
  category?: { id: string; name: string; slug: string } | null;
  templateId?: string | null;
  template?: { id: string; name: string } | null;
  service?: { id: string; name: string } | null;
  staff?: { id: string; name: string } | null;
  media: { mediaUrl: string; thumbnailUrl?: string | null; mediaType: "IMAGE" | "VIDEO"; width?: number | null; height?: number | null }[];
  _count?: { likes: number; comments: number };
};

export type StaffRecord = {
  id: string;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  role: "STAFF" | "MANAGER";
  title: string | null;
  profileImage: string | null;
  isActive: boolean;
  acceptedAt: string | null;
  invitedAt?: string | null;
  inviteExpiresAt?: string | null;
  status?: "INVITED" | "ACTIVE" | "REMOVED";
  linked?: boolean;
  services: { id: string; name: string }[];
  hours: HourRecord[];
};

export type ProviderRecord = {
  id: string;
  slug: string;
  businessName: string;
  description: string | null;
  profileType: "PROFESSIONAL" | "BUSINESS";
  businessType: string;
  profileImage: string | null;
  coverImage: string | null;
  businessEmail: string | null;
  businessPhone: string | null;
  website: string | null;
  registeredName: string | null;
  yearsExperience: number | null;
  workArrangements: string[];
  primaryCategoryId: string | null;
  primaryCategory: { id: string; name: string; slug: string } | null;
  serviceCategories: { id: string; name: string; slug: string }[];
  locations: LocationRecord[];
  services: ServiceRecord[];
  posts: PostRecord[];
  hours: HourRecord[];
  staff: StaffRecord[];
  timezone: string;
  onboardingStep: number;
  onboardingCompleted: boolean;
  verificationStatus: string;
  isPublished: boolean;
  averageRating: number;
  totalReviews: number;
  profileViews: number;
};

export const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const WORK_ARRANGEMENT_LABELS: Record<string, string> = {
  OWN_SALON: "I work from my own salon or studio",
  FROM_HOME: "I work from home",
  TRAVEL_TO_CUSTOMERS: "I travel to customers",
  MOBILE: "I offer mobile services",
  MULTIPLE_LOCATIONS: "I work from multiple locations",
};

export const BUSINESS_TYPE_LABELS: Record<string, string> = {
  SALON: "Hair salon",
  BARBERSHOP: "Barbershop",
  NAIL_STUDIO: "Nail studio",
  LASH_STUDIO: "Lash studio",
  MAKEUP_STUDIO: "Makeup studio",
  BROW_STUDIO: "Brow studio",
  OTHER: "Other beauty business",
};

export const INTEREST_LABELS: Record<string, string> = {
  hair: "Hair",
  braids: "Braids",
  wigs: "Wigs",
  barbing: "Barbing",
  nails: "Nails",
  lashes: "Lashes",
  makeup: "Makeup",
  brows: "Brows",
  skincare: "Skincare",
  "hair-treatments": "Hair treatments",
};

export const PRICING_LABELS: Record<string, string> = {
  FIXED: "Fixed price",
  STARTING_FROM: "Starting from",
  CONSULTATION: "Price on consultation",
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Pending confirmation",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REJECTED: "Declined",
  NO_SHOW: "No show",
};

export const TIMEZONES = [
  "Africa/Lagos",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

export function formatMoney(kobo: number, currency = "NGN") {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 0 }).format((kobo || 0) / 100);
}

export function formatDateTime(value: string, timezone?: string) {
  const date = new Date(value);
  return date.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    ...(timezone ? { timeZone: timezone } : {}),
  });
}

export function formatDate(value: string, timezone?: string) {
  const date = new Date(value);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(timezone ? { timeZone: timezone } : {}),
  });
}

export function formatHour(hour: HourRecord) {
  if (hour.isClosed) return "Closed";
  return `${hour.openTime}–${hour.closeTime}`;
}

export async function fetchOnboardingStatus() {
  const result = await apiRequest<StatusResponse>("/v1/onboarding/status");
  return result.data;
}

export async function fetchCatalog() {
  const result = await apiRequest<Catalog>("/v1/onboarding/catalog");
  return result.data;
}

export async function signOut() {
  await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => undefined);
  window.location.assign("/");
}

export function providerProfilePath(provider: { profileType?: string; slug: string }) {
  return provider.profileType === "PROFESSIONAL" ? `/professionals/${provider.slug}` : `/businesses/${provider.slug}`;
}

export function defaultHours(): HourRecord[] {
  return DAY_LABELS.map((_, dayOfWeek) => ({
    dayOfWeek,
    isClosed: dayOfWeek === 0,
    openTime: "09:00",
    closeTime: "18:00",
    breakStart: null,
    breakEnd: null,
  }));
}
