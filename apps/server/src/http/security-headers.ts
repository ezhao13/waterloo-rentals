/**
 * Security headers, defined once. Express applies them to API responses (and to
 * the SPA when it serves it in Docker/E2E); scripts/build-vercel.mjs writes the
 * same headers into the Vercel route config for the statically served SPA.
 */

/** Hosts the browser may load images from: map tiles and Google avatars. */
export const IMAGE_HOSTS = ['https://*.basemaps.cartocdn.com', 'https://lh3.googleusercontent.com'];

export function contentSecurityPolicy(options: { upgradeInsecure: boolean }): string {
  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'"]],
    ['style-src', ["'self'"]],
    ['img-src', ["'self'", 'data:', ...IMAGE_HOSTS]],
    ['font-src', ["'self'"]],
    ['connect-src', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
    ['base-uri', ["'none'"]],
    ['object-src', ["'none'"]],
    ['manifest-src', ["'self'"]],
    ['worker-src', ["'none'"]],
  ];
  const parts = directives.map(([name, values]) => `${name} ${values.join(' ')}`);
  if (options.upgradeInsecure) parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}

export function securityHeaders(options: { secure: boolean }): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Security-Policy': contentSecurityPolicy({ upgradeInsecure: options.secure }),
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  };
  if (options.secure) headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains';
  return headers;
}
