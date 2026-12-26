// The one definition of "this account is disabled right now" — used by
// sign-in, the session checks, and the admin screens. Edge-safe.
export function isUserDisabled(user: { disabledAt: Date | null; disabledUntil: Date | null } | null | undefined, now: Date = new Date()): boolean {
  if (!user?.disabledAt) return false;
  return user.disabledUntil == null || user.disabledUntil > now;
}

export function describeDisabled(user: { disabledAt: Date | null; disabledUntil: Date | null }, now: Date = new Date()): string | null {
  return describeDisabledWith(user, { until: (date) => `Disabled until ${date.toLocaleDateString()}`, permanent: "Disabled permanently" }, now);
}

/** describeDisabled in the caller's words (the admin screens pass their language's). */
export function describeDisabledWith(
  user: { disabledAt: Date | null; disabledUntil: Date | null },
  words: { until: (date: Date) => string; permanent: string },
  now: Date = new Date(),
): string | null {
  if (!isUserDisabled(user, now)) return null;
  return user.disabledUntil ? words.until(user.disabledUntil) : words.permanent;
}
