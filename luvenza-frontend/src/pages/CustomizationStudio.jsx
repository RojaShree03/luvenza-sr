import LocalTryOn from "../components/LocalTryOn";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Palette, Ruler, Sparkles } from "lucide-react";
import api, { getErrorMessage } from "../services/api";

const fields = [["fabric", "Fabric"], ["color", "Colour"], ["sleeve", "Sleeve"], ["neck", "Neckline"], ["pattern", "Pattern"], ["embellishment", "Embellishment"]];

export default function CustomizationStudio() {
  const [params] = useSearchParams();
  const [products, setProducts] = useState([]); const [measurements, setMeasurements] = useState([]); const [components, setComponents] = useState([]); const [items, setItems] = useState([]);
  const [form, setForm] = useState({ productId: params.get("productId") || "", measurementId: "", customizationName: "My custom outfit", choices: {}, notes: "" });
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([api.get("/products"), api.get("/measurements"), api.get("/design-components?available=true"), api.get("/customizations")])
      .then(([p, m, c, d]) => {
        if (!active) return;
        const body = response => response.data?.data ?? response.data;
        const productData = body(p), measurementData = body(m), componentData = body(c), designData = body(d);
        setProducts(Array.isArray(productData) ? productData : productData?.products || []);
        setMeasurements(Array.isArray(measurementData) ? measurementData : measurementData?.measurements || []);
        setComponents(componentData?.components || []);
        setItems(designData?.customizations || []);
      })
      .catch(reason => { if (active) setError(getErrorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const selectedProduct = products.find(product => String(product._id) === String(form.productId));
  const componentGroups = useMemo(() => Object.fromEntries(fields.map(([type]) => [type, components.filter(component => component.type === type)])), [components]);
  const updateChoice = (type, id) => {
    const component = componentGroups[type]?.find(item => String(item._id) === id);
    setForm(current => ({ ...current, choices: { ...current.choices, [type]: component ? { componentId: component._id, name: component.name } : "" } }));
  };
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const designOptions = { ...Object.fromEntries(Object.entries(form.choices).filter(([, value]) => value)), notes: form.notes.trim() };
    try {
      await api.post("/customizations", { productId: form.productId, measurementId: form.measurementId, customizationName: form.customizationName.trim(), designOptions });
      setNotice("Your design preferences were sent to the studio for review.");
      const response = await api.get("/customizations"); const payload = response.data?.data ?? response.data; setItems(payload?.customizations || []);
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function addCustomization(item, selectedSize) {
    if (!selectedSize || !item.productId?._id) { setError("Select an available size before adding this design to your bag."); return; }
    setError("");
    try { await api.post("/cart", { productId: item.productId._id, customizationId: item._id, quantity: 1, selectedSize }); setNotice("Your personalized design was added to the shopping bag."); }
    catch (reason) { setError(getErrorMessage(reason)); }
  }
  return <div className="space-y-6"><div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-plum-600"><Sparkles size={15}/> Personal design studio</p><h1 className="page-title mt-2">Make it your own</h1><p className="muted mt-2">Choose a garment, connect your measurements and share the details the studio should consider.</p></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading ? <div className="panel p-8 text-center text-stone-500">Loading the design studio…</div> : <form onSubmit={submit} className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <div className="panel grid gap-4 p-5 sm:grid-cols-2"><div><label className="field-label" htmlFor="custom-product">Product</label><select id="custom-product" className="field" required value={form.productId} onChange={e=>setForm({...form,productId:e.target.value})}><option value="">Choose a design</option>{products.map(product=><option key={product._id} value={product._id}>{product.productName}</option>)}</select></div><div><label className="field-label" htmlFor="custom-measurements">Measurement profile</label><select id="custom-measurements" className="field" required value={form.measurementId} onChange={e=>setForm({...form,measurementId:e.target.value})}><option value="">Choose measurements</option>{measurements.map(profile=><option key={profile._id} value={profile._id}>{profile.profileName}</option>)}</select>{!measurements.length&&<p className="mt-1 text-xs text-amber-700">Save a measurement profile first.</p>}</div><div className="sm:col-span-2"><label className="field-label" htmlFor="custom-name">Design name</label><input id="custom-name" className="field" required maxLength="100" value={form.customizationName} onChange={e=>setForm({...form,customizationName:e.target.value})}/></div>
      <div className="sm:col-span-2"><div className="mb-3 flex items-center gap-2"><Palette size={17} className="text-plum-600"/><h2 className="font-semibold text-plum-900">Design choices</h2></div><div className="grid gap-3 sm:grid-cols-2">{fields.map(([type,label])=><div key={type}><label className="field-label" htmlFor={`choice-${type}`}>{label}</label><select id={`choice-${type}`} className="field" value={form.choices[type]?.componentId||""} onChange={e=>updateChoice(type,e.target.value)}><option value="">No preference</option>{(componentGroups[type]||[]).map(component=><option key={component._id} value={component._id}>{component.name}{component.additionalCost?` · +₹${component.additionalCost}`:""}</option>)}</select></div>)}</div>{!components.length&&<p className="mt-2 text-xs text-stone-500">The studio has not published choice options yet. Add your preferences below and the designer can confirm availability and cost.</p>}</div>
      <div className="sm:col-span-2"><label className="field-label" htmlFor="custom-notes">Fit or design notes</label><textarea id="custom-notes" className="field" rows="4" maxLength="1200" placeholder="Describe the shape, finish, or details you have in mind." value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/><p className="mt-1 text-xs text-stone-400">Final options and any added cost are confirmed by the studio before payment.</p></div><div className="sm:col-span-2"><button className="btn-primary" disabled={busy||!measurements.length}>{busy?"Sending to the studio…":"Submit design preferences"}</button></div></div>
      <aside className="panel h-fit space-y-4 p-5"><h2 className="font-display text-2xl text-plum-900">Your design board</h2><p className="muted">A written preference preview for your designer. This is not an AI or garment image preview.</p><div className="rounded-xl bg-plum-50 p-4"><p className="font-semibold text-plum-900">{selectedProduct?.productName||"Select a product"}</p><p className="mt-1 text-sm text-plum-700">{form.customizationName||"Name your design"}</p></div><div className="space-y-2 text-sm">{fields.map(([type,label])=>form.choices[type]?.name&&<div className="flex justify-between gap-3 border-b border-stone-100 pb-2" key={type}><span className="text-stone-500">{label}</span><span className="text-right font-medium text-plum-900">{form.choices[type].name}</span></div>)}</div><p className="flex items-start gap-2 text-xs leading-5 text-stone-500"><Ruler size={14} className="mt-0.5 shrink-0"/>The selected measurement profile is attached to this design request.</p></aside>
    </form>}
    <LocalTryOn designs={items} />
    <section className="panel p-5"><h2 className="font-display text-2xl text-plum-900">Your design requests</h2><div className="mt-4 space-y-3">{items.map(item=><CustomizationRequest key={item._id} item={item} onAdd={addCustomization}/>)}{!items.length&&<p className="text-sm text-stone-500">Your design requests will appear here.</p>}</div></section>
  </div>;
}

function CustomizationRequest({ item, onAdd }) {
  const [size, setSize] = useState("");
  const product = item.productId && typeof item.productId === "object" ? item.productId : null;
  return <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-100 p-4"><div><p className="font-semibold text-plum-900">{item.customizationName||product?.productName||"Custom design"}</p><p className="mt-1 text-xs text-stone-500">{product?.productName||"Studio review"}{item.createdAt?` · ${new Date(item.createdAt).toLocaleDateString()}`:""}</p></div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-plum-50 px-3 py-1 text-xs capitalize text-plum-800">{(item.status||"pending_review").replaceAll("_"," ")}</span>{product&&<><select className="field !w-32 !py-2" aria-label="Choose size for custom design" value={size} onChange={event=>setSize(event.target.value)}><option value="">Choose size</option>{(product.availableSizes||[]).map(value=><option key={value}>{value}</option>)}</select><button className="btn-secondary !py-2" onClick={()=>onAdd(item,size)}>Add to bag</button></>}</div></article>;
}
