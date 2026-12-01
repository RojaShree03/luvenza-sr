import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUpRight, Check, Heart, Search, ShoppingBag, SlidersHorizontal, X } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import ProductImage from "../components/ProductImage";
import "./Storefront.css";

const categoryNames = { dress: "Dresses", top: "Tops & blouses", trousers: "Trousers", "co-ord": "Co-ord sets" };
const collectionNames = { western: 'Western Wear', ethnic: 'Ethnic Wear', 'blouse-studio': 'Blouse Studio', 'evening-party': 'Evening & Party', workwear: 'Workwear', everyday: 'Everyday Essentials', festive: 'Festive Collection', 'co-ord': 'Co-ord Sets' };
const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value ?? 0);
const sizeOrder = ["XS", "S", "M", "L", "XL", "XXL"];
const swatchInk = hex => {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || "")) return "#50243B";
  const [red, green, blue] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  return red * .299 + green * .587 + blue * .114 > 160 ? "#50243B" : "white";
};

export default function VisualShopPage() {
  const [products, setProducts] = useState([]);
  const [saved, setSaved] = useState(new Set());
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [collection, setCollection] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [budget, setBudget] = useState("");
  const [sort, setSort] = useState("featured");
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [wishlistBusy, setWishlistBusy] = useState(new Set());
  useEffect(() => {
    let active = true;
    Promise.all([api.get("/products?catalogue=storefront"), api.get("/wishlist").catch(() => null)])
      .then(([p, w]) => {
        if (!active) return;
        const payload = p.data?.data ?? p.data;
        const list = Array.isArray(payload) ? payload : payload?.products || [];
        setProducts(list.filter(item => item.catalogueVisibility === "storefront"));
        setSaved(new Set((w?.data?.wishlist?.products || []).map(item => String(item.productId?._id || item.productId))));
      }).catch(reason => { if (active) setError(getErrorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const colors = useMemo(() => [...new Map(products.flatMap(product => product.colors || []).map(item => [item.name, item])).values()], [products]);
  const sizes = useMemo(() => sizeOrder.filter(value => products.some(p => p.availableSizes?.includes(value))), [products]);
  const filtered = useMemo(() => {
    const matches = products.filter(product => {
      const text = [product.productName, product.longDescription, ...(product.shortContent || []), ...(product.features || []), ...(product.searchTags || [])].join(" ").toLowerCase();
      const price = product.pricing?.newPrice || 0;
      return (!query || text.includes(query.toLowerCase())) && (!category || product.category === category) && (!collection || product.collectionKey === collection)
        && (!color || product.colors?.some(item => item.name === color)) && (!size || product.availableSizes?.includes(size))
        && (!budget || (budget === "under2000" ? price < 2000 : budget === "2000to4000" ? price >= 2000 && price <= 4000 : price > 4000));
    });
    return [...matches].sort((a, b) => sort === "priceLow" ? a.pricing.newPrice - b.pricing.newPrice : sort === "priceHigh" ? b.pricing.newPrice - a.pricing.newPrice : sort === "name" ? a.productName.localeCompare(b.productName) : 0);
  }, [products, query, category, collection, color, size, budget, sort]);
  const activeFilters = [category, collection, color, size, budget].filter(Boolean).length;
  function clearFilters() { setCategory(""); setCollection(""); setColor(""); setSize(""); setBudget(""); setQuery(""); }
  async function toggleWishlist(product) {
    const id = String(product._id); if (wishlistBusy.has(id)) return;
    const exists = saved.has(id); setError(""); setNotice("");
    setWishlistBusy(current => new Set(current).add(id));
    try {
      if (exists) await api.delete(`/wishlist/${id}`); else await api.post("/wishlist", { productId: id });
      setSaved(current => { const next = new Set(current); exists ? next.delete(id) : next.add(id); return next; });
      setNotice(exists ? `${product.productName} was removed from your wishlist.` : `${product.productName} was saved to your wishlist.`);
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setWishlistBusy(current => { const next = new Set(current); next.delete(id); return next; }); }
  }
  async function addToBag(product, selectedSize) {
    setError(""); setNotice("");
    if (!selectedSize) throw new Error("Choose your size before adding this piece to your bag.");
    try {
      await api.post("/cart", { productId: product._id, quantity: 1, selectedSize });
      setNotice(`${product.productName}, size ${selectedSize}, was added to your bag.`);
    } catch (reason) { setError(getErrorMessage(reason)); throw reason; }
  }
  return <div className="fashion-storefront">
    <section className="collection-hero" aria-labelledby="collection-title">
      <div className="collection-hero-copy"><p className="collection-eyebrow">The LUVENZA edit / 01</p><h1 id="collection-title">Considered pieces.<br /><em>Endless possibilities.</em></h1><p>A thoughtful wardrobe starts with a piece that feels like you. Discover our demo collection, then make the details your own.</p><a className="collection-hero-link" href="#the-edit">Explore the collection <ArrowDown size={16} /></a><span className="collection-hero-note">Designed to be personal. Made to be worn.</span></div>
      <div className="collection-hero-image"><img src="/images/catalogue/oat-dress.jpg" alt="Oat-coloured dress with an elegant cut-out back, photographed in warm natural light" /><span>The art of everyday dressing</span></div>
    </section>
    <div className="collection-service-strip"><span>Personalize your favourite silhouette</span><span>Save your measurements</span><span>Preview your saved design</span></div>
    <section id="the-edit" className="collection-edit" aria-labelledby="edit-title">
      <div className="collection-section-heading"><div><p className="collection-eyebrow">A wardrobe, thoughtfully chosen</p><h2 id="edit-title">The collection</h2></div><Link to="/app/wishlist" className="collection-text-link"><Heart size={15} /> Your wishlist</Link></div>
      <div className="collection-toolbar"><div className="collection-tabs" aria-label="Product categories"><button type="button" aria-pressed={!category} onClick={() => setCategory("")}>All pieces</button>{Object.entries(categoryNames).map(([value, label]) => <button type="button" key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{label}</button>)}</div><button type="button" className="collection-filter-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={15} /> Filters{activeFilters ? ` (${activeFilters})` : ""}</button></div>
      <div className="collection-curations" role="group" aria-label="Shop by collection"><button type="button" aria-pressed={!collection} onClick={() => setCollection('')}>Every collection</button>{Object.entries(collectionNames).filter(([key]) => products.some(product => product.collectionKey === key)).map(([key, name]) => <button type="button" key={key} aria-pressed={collection === key} onClick={() => setCollection(key)}>{name}</button>)}</div>
      {error && <p role="alert" className="collection-alert collection-alert-error">{error}</p>}{notice && <p role="status" className="collection-alert collection-alert-success"><Check size={16} />{notice} <Link to="/app/cart">View bag</Link></p>}
      <div className="collection-layout">
        <aside className={`collection-filters ${showFilters ? "is-open" : ""}`} aria-label="Collection filters"><div className="collection-filter-heading"><h3>Refine your edit</h3>{activeFilters > 0 && <button type="button" onClick={clearFilters}>Clear all</button>}</div><label className="collection-search"><Search size={16} /><input aria-label="Search the collection" value={query} onChange={event => setQuery(event.target.value)} placeholder="Find your next piece" /></label><div className="collection-filter-group"><label htmlFor="collection-category">Category</label><select id="collection-category" value={category} onChange={event => setCategory(event.target.value)}><option value="">All pieces</option>{Object.entries(categoryNames).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div><div className="collection-filter-group"><p>Colour</p><div className="collection-filter-colors">{colors.map(item => <button type="button" key={item.name} title={item.name} aria-label={`Filter colour ${item.name}`} aria-pressed={color === item.name} onClick={() => setColor(color === item.name ? "" : item.name)}><span style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(item.hex) ? item.hex : "#e5cbd5" }}>{color === item.name && <Check size={13} style={{ color: swatchInk(item.hex) }} />}</span><small>{item.name}</small></button>)}</div></div><div className="collection-filter-group"><p>Size</p><div className="collection-filter-sizes">{sizes.map(value => <button key={value} type="button" aria-label={`Filter size ${value}`} aria-pressed={size === value} onClick={() => setSize(size === value ? "" : value)}>{value}</button>)}</div><Link className="collection-size-guide" to="/app/measurements">Find your fit <ArrowUpRight size={12} /></Link></div><div className="collection-filter-group"><label htmlFor="collection-budget">Price</label><select id="collection-budget" value={budget} onChange={event => setBudget(event.target.value)}><option value="">All prices</option><option value="under2000">Under ₹2,000</option><option value="2000to4000">₹2,000 – ₹4,000</option><option value="over4000">Over ₹4,000</option></select></div><div className="collection-filter-note">Thoughtful fabrics. Distinctive silhouettes. Choose a piece, then make the details your own.</div></aside>
        <div className="collection-results"><div className="collection-result-header"><p>{loading ? "Curating your edit…" : `${filtered.length} ${filtered.length === 1 ? "piece" : "pieces"}`}{activeFilters > 0 && <button type="button" onClick={clearFilters} className="collection-reset"><X size={12} /> Reset</button>}</p><label>Sort by<select aria-label="Sort products" value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Featured</option><option value="priceLow">Price: low to high</option><option value="priceHigh">Price: high to low</option><option value="name">Name: A–Z</option></select></label></div>
          <div className="collection-grid">{filtered.map(product => <FashionProductCard key={product._id} product={product} saved={saved.has(String(product._id))} wishlistBusy={wishlistBusy.has(String(product._id))} onWishlist={() => toggleWishlist(product)} onAdd={addToBag} />)}</div>
          {!loading && !filtered.length && <div className="collection-empty"><ShoppingBag size={28} /><h3>{products.length ? "A different edit awaits." : "The collection is being prepared."}</h3><p>{products.length ? "Try another colour, size or category to discover your next piece." : "Please return shortly to see the available styles."}</p>{products.length > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>}
        </div>
      </div>
    </section>
    <RecommendationShelf products={products} savedIds={saved} />
    <section className="collection-studio-banner"><div><p className="collection-eyebrow">Your ideas. Our atelier.</p><h2>A little more <em>you.</em></h2><p>Change the fabric, shape the neckline, choose the details. Build your own illustrative design before the studio brings it to life.</p></div><Link to="/app/customizations">Enter the design studio <ArrowUpRight size={18} /></Link></section>
  </div>;
}

function FashionProductCard({ product, saved, wishlistBusy, onWishlist, onAdd }) {
  const [selectedSize, setSelectedSize] = useState("");
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState("");
  async function add() {
    if (adding) return;
    if (!selectedSize) { setFeedback("Choose a size to add this piece."); return; }
    setAdding(true); setFeedback("");
    try { await onAdd(product, selectedSize); setFeedback("Added to your bag."); }
    catch (reason) { setFeedback(getErrorMessage(reason)); }
    finally { setAdding(false); }
  }
  return <article className="fashion-product-card">
    <div className="fashion-product-visual"><Link to={`/app/products/${product._id}`} aria-label={`View ${product.productName}`}><ProductImage product={product} className="fashion-product-photo" /></Link><button className="fashion-wishlist" type="button" aria-label={`${saved ? "Remove" : "Save"} ${product.productName} ${saved ? "from" : "to"} wishlist`} aria-pressed={saved} onClick={onWishlist} disabled={wishlistBusy}><Heart size={18} fill={saved ? "currentColor" : "none"} /></button><span className="fashion-product-tag">{categoryNames[product.category] || "The edit"}</span></div>
    <div className="fashion-product-copy"><div className="fashion-product-title"><Link to={`/app/products/${product._id}`}>{product.productName}</Link><strong>{money(product.pricing?.newPrice)}</strong></div><p>{product.shortContent?.[0] || product.longDescription}</p><div className="fashion-product-color-row">{(product.colors || []).map(item => <span className="fashion-color-dot" key={item.name} title={item.name} aria-label={item.name} style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(item.hex) ? item.hex : "#e5cbd5" }} />)}<span>{(product.colors || []).map(item => item.name).join(" / ")}</span></div>
      <div className="fashion-product-links"><Link to={`/app/customizations?productId=${product._id}`}>Customize <ArrowUpRight size={13} /></Link><Link to={`/app/try-on?productId=${product._id}`}>Saved designs <ArrowUpRight size={13} /></Link></div>
      <div className="fashion-product-bag"><select aria-label={`Size for ${product.productName}`} value={selectedSize} onChange={event => { setSelectedSize(event.target.value); setFeedback(""); }}><option value="">Select size</option>{(product.availableSizes || []).map(value => <option key={value}>{value}</option>)}</select><button type="button" onClick={add} disabled={adding}>{adding ? "Adding…" : "Add to bag"}<ShoppingBag size={14} /></button></div>{feedback && <p className="fashion-product-feedback" role="status">{feedback}</p>}
    </div>
  </article>;
}

function RecommendationShelf({ products, savedIds }) {
  const tokens = product => new Set([product.productName, product.longDescription, ...(product.shortContent || []), ...(product.features || [])].join(" ").toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2));
  const preferences = products.filter(product => savedIds.has(String(product._id))).map(tokens);
  if (!preferences.length) return <section className="collection-recommendation-intro"><Heart size={20} /><p>Save a piece you love. We’ll find related styles from the collection.</p><Link to="/app/wishlist">Your wishlist <ArrowUpRight size={13} /></Link></section>;
  const selected = products.filter(product => !savedIds.has(String(product._id))).map(product => ({ product, score: preferences.reduce((total, words) => total + [...tokens(product)].filter(word => words.has(word)).length, 0) })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  if (!selected.length) return null;
  return <section className="collection-recommendations"><div className="collection-section-heading"><div><p className="collection-eyebrow">A little like your favourites</p><h2>You may also love</h2></div><p>Based on details shared with your saved styles.</p></div><div className="collection-recommendation-grid">{selected.map(({ product }) => <Link to={`/app/products/${product._id}`} key={product._id}><ProductImage product={product} className="collection-recommendation-image" /><div><span>{product.productName}</span><strong>{money(product.pricing?.newPrice)}</strong></div></Link>)}</div></section>;
}
