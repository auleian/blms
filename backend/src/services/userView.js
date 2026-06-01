// Shared shaping of a User row for API responses.

/** Human display name from a user/owner record, or null if none set. */
export function displayName(u) {
  if (!u) return null;
  const n = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  return n || null;
}

/** The authenticated user's own profile (safe to return to themselves). */
export function publicUser(u) {
  return {
    id: u.id,
    walletAddress: u.walletAddress,
    role: u.role,
    firstName: u.firstName ?? null,
    lastName: u.lastName ?? null,
    fullName: displayName(u),
    email: u.email ?? null,
    phone: u.phone ?? null,
    nin: u.nin ?? null,
    poBox: u.poBox ?? null,
    hasNationalId: !!u.nationalIdLocalPath,
    isActive: u.isActive,
  };
}
