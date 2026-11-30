import { useEffect, useState } from "react";
import "../pages/Storefront.css";

export function localProductImage(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  const source = value.trim();
  // Product photography is bundled with the storefront, never fetched from arbitrary hosts.
  if (!/^\/?images\/[a-zA-Z0-9_./-]+\.(?:jpg|jpeg|png|webp)$/i.test(source) || source.includes("..")) return "";
  return source.startsWith("/") ? source : "/" + source;
}

export default function ProductImage({ product, className = "", contain = false }) {
  const source = localProductImage(product?.image);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [source]);
  return <div className={`product-photo ${contain ? "product-photo--contain" : ""} ${className}`}>
    {source && !failed ? <img src={source} alt={product?.imageAlt || product?.productName || "LUVENZA garment"} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <div className="product-photo-fallback" role="img" aria-label={`Photograph unavailable for ${product?.productName || "this garment"}`}><svg viewBox="0 0 100 130" aria-hidden="true"><path d="m37 10-20 10-13 29 18 9 9-21-2 32-14 48h70L71 69l-2-32 9 21 18-9-13-29-20-10c-4 11-22 11-26 0Z" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M29 69h42M37 10q13 24 26 0" fill="none" stroke="currentColor" /></svg><span>Photograph unavailable</span></div>}
  </div>;
}
