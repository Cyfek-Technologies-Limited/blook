export type PostTemplate = { id: string; name: string };

export type PostCategory = {
  id: string;
  name: string;
  slug: string;
  kind?: "SERVICE" | "PROFESSIONAL";
  allowedCategorySlugs?: string[];
  templates?: PostTemplate[];
};

export type AllowedPostCategory = { id: string; name: string; slug: string; templates: PostTemplate[] };

export type PostVendorScope = {
  profileType: "PROFESSIONAL" | "BUSINESS";
  primaryCategory?: { slug: string; allowedCategorySlugs?: string[] } | null;
  serviceCategories?: { slug: string }[];
};

export function allowedPostCategories(vendor: PostVendorScope | null, categories: PostCategory[]): AllowedPostCategory[] {
  const serviceCategories = categories
    .filter((category) => !category.kind || category.kind === "SERVICE")
    .map((category) => ({ id: category.id, name: category.name, slug: category.slug, templates: category.templates ?? [] }));
  if (!vendor) return [];
  if (vendor.profileType === "PROFESSIONAL") {
    const slugs = vendor.primaryCategory?.allowedCategorySlugs ?? [];
    if (!slugs.length || vendor.primaryCategory?.slug === "other-professional") return serviceCategories;
    return serviceCategories.filter((category) => slugs.includes(category.slug));
  }
  const allowed = new Set((vendor.serviceCategories ?? []).map((category) => category.slug));
  return serviceCategories.filter((category) => allowed.has(category.slug));
}
