const ALLOWED_CUSTOMER_PREFIXES = [
  '/account',
  '/book',
  '/checkout',
  '/movies',
  '/branches',
  '/now-showing',
  '/coming-soon',
  '/payment',
  '/showtimes',
];

export function sanitizeInternalRedirectPath(
  rawNext: string | null | undefined,
  fallback = '/account',
): string {
  if (!rawNext || typeof rawNext !== 'string') {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }

  // Prevent protocol smuggling or privilege portal redirects from customer auth
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('/admin') ||
    lower.startsWith('/employee') ||
    lower.startsWith('/pos') ||
    lower.includes('http:') ||
    lower.includes('https:') ||
    lower.includes('javascript:')
  ) {
    return fallback;
  }

  if (trimmed === '/') {
    return '/';
  }

  const isAllowed = ALLOWED_CUSTOMER_PREFIXES.some(
    (prefix) =>
      trimmed === prefix || trimmed.startsWith(`${prefix}/`) || trimmed.startsWith(`${prefix}?`),
  );

  return isAllowed ? trimmed : fallback;
}

export function isValidUuid(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}
