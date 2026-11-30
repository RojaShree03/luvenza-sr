const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
export function catalogueImageUrl(source, origin) {
  if (typeof source !== "string" || !source.startsWith("/images/")) return null;
  try {
    const url = new URL(source, origin);
    return url.origin === origin && url.pathname.startsWith("/images/") && !/[\\%]/.test(source) && /\.(?:jpe?g|png|webp)$/i.test(url.pathname) && !url.search && !url.hash ? url.href : null;
  } catch { return null; }
}
export function photoError(file) {
  if (!file || file.size === 0) return "Choose a photo first.";
  if (!imageTypes.has(file.type)) return "Use a JPEG, PNG or WebP photo.";
  if (file.size > 5 * 1024 * 1024) return "Each photo must be 5 MB or smaller.";
  return "";
}
