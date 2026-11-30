import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Download, ImagePlus, LoaderCircle, Shirt, Sparkles, Upload, X } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { catalogueImageUrl, photoError } from "../data/tryOnAssets.mjs";
import { renderGarmentPhoto } from "../data/renderGarmentPhoto.mjs";
import GarmentPreview from "./GarmentPreview";

const categories = [
  ["tops", "Tops", "Blouses, shirts & tees"],
  ["bottoms", "Bottoms", "Trousers & skirts"],
  ["one-pieces", "One-pieces", "Dresses & jumpsuits"]
];
const categoryForDesign = product => {
  if (['tops', 'bottoms', 'one-pieces'].includes(product?.tryOnCategory)) return product.tryOnCategory;
  const category = String(product?.category || '');
  return /trouser|bottom|skirt|pant/i.test(category) ? 'bottoms' : /dress|gown|jumpsuit|one-piece/i.test(category) ? 'one-pieces' : 'tops';
};
function usePhotoUrl(file) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const next = URL.createObjectURL(file); setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
function PhotoUpload({ title, label, file, preview, onFile, disabled, compact = false }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return <div>
    <p className="mb-3 text-sm font-semibold text-plum-900">{title}</p>
    <div onDragOver={event => { event.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)} onDrop={event => { event.preventDefault(); setOver(false); if (!disabled && event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]); }}
      className={"relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed transition " + (compact ? "min-h-44 " : "min-h-72 ") + (over ? "border-plum-700 bg-plum-100" : "border-plum-300 bg-plum-50/40")}>
      {preview ? <img src={preview} alt={title === "1. Your photo" ? "Your uploaded person photo" : "Your custom garment photo"} className={"w-full object-contain p-3 " + (compact ? "h-48" : "h-72")}/> : <div className="px-6 py-7 text-center"><ImagePlus size={30} strokeWidth={1.4} className="mx-auto text-plum-500"/><p className="mt-4 text-sm font-medium text-plum-900">{label}</p><p className="mt-2 text-xs leading-5 text-stone-600">Drop a photo here, or choose a file<br/>JPEG, PNG or WebP, up to 5 MB</p></div>}
      <input ref={input} aria-label={title === "1. Your photo" ? "Your photo" : "Custom garment photo"} type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} className="sr-only" onChange={event => { if (event.target.files[0]) onFile(event.target.files[0]); event.target.value = ""; }}/>
      <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="btn-secondary mb-5 mt-1 !py-2 text-xs"><Upload size={14}/>{file ? "Change photo" : "Choose photo"}</button>
      {file && <button type="button" aria-label={"Remove " + title} disabled={disabled} onClick={() => onFile(null)} className="absolute right-3 top-3 rounded-full bg-white p-2 text-plum-800 shadow-sm"><X size={15}/></button>}
    </div>
  </div>;
}
function CategoryShape({ category }) {
  if (category === "bottoms") return <svg viewBox="0 0 60 64" className="h-12 w-12" aria-hidden="true"><path d="M14 6h32l4 50-16 2-4-32-4 32-16-2z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.5"/><path d="M14 12h32M30 6v15" fill="none" stroke="currentColor"/></svg>;
  if (category === "one-pieces") return <svg viewBox="0 0 60 64" className="h-12 w-12" aria-hidden="true"><path d="m20 5 10 5 10-5 5 15-7 7 13 31H9l13-31-7-7z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.5"/><path d="M22 27h16" stroke="currentColor"/></svg>;
  return <Shirt size={42} strokeWidth={1.2}/>;
}
export default function LocalTryOn({ designs = [], products = [], initialProductId = "", initialCustomizationId = "" }) {
  const [available, setAvailable] = useState(null);
  const [running, setRunning] = useState(false);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [selectedDesign, setSelectedDesign] = useState(initialCustomizationId);
  const [selectedProduct, setSelectedProduct] = useState(initialProductId);
  const [person, setPerson] = useState(null);
  const [garment, setGarment] = useState(null);
  const [garmentSource, setGarmentSource] = useState('design');
  const [renderedGarment, setRenderedGarment] = useState(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState('');
  const [category, setCategory] = useState("tops");
  const [history, setHistory] = useState([]);
  const [remaining, setRemaining] = useState(3);
  const [historyLoading, setHistoryLoading] = useState(false);
  const active = useRef(null);
  const submitting = useRef(false);
  const historyRequest = useRef(0);
  const mounted = useRef(true);
  const renderRef = useRef(null);
  const personUrl = usePhotoUrl(person);
  const garmentUrl = usePhotoUrl(garment);
  const designId = designs.some(item => String(item._id) === selectedDesign) ? selectedDesign : designs[0]?._id || "";
  const activeDesign = designs.find(item => String(item._id) === designId);
  const designProduct = typeof activeDesign?.productId === 'object' ? activeDesign.productId : products.find(item => String(item._id) === String(activeDesign?.productId));
  const designCategory = categoryForDesign(designProduct);
  const selected = products.find(item => String(item._id) === selectedProduct);
  const catalogueUrl = catalogueImageUrl(selected?.tryOnImage, window.location.origin);
  const shownGarment = garmentSource === 'manual' ? garmentUrl : garmentSource === 'catalogue' ? catalogueUrl : renderedGarment?.url;
  useEffect(() => {
    if (!activeDesign) { setRenderedGarment(null); return; }
    let disposed = false, url;
    setRendering(true); setRenderError(''); setRenderedGarment(null);
    Promise.resolve().then(() => renderGarmentPhoto(renderRef.current?.querySelector('svg'))).then(file => {
      if (disposed) return;
      url = URL.createObjectURL(file);
      setRenderedGarment({ file, url });
    }).catch(reason => { if (!disposed) setRenderError(reason.message || 'The design could not be rendered.'); })
      .finally(() => { if (!disposed) setRendering(false); });
    return () => { disposed = true; if (url) URL.revokeObjectURL(url); };
  }, [activeDesign]);
  useEffect(() => { if (activeDesign && garmentSource === 'design') setCategory(designCategory); }, [designId, designCategory, garmentSource]);
  useEffect(() => {
    if (initialProductId) {
      const product = products.find(item => String(item._id) === initialProductId);
      if (product?.tryOnCategory) setCategory(product.tryOnCategory);
    }
  }, [initialProductId, products]);
  async function loadHistory(id) {
    const sequence = ++historyRequest.current;
    if (!id) { setHistory([]); setRemaining(3); return; }
    setHistoryLoading(true);
    try {
      const { data } = await api.get("/tryon/history/" + id);
      if (!mounted.current || sequence !== historyRequest.current) return;
      setHistory(data.data.previews || []);
      setRemaining(Math.max(0, data.data.maxGenerations - data.data.generationCount));
    } finally { if (mounted.current && sequence === historyRequest.current) setHistoryLoading(false); }
  }
  useEffect(() => {
    setPreview(""); setHistory([]); setError("");
    loadHistory(designId).catch(reason => { if (mounted.current) setError(getErrorMessage(reason)); });
  }, [designId]);
  useEffect(() => {
    mounted.current = true;
    const status = new AbortController();
    api.get("/tryon/status", { signal: status.signal }).then(({ data }) => setAvailable(data.available === true)).catch(reason => {
      if (!status.signal.aborted) { setAvailable(false); setError(getErrorMessage(reason)); }
    });
    return () => { mounted.current = false; status.abort(); active.current?.abort(); historyRequest.current++; };
  }, []);
  function choosePhoto(file, kind) {
    if (running) return;
    const issue = file ? photoError(file) : "";
    if (issue) { setError(issue); return; }
    setError(""); setPreview("");
    if (kind === "person") setPerson(file);
    else { setGarment(file); setGarmentSource(file ? 'manual' : 'design'); }
  }
  function chooseProduct(product) {
    if (running) return;
    setSelectedProduct(String(product._id)); setGarment(null); setGarmentSource('catalogue'); setError(""); setPreview("");
    if (product.tryOnCategory) setCategory(product.tryOnCategory);
  }
  async function generate(event) {
    event.preventDefault(); if (submitting.current || running) return;
    setError("");
    if (!designId) { setError("Create a saved design before generating a preview."); return; }
    if (photoError(person)) { setError(photoError(person)); return; }
    if (!shownGarment) { setError("The saved design image is still rendering. If it fails, use the optional garment photo fallback."); return; }
    const request = new AbortController(); active.current = request; submitting.current = true; setRunning(true); setPreview("");
    try {
      let garmentFile = garmentSource === 'design' ? renderedGarment?.file : garmentSource === 'manual' ? garment : null;
      if (!garmentFile && garmentSource === 'catalogue') {
        const photo = await fetch(catalogueUrl, { signal: request.signal });
        if (!photo.ok) throw new Error("The garment photo could not load. Choose another photo.");
        const blob = await photo.blob();
        garmentFile = new File([blob], "catalogue-garment." + (blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg"), { type: blob.type });
      }
      if (photoError(garmentFile)) throw new Error(photoError(garmentFile));
      const form = new FormData();
      form.set("customizationId", designId); form.set("category", category);
      form.set("previewImage", person); form.set("garmentImage", garmentFile);
      const { data } = await api.post("/tryon/generate", form, { headers: { "Content-Type": "multipart/form-data" }, signal: request.signal, timeout: 46 * 60 * 1000 });
      if (!request.signal.aborted) { setPreview(data.data.preview.previewImage); await loadHistory(designId); }
    } catch (reason) { if (!request.signal.aborted && mounted.current) setError(getErrorMessage(reason)); }
    finally { submitting.current = false; active.current = null; if (!request.signal.aborted && mounted.current) setRunning(false); }
  }
  return <section aria-labelledby="tryon-title" className="space-y-7">
    {activeDesign && <div ref={renderRef} aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}><GarmentPreview category={designProduct?.category || (designCategory === 'bottoms' ? 'trousers' : designCategory === 'one-pieces' ? 'dress' : 'top')} choices={activeDesign.designOptions || {}} inference/></div>}
    <div className="rounded-2xl border border-plum-200 bg-white px-5 py-4 sm:flex sm:items-center sm:justify-between sm:gap-4"><div className="flex items-center gap-3"><Sparkles size={21} className="text-plum-600"/><div><h2 id="tryon-title" className="text-sm font-semibold text-plum-900">A personal preview, processed locally</h2><p className="mt-1 text-xs leading-5 text-stone-600">AI previews are illustrative. Final colour, drape and fit may vary.</p></div></div><span className="mt-3 inline-flex items-center gap-2 rounded-full bg-plum-50 px-3 py-1.5 text-xs font-medium text-plum-800 sm:mt-0"><span className={"h-2 w-2 rounded-full " + (available ? "bg-emerald-600" : "bg-stone-400")}/>{available === null ? "Checking local model" : available ? "Local model ready" : "Local model unavailable"}</span></div>
    <form onSubmit={generate} aria-busy={running}>
      <fieldset disabled={running} className="grid gap-6 xl:grid-cols-[.8fr_1.35fr]">
        <div className="panel p-5 sm:p-6">
          <PhotoUpload title="1. Your photo" label="A clear photo of you" file={person} preview={personUrl} onFile={file => choosePhoto(file, "person")} disabled={running}/>
          <p className="mt-3 text-xs leading-5 text-stone-600">Face the camera in a naturally lit, full-length photo. Wear fitted clothing and keep your arms slightly away from your body. Use a photo you have permission to process.</p>
          <div className="mt-6 border-t border-plum-100 pt-5"><label className="field-label" htmlFor="tryon-design">Your saved design</label><select id="tryon-design" name="customizationId" className="field" required value={designId} onChange={event => { setSelectedDesign(event.target.value); setGarmentSource('design'); setGarment(null); }}><option value="" disabled>Choose a saved design</option>{designs.map(item => <option key={item._id} value={item._id}>{item.customizationName || "Custom design"}</option>)}</select>{!designs.length ? <p className="mt-2 text-xs leading-5 text-stone-600">You need a saved design to keep your preview. <Link className="font-semibold text-plum-700 underline" to="/app/customizations">Create one in the atelier.</Link></p> : <p className="mt-2 text-xs text-stone-600">{remaining} of 3 previews remaining for this design.</p>}</div>
        </div>
        <div className="panel p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-plum-900">2. Your garment, from your saved design</h3><p className="mt-2 text-xs leading-5 text-stone-600">We prepare a flat-lay image from your saved choices. Upload only your own photo to try it on.</p></div></div>
          {activeDesign && <div className={`rounded-xl border p-3 sm:flex sm:gap-4 ${garmentSource === 'design' ? 'border-plum-700 bg-plum-50/50' : 'border-plum-200 bg-white'}`}>
            <div className="flex h-64 shrink-0 items-center justify-center rounded-lg bg-[#f3eee7] sm:h-72 sm:w-56">{renderedGarment?.url ? <img src={renderedGarment.url} alt="Automatically rendered garment from your saved customization" className="h-full w-full rounded-lg object-contain"/> : <span role="status" className="px-4 text-center text-xs text-plum-700">{rendering ? 'Rendering your garment...' : 'Design image unavailable'}</span>}</div>
            <div className="mt-4 flex flex-col justify-center sm:mt-0"><p className="font-display text-xl text-plum-950">{activeDesign.customizationName}</p><p className="mt-2 text-xs leading-5 text-stone-600">{['fabric', 'color', 'neck', 'sleeve', 'pattern', 'embellishment', 'length'].map(key => activeDesign.designOptions?.[key]?.name).filter(Boolean).join(' · ')}</p><p className="mt-3 text-xs leading-5 text-stone-600">This high-resolution PNG uses your saved colour and silhouette choices on a plain background. It is an illustrative flat-lay rendering; the AI may not reproduce fine texture or detailing exactly.</p><button type="button" disabled={!renderedGarment?.file || running} onClick={() => { setGarmentSource('design'); setGarment(null); setCategory(designCategory); }} className="btn-secondary mt-4 self-start">{garmentSource === 'design' ? 'Using my saved design' : 'Use my saved design'}</button></div>
          </div>}
          {renderError && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{renderError} Use a complete garment photo from the advanced options below.</p>}
          <details className="mt-5 rounded-xl border border-plum-100 p-4"><summary className="cursor-pointer text-sm font-medium text-plum-800">Advanced: use a catalogue garment instead</summary><p className="mt-2 text-xs text-stone-600">This previews the catalogue photo rather than your saved colour or finishing choices.</p><div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">{products.map(product => {
            const eligible = !!catalogueImageUrl(product.tryOnImage, window.location.origin);
            const chosen = garmentSource === 'catalogue' && String(product._id) === selectedProduct;
            return <button type="button" key={product._id} onClick={() => chooseProduct(product)} aria-pressed={chosen} aria-label={"Choose " + product.productName} className={"relative overflow-hidden rounded-xl border text-left transition " + (chosen ? "border-plum-700 ring-2 ring-plum-200" : "border-plum-100 hover:border-plum-400")}><img src={product.tryOnImage || product.image} alt={product.imageAlt || product.productName} className="aspect-[3/4] w-full bg-stone-50 object-cover" loading="lazy"/>{chosen && <span className="absolute right-1.5 top-1.5 rounded-full bg-plum-700 p-1 text-white"><Check size={12}/></span>}<div className="p-2"><p className="line-clamp-2 text-[11px] font-medium leading-4 text-plum-900">{product.productName}</p><p className={"mt-1 text-[10px] " + (eligible ? "text-emerald-800" : "text-stone-500")}>{eligible ? "Try-on ready" : "Custom photo needed"}</p></div></button>;
          })}</div>
          {!products.length && <p className="mt-3 rounded-xl bg-stone-50 p-4 text-xs text-stone-600">Catalogue photos are not available.</p>}
          {garmentSource === 'catalogue' && selected && !catalogueUrl && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">This editorial photo is unsuitable for direct try-on. Use your saved design or upload a complete garment photo.</p>}</details>
          <details className="mt-3 rounded-xl border border-plum-100 p-4" open={!!garment}><summary className="cursor-pointer text-sm font-medium text-plum-800">Advanced: upload a garment photo</summary><div className="mt-4"><PhotoUpload title="Custom garment" label="A full-front flat-lay garment photo" file={garment} preview={garmentUrl} onFile={file => choosePhoto(file, "garment")} disabled={running} compact/><p className="mt-3 text-xs leading-5 text-stone-600">Use the complete garment on a plain background. This replaces the automatically rendered design image for this preview.</p></div></details>
          {shownGarment && garmentSource !== 'design' && <div className="mt-4 flex items-center gap-4 rounded-xl bg-stone-50 p-3"><img src={shownGarment} alt="Selected garment for try-on" className="h-20 w-16 rounded-lg bg-white object-contain"/><div><p className="text-xs font-semibold text-plum-900">Selected garment</p><p className="mt-1 text-xs text-stone-600">{garmentSource === 'manual' ? garment?.name : selected?.productName}</p></div></div>}
          <div className="mt-6"><p className="mb-3 text-sm font-semibold text-plum-900">3. Garment category {garmentSource === 'design' && <span className="text-xs font-normal text-stone-500">(from saved product)</span>}</p><div className="grid grid-cols-3 gap-2">{categories.map(([value, label, detail]) => <button type="button" key={value} disabled={garmentSource === 'design'} aria-pressed={category === value} onClick={() => { setCategory(value); if (selected?.tryOnCategory && selected.tryOnCategory !== value) setSelectedProduct(""); }} className={"flex flex-col items-center rounded-xl border px-2 py-3 text-plum-700 transition disabled:cursor-default " + (category === value ? "border-plum-700 bg-plum-50 ring-1 ring-plum-200" : "border-plum-100 hover:bg-plum-50/40")}><CategoryShape category={value}/><span className="mt-2 text-xs font-semibold">{label}</span><span className="mt-1 hidden text-[10px] text-stone-600 sm:block">{detail}</span></button>)}</div></div>
        </div>
      </fieldset>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-plum-900 p-5 text-white sm:p-6"><div><p className="text-sm font-semibold">{running ? "Your preview is being created" : "Ready to picture the look?"}</p><p className="mt-2 max-w-xl text-xs leading-5 text-plum-100">Generation can take several minutes. Keep this page open. Your original photos are temporary; successful previews are saved to your design.</p></div><button disabled={running || !available || !designId || remaining === 0 || !person || !shownGarment} className="inline-flex items-center justify-center gap-2 rounded-full bg-ivory px-6 py-3 text-sm font-semibold text-plum-900 disabled:opacity-60">{running ? <><LoaderCircle size={17} className="animate-spin"/> Generating preview...</> : <>Generate Try-On <ArrowRight size={17}/></>}</button></div>
      {running && <p role="status" aria-live="polite" className="mt-4 rounded-xl bg-plum-50 p-4 text-sm text-plum-800">Processing your photos locally. This can take several minutes. Please keep this page open and avoid submitting again.</p>}
    </form>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800">{error}<p className="mt-1 text-xs">Check your selections and use Generate Try-On to retry. Failed generations do not use your saved-preview allowance.</p></div>}
    {preview && <section className="panel p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-plum-600">The reveal</p><h3 className="mt-2 font-display text-3xl text-plum-950">A new way to see it.</h3></div><a href={preview} download="luvenza-try-on.jpg" className="btn-secondary"><Download size={16}/> Download preview</a></div><div className="mt-5 grid gap-4 sm:grid-cols-2">{[[personUrl, "Your original photo"], [preview, "Generated virtual try-on for your saved design"]].map(([src, label]) => <figure key={label}><img src={src} alt={label} className="h-[440px] w-full rounded-xl bg-stone-50 object-contain"/><figcaption className="mt-2 text-xs text-stone-600">{label.startsWith("Generated") ? "AI-generated preview saved to your design" : "Your original photo"}</figcaption></figure>)}</div></section>}
    {designId && <section className="border-t border-plum-200 pt-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-plum-600">Your fitting room archive</p><h3 className="mt-2 font-display text-3xl text-plum-950">Saved previews</h3></div><button type="button" className="btn-secondary" disabled={running || historyLoading} onClick={() => loadHistory(designId).catch(reason => setError(getErrorMessage(reason)))}>{historyLoading ? "Loading history..." : "Refresh history"}</button></div>{history.length > 0 ? <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{history.map((item, index) => <figure key={item._id || index} className="panel overflow-hidden"><img className="aspect-[3/4] w-full bg-stone-50 object-contain" src={item.previewImage} alt={"Saved virtual try-on " + (index + 1)}/><figcaption className="flex items-center justify-between gap-2 p-4 text-xs text-stone-600"><span>{new Date(item.generatedAt).toLocaleString()}</span><a className="rounded-full p-2 text-plum-700 hover:bg-plum-50" href={item.previewImage} download={"luvenza-saved-preview-" + (index + 1) + ".jpg"} aria-label={"Download saved preview " + (index + 1)}><Download size={16}/></a></figcaption></figure>)}</div> : <p className="mt-5 rounded-xl border border-dashed border-plum-200 p-6 text-sm text-stone-600">{historyLoading ? "Loading your saved previews..." : "Your generated previews will appear here. No saved previews for this design yet."}</p>}</section>}
  </section>;
}
