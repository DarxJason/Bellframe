export function hasExactDomain(email: string, allowedDomain: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedDomain = allowedDomain.trim().toLowerCase();
  const parts = normalizedEmail.split('@');

  return parts.length === 2 && parts[0]!.length > 0 && parts[1] === normalizedDomain;
}
