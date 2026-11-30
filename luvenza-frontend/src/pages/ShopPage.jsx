import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, ImageOff, ShoppingBag } from "lucide-react";
import api, { getErrorMessage } from "../services/api";

export default function ShopPage() {
  const [products, setProducts] = useState([]);
  const [saved, setSaved] = useState(new Set());
  const [query, setQuery] = useState("");
  const [size, setSize] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.get("/products"), api.get("/wishlist").catch(() => null)])
      .then(([productResponse, wishlistResponse]) => {
        if (!active) return;
        const payload = productResponse.data?.data ?? productResponse.data;
        setProducts(Array.isArray(payload) ? payload : payload?.products || []);
        const wishlist = wishlistResponse?.data?.wishlist?.products || [];
        setSaved(new Set(wishlist.map(item => String(item.productId?._id || item.productId))));
      })
      .catch(reason => { if (active) setError(getErrorMessage(reason)); });
    return () => { active = false; };
  }, []);

  const sizes = useMemo(() => [...new Set(products.flatMap(product => product.availableSizes || []))].sort(), [products]);
  const filtered = useMemo(() => products.filter(product => {
    const searchable = [product.productName, product.longDescription, ...(product.shortContent || []), ...(product.features || [])].join(" ").toLowerCase();
    return (!query || searchable.includes(query.toLowerCase())) && (!size || (product.availableSizes || []).includes(size));
  }), [products, query, size]);

  async function toggleWishlist(product) {
    const id = String(product._id); const exists = saved.has(id); setError(""); setNotice("");
    try {
      if (exists) await api.delete(`/wishlist/${id}`);
      else await api.post("/wishlist", { productId: id });
      setSaved(current => { const next = new Set(current); exists ? next.delete(id) : next.add(id); return next; });
      setNotice(exists ? "Removed from your wishlist." : "Saved to your wishlist.");
    } catch (reason) { setError(getErrorMessage(reason)); }
  }

  async function addToCart(product, selectedSize) {
    setError(""); setNotice("");
    if (!selectedSize) { setError("Choose a size before adding this style to your bag."); return; }
    try {
      await api.post("/cart", { productId: product._id, quantity: 1, selectedSize });
      setNotice(`${product.productName} was added to your bag.`);
    } catch (reason) { setError(getErrorMessage(reason)); }
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-plum-600">The collection</p><h1 className="page-title mt-2">Find your next favourite.</h1><p className="muted mt-2">Explore boutique styles and begin a made-to-measure design.</p></div><div className="flex gap-2"><Link className="btn-secondary" to="/app/wishlist"><Heart size={16}/> Wishlist</Link><Link className="btn-secondary" to="/app/cart"><ShoppingBag size={16}/> Shopping bag</Link></div></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="panel grid gap-3 p-4 sm:grid-cols-[1fr_220px]"><input className="field" aria-label="Search styles" placeholder="Search styles and details" value={query} onChange={event => setQuery(event.target.value)}/><select className="field" aria-label="Filter by size" value={size} onChange={event => setSize(event.target.value)}><option value="">All sizes</option>{sizes.map(value => <option key={value}>{value}</option>)}</select></div>
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{filtered.map(product => <ProductCard key={product._id} product={product} saved={saved.has(String(product._id))} onWishlist={() => toggleWishlist(product)} onAdd={addToCart}/>)}</div>
    {!filtered.length && <p className="panel p-10 text-center text-sm text-stone-500">{products.length ? "No styles match those filters." : "No products are available yet."}</p>}
    <RecommendationShelf products={products} savedIds={saved}/>
  </div>;
}

