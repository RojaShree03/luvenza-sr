export function apiBaseUrl(configured = 'http://localhost:5000/api') {
  const url = new URL(String(configured).trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.search || url.hash) throw new Error('VITE_API_URL must be an HTTP(S) origin or API base URL');
  url.pathname = `${url.pathname.replace(/\/+$/, '').replace(/(?:\/api)+$/i, '')}/api`;
  return url.toString().replace(/\/$/, '');
}
