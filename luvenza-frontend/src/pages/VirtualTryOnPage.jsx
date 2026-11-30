import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import LocalTryOn from "../components/LocalTryOn";
import api, { getErrorMessage } from "../services/api";

export default function VirtualTryOnPage() {
  const [params] = useSearchParams();
  const [designs, setDesigns] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    Promise.all([api.get("/customizations", { signal: request.signal }), api.get("/products?catalogue=storefront", { signal: request.signal })])
      .then(([designResponse, productResponse]) => {
        const d = designResponse.data?.data ?? designResponse.data;
        const p = productResponse.data?.data ?? productResponse.data;
        setDesigns(Array.isArray(d) ? d : d.customizations || []);
        setProducts(Array.isArray(p) ? p : p.products || []);
      }).catch(reason => { if (!request.signal.aborted) setError(getErrorMessage(reason)); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, []);
  return <div className="space-y-7">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.2em] text-plum-600">The virtual fitting room</p><h1 className="mt-3 font-display text-4xl text-plum-950 md:text-5xl">See a new possibility.</h1><p className="mt-4 max-w-xl text-sm leading-6 text-stone-600">Your photo. Your chosen garment. A locally generated preview to help you picture the look.</p></div><Link to="/app/customizations" className="btn-secondary">Create a saved design</Link></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {loading ? <p role="status" className="panel p-8 text-stone-600">Preparing your fitting room…</p> : <LocalTryOn designs={designs} products={products} initialProductId={params.get("productId") || ""} initialCustomizationId={params.get("customizationId") || ""}/>}
  </div>;
}
