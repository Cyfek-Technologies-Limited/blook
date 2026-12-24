const USERNAME_MAX_LENGTH = 30;

export const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/;

export function usernameBaseFromProfile(email: string | null | undefined, name: string | null | undefined) {
  const local = (email ?? "").toLowerCase().split("@")[0] ?? "";
  const fromEmail = local.replace(/[^a-z0-9_.]/g, "").replace(/^[._]+|[._]+$/g, "").slice(0, 24);
  if (fromEmail.length >= 3) return fromEmail;
  const fromName = (name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
  return fromName.length >= 3 ? fromName : `user${fromName}`.slice(0, 24);
}

export function usernameCandidate(base: string, suffix: string) {
  return `${base.slice(0, USERNAME_MAX_LENGTH - suffix.length)}${suffix}`;
}
