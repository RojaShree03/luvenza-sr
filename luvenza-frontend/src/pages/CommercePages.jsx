import { useCallback, useEffect, useState } from "react";
import { measurementSummary } from "../data/measurementCharts.mjs";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Heart, ImageOff, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import ProductImage from "../components/ProductImage";

const valueOf = response => response?.data?.data ?? response?.data;
const unwrapProduct = response => {
  const body = valueOf(response);
  return body?.product || body;
};
const money = amount => `₹${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const newKey = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function ProductArtwork({ product, className = "" }) {
  return <ProductImage product={product} className={`h-full w-full object-cover ${className}`}/>;
}

function useCart() {
  const [cart, setCart] = useState({ items: [] });
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const body = valueOf(await api.get("/cart"));
      setCart(body?.cart || { items: [] });
      setError("");
    } catch (e) { setError(getErrorMessage(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { cart, setCart, error, setError, load };
}

async function addProduct(product, selectedSize, setMessage, setError) {
  if (!selectedSize) { setError("Choose a size before adding this style to your bag."); return; }
  setError(""); setMessage("");
  try {
    await api.post("/cart", { productId: product._id, quantity: 1, selectedSize });
    setMessage(`${product.productName} was added to your bag.`);
  } catch (e) { setError(getErrorMessage(e)); }
}

export function ProductDetails() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [size, setSize] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get(`/products/${id}`).then(response => { if (active) setProduct(unwrapProduct(response)); })
      .catch(e => { if (active) setError(getErrorMessage(e)); });
    return () => { active = false; };
  }, [id]);
  if (error) return <div role="alert" className="panel p-6 text-rose-700">{error}</div>;
  if (!product) return <div className="panel p-10 text-center text-stone-500">Loading style…</div>;
  return <div className="space-y-5">
    <Link to="/app/shop" className="inline-flex items-center gap-2 text-sm text-plum-700"><ArrowLeft size={16}/> Back to the collection</Link>
    <article className="panel grid overflow-hidden md:grid-cols-2">
      <ProductArtwork product={product} className="max-h-[48rem] min-h-80 md:min-h-[34rem]"/>
      <div className="space-y-5 p-6 md:p-10"><p className="text-xs font-bold uppercase tracking-[.2em] text-plum-600">LUVENZA · Studio collection</p><h1 className="page-title">{product.productName}</h1><p className="text-lg font-semibold text-plum-800">{money(product.pricing?.newPrice)}</p><p className="leading-7 text-stone-600">{product.longDescription || product.shortContent?.join(" · ")}</p>
        {product.features?.length > 0 && <ul className="list-inside list-disc space-y-1 text-sm text-stone-600">{product.features.map(item => <li key={item}>{item}</li>)}</ul>}
        <div><p className="field-label">Colour shown</p><div className="flex flex-wrap gap-3">{product.colors?.map(color=><span className="flex items-center gap-2 text-sm" key={color.name}><i className="h-5 w-5 rounded-full border border-stone-300" style={{backgroundColor:color.hex}}/>{color.name}</span>)}</div></div>
        <fieldset><legend className="field-label">Select size</legend><div className="flex flex-wrap gap-2">{(product.availableSizes || []).map(item=><button type="button" className={`h-11 min-w-11 rounded border px-3 text-sm ${size===item?"border-plum-800 bg-plum-800 text-white":"border-plum-200 text-plum-900 hover:border-plum-600"}`} aria-pressed={size===item} onClick={()=>setSize(item)} key={item}>{item}</button>)}</div><Link to="/app/measurements" className="mt-3 inline-block text-xs text-plum-700 underline">Find your fit · size and measurement guide</Link></fieldset>
        <button className="btn-primary" onClick={() => addProduct(product, size, setMessage, setError)}><ShoppingBag size={16}/> Add to bag</button>
        {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <Link className="block text-sm font-semibold text-plum-700" to={`/app/customizations?productId=${product._id}`}>Personalize this design →</Link>
        <Link className="btn-secondary" to={`/app/try-on?productId=${product._id}`}>View saved designs</Link>
        <p className="text-xs leading-5 text-stone-500">Editorial demo imagery. Final fabric, construction and fit are confirmed with the studio.</p>
      </div>
    </article>
  </div>;
}

export function CartPage() {
  const { cart, error, setError, load } = useCart();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const updateItem = async (item, values) => {
    setError("");
    try { await api.put(`/cart/${item._id}`, values); await load(); }
    catch (e) { setError(getErrorMessage(e)); }
  };
  const removeItem = async item => {
    setError("");
    try { await api.delete(`/cart/${item._id}`); await load(); }
    catch (e) { setError(getErrorMessage(e)); }
  };
  const subtotal = (cart.items || []).reduce((sum, item) => sum + Number(item.productId?.pricing?.newPrice || 0) * Number(item.quantity || 0), 0);
  async function checkout() {
    setBusy(true); setError(""); setMessage("");
    const idempotencyKey = sessionStorage.getItem("luvenza-checkout-key") || newKey();
    sessionStorage.setItem("luvenza-checkout-key", idempotencyKey);
    try {
      const response = await api.post("/orders", {}, { headers: { "Idempotency-Key": idempotencyKey } });
      const body = valueOf(response);
      const order = body?.order;
      if (!order?._id) throw new Error("Checkout completed without an order reference. Refresh your orders before retrying.");
      sessionStorage.removeItem("luvenza-checkout-key");
      setMessage("Order placed. It will be available for payment after studio approval.");
      await load();
      navigate("/app/orders", { state: { placedOrderId: order._id } });
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  }
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-widest text-plum-600">Your edit</p><h1 className="page-title mt-2">Shopping bag</h1><p className="muted mt-2">Review sizes and quantities before sending your order to the studio.</p></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
    {!cart.items?.length ? <div className="panel p-10 text-center"><ShoppingBag className="mx-auto text-plum-300"/><p className="mt-3 font-semibold">Your bag is waiting for something beautiful.</p><Link className="btn-primary mt-5" to="/app/shop">Explore the collection</Link></div> : <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-3">{cart.items.map(item => <article key={item._id} className="panel flex flex-wrap items-center gap-4 p-4 sm:p-5"><ProductImage product={item.productId} className="h-24 w-20 shrink-0 rounded-lg object-cover"/><div className="min-w-40 flex-1"><Link className="font-semibold text-plum-900" to={`/app/products/${item.productId?._id}`}>{item.productId?.productName || "LUVENZA design"}</Link><p className="mt-1 text-sm text-stone-500">Size {item.selectedSize} · {money(item.productId?.pricing?.newPrice)}</p>{item.designSnapshot && <p className="mt-1 text-xs text-stone-600">{Object.entries(item.designSnapshot).filter(([, value]) => value?.name).map(([key, value]) => `${key}: ${value.name}`).join(" · ")}</p>}{item.measurementSnapshot && <p className="mt-1 text-xs text-stone-600">Measurements: {measurementSummary(item.measurementSnapshot)}</p>}</div><div className="flex items-center gap-2"><button aria-label="Decrease quantity" className="btn-secondary !rounded-lg !p-2" disabled={item.quantity <= 1} onClick={() => updateItem(item, { quantity: item.quantity - 1 })}><Minus size={14}/></button><span className="w-7 text-center">{item.quantity}</span><button aria-label="Increase quantity" className="btn-secondary !rounded-lg !p-2" onClick={() => updateItem(item, { quantity: item.quantity + 1 })}><Plus size={14}/></button></div><button aria-label={`Remove ${item.productId?.productName || "item"}`} className="rounded-full p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => removeItem(item)}><Trash2 size={17}/></button></article>)}</div>
      <aside className="panel h-fit space-y-4 p-5"><h2 className="font-display text-2xl text-plum-900">Order summary</h2><div className="flex justify-between text-sm"><span className="text-stone-500">Subtotal</span><span>{money(subtotal)}</span></div><p className="text-xs leading-5 text-stone-400">Final price is recalculated by the backend at checkout. Payment is requested after studio approval.</p><button className="btn-primary w-full" disabled={busy} onClick={checkout}>{busy ? "Preparing order…" : "Place order"}</button><Link className="block text-center text-sm text-plum-700" to="/app/shop">Continue shopping</Link></aside>
    </div>}</div>;
}

export function WishlistPage() {
  const [products, setProducts] = useState([]); const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { const body = valueOf(await api.get("/wishlist")); const wishlist = body?.wishlist || body; setProducts((wishlist?.products || []).map(item => item.productId).filter(Boolean)); setError(""); }
    catch (e) { setError(getErrorMessage(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function remove(id) { try { await api.delete(`/wishlist/${id}`); await load(); } catch (e) { setError(getErrorMessage(e)); } }
  return <div className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-widest text-plum-600">Saved for later</p><h1 className="page-title mt-2">Your wishlist</h1></div>{error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{products.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{products.map(product => <article key={product._id} className="panel p-5"><Link to={`/app/products/${product._id}`}><ProductImage product={product} className="mb-4 aspect-[3/4] w-full rounded-lg object-cover"/></Link><div className="flex items-start justify-between"><Link to={`/app/products/${product._id}`} className="font-semibold text-plum-900">{product.productName}</Link><button aria-label="Remove from wishlist" onClick={() => remove(product._id)} className="text-plum-600"><Heart fill="currentColor" size={18}/></button></div><p className="mt-2 text-sm text-stone-500">{product.shortContent?.join(" · ")}</p><p className="mt-4 font-semibold text-plum-800">{money(product.pricing?.newPrice)}</p><Link to={`/app/products/${product._id}`} className="btn-secondary mt-4">View style</Link></article>)}</div> : <div className="panel p-10 text-center text-sm text-stone-500">No saved styles yet. Use the heart on any style to keep it here.<Link className="mt-3 block font-semibold text-plum-700" to="/app/shop">Browse the collection</Link></div>}</div>;
}
