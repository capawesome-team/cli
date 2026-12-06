/**
 * The date and time that many days from now, as the API takes it.
 */
export const resolveExpiresAt = (expiresInDays: number): string =>
  new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