function ProductCard({ product, saved, onWishlist, onAdd }) {
  const [selectedSize, setSelectedSize] = useState("");
  return <article className="panel overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-soft">
    <Link to={`/app/products/${product._id}`} aria-label={`View ${product.productName}`} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-plum-500">
      <ProductArtwork productName={product.productName} className="h-64"/>
    </Link>
    <div className="space-y-3 p-5">
      <div className="flex justify-between gap-3">
        <Link to={`/app/products/${product._id}`} className="font-semibold text-plum-900 hover:text-plum-700">{product.productName}</Link>
        <button type="button" aria-label={saved ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={saved} onClick={onWishlist} className="rounded-full p-1 text-plum-500 hover:bg-plum-50">
          <Heart size={18} className={saved ? "fill-plum-600 text-plum-600" : ""}/>
        </button>
      </div>
      <p className="line-clamp-2 min-h-10 text-sm leading-5 text-stone-500">{Array.isArray(product.shortContent) ? product.shortContent.join(" · ") : product.longDescription}</p>
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold text-plum-800">₹{product.pricing?.newPrice ?? "—"}</span>
        <Link className="text-sm font-semibold text-plum-700 hover:text-plum-900" to={`/app/customizations?productId=${product._id}`}>Personalize</Link>
      </div>
      <div className="flex gap-2">
        <select className="field !py-2" aria-label={`Size for ${product.productName}`} value={selectedSize} onChange={event => setSelectedSize(event.target.value)}>
          <option value="">Choose size</option>{(product.availableSizes || []).map(value => <option key={value}>{value}</option>)}
        </select>
        <button className="btn-primary shrink-0 px-4 py-2" onClick={() => onAdd(product, selectedSize)}>Add to bag</button>
      </div>
    </div>
  </article>;
}

function ProductArtwork({ productName, className = "" }) {
  return <div role="img" aria-label={`Product image unavailable for ${productName}`} className={`relative isolate flex items-center justify-center overflow-hidden bg-[#f6f0f2] ${className}`}>
    <div aria-hidden="true" className="absolute inset-3 rounded-[2rem] border border-plum-200/70"/>
    <div aria-hidden="true" className="absolute -right-8 -top-12 h-40 w-40 rounded-full border border-plum-200/60"/>
    <div aria-hidden="true" className="absolute -bottom-14 -left-8 h-44 w-44 rounded-full border border-plum-200/60"/>
    <div className="relative flex flex-col items-center gap-2 rounded-2xl bg-white/70 px-6 py-5 text-plum-500 shadow-sm backdrop-blur-sm">
      <ImageOff size={24} strokeWidth={1.5}/>
      <span className="text-[10px] font-semibold uppercase tracking-[.18em]">Image unavailable</span>
    </div>
  </div>;
}

function RecommendationShelf({ products, savedIds }) {
  const tokens = product => new Set([product.productName, product.longDescription, ...(product.shortContent || []), ...(product.features || [])].join(" ").toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2));
  const preferences = products.filter(product => savedIds.has(String(product._id))).map(tokens);
  if (!preferences.length) return <p className="rounded-xl border border-dashed border-plum-200 p-4 text-sm text-stone-500">Save a style to your wishlist to get recommendations based on its product details and features.</p>;
  const scored = products.filter(product => !savedIds.has(String(product._id))).map(product => {
    const words = tokens(product);
    const score = preferences.reduce((total, saved) => total + [...words].filter(word => saved.has(word)).length, 0);
    return { product, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  if (!scored.length) return null;
  return <section className="space-y-3"><div><p className="text-xs font-bold uppercase tracking-widest text-plum-600">Picked for your taste</p><h2 className="font-display text-2xl text-plum-900">You may also love</h2><p className="text-xs text-stone-500">Matches are ranked by product details and features shared with styles you saved.</p></div><div className="grid gap-3 sm:grid-cols-3">{scored.map(({ product, score }) => <Link key={product._id} to={`/app/products/${product._id}`} className="panel overflow-hidden transition hover:border-plum-300"><ProductArtwork productName={product.productName} className="h-36"/><div className="p-4"><p className="font-semibold text-plum-900">{product.productName}</p><p className="mt-1 text-sm text-stone-500">{product.features?.slice(0, 2).join(" · ") || product.shortContent?.[0] || "From your collection"}</p><p className="mt-3 text-sm font-semibold text-plum-700">₹{product.pricing?.newPrice ?? "—"}</p><span className="sr-only">Similarity score {score}</span></div></Link>)}</div></section>;
}
