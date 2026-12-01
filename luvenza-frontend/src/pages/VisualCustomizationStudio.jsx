import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Ruler, Sparkles, Plus, ShoppingBag, CheckCircle2, Undo2, Redo2, RotateCcw } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import GarmentPreview from '../components/GarmentPreview';
import VisualDesignOptions from '../components/VisualDesignOptions';
import MeasurementEditor from '../components/MeasurementEditor';
import { buildDesignChoices, persistedDesignOptions } from '../data/designOptions.mjs';
import './CustomizationStudio.css';

const unpack = response => response.data?.data ?? response.data;
const categoryForMeasurements = product => /trouser|bottom/.test(product?.category || '') ? 'bottoms' : /top|shirt|blouse/.test(product?.category || '') ? 'tops' : 'one-pieces';
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

export default function VisualCustomizationStudio() {
  const [params] = useSearchParams();
  const [products, setProducts] = useState([]), [measurements, setMeasurements] = useState([]), [components, setComponents] = useState([]), [items, setItems] = useState([]);
  const [form, setForm] = useState({ productId: params.get('productId') || '', measurementId: '', customizationName: 'My atelier design', choices: {}, notes: '' });
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [editorOpen, setEditorOpen] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [savedId, setSavedId] = useState('');
  const [editingId, setEditingId] = useState(params.get('customizationId') || '');
  const [schemas, setSchemas] = useState({});
  const [past, setPast] = useState([]), [future, setFuture] = useState([]), [view, setView] = useState('front');
  useEffect(() => {
    let active = true;
    Promise.all([api.get('/products?catalogue=storefront'), api.get('/measurements'), api.get('/design-components?available=true'), api.get('/customizations'), ...['dress', 'top', 'trousers', 'co-ord'].map(category => api.get(`/customizations/options?category=${category}`))])
      .then(([p, m, c, d, ...definitions]) => {
        if (!active) return;
        const catalogue = unpack(p).products || [];
        setSchemas(Object.fromEntries(['dress', 'top', 'trousers', 'co-ord'].map((category, index) => [category, unpack(definitions[index]).schema])));
        setProducts(catalogue); setMeasurements(unpack(m).measurements || []); setComponents(unpack(c).components || []); setItems(unpack(d).customizations || []);
        const saved = (unpack(d).customizations || []).find(item => item._id === params.get('customizationId'));
        setEditingId(saved?._id || '');
        const selected = catalogue.find(item => item._id === (saved?.productId?._id || form.productId)) || catalogue[0];
        setForm(current => ({ ...current, productId: selected?._id || '', measurementId: saved?.measurementId?._id || saved?.measurementId || '', customizationName: saved?.customizationName || current.customizationName, notes: saved?.designOptions?.notes || '', choices: saved?.designOptions || {} }));
      }).catch(reason => { if (active) setError(getErrorMessage(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const selectedProduct = products.find(product => product._id === form.productId);
  const selectedMeasurement = measurements.find(profile => String(profile._id) === String(form.measurementId));
  const schema = schemas[selectedProduct?.category || 'dress'];
  const designFields = schema?.fields || [];
  const options = useMemo(() => buildDesignChoices(components, selectedProduct, schema), [components, selectedProduct, schema]);
  const visibleOptions = useMemo(() => {
    const sleeve = form.choices.sleeve?.visual;
    if (!options.sleeveLength || !sleeve) return options;
    const allowed = sleeve === 'sleeveless' ? ['none'] : ['cap', 'short'].includes(sleeve) ? ['short'] : ['short', 'threequarter', 'full'];
    return { ...options, sleeveLength: options.sleeveLength.filter(item => allowed.includes(item.visual)) };
  }, [options, form.choices.sleeve?.visual]);
  const previewChoices = form.choices;
  useEffect(() => {
    if (!schema) return;
    setForm(current => ({ ...current, choices: Object.fromEntries(schema.fields.map(({ key }) => [key, options[key]?.find(option => option.name === current.choices[key]?.name) || options[key]?.find(option => option.visual === selectedProduct?.defaultDesign?.[key]?.visual) || options[key]?.[0]])) }));
  }, [options]);
  function chooseProduct(product) {
    setSavedId(''); setEditingId(''); setPast([]); setFuture([]);
    const next = buildDesignChoices(components, product, schemas[product.category || 'dress']);
    setForm(current => ({ ...current, productId: product._id, choices: Object.fromEntries((schemas[product.category || 'dress']?.fields || []).map(({ key }) => [key, next[key]?.find(option => option.visual === product.defaultDesign?.[key]?.visual) || next[key]?.[0]])) }));
  }
  function choose(key, choice) {
    setSavedId(''); setPast(current => [...current.slice(-19), form.choices]); setFuture([]);
    setForm(current => {
      const choices = { ...current.choices, [key]: choice };
      if (key === 'sleeve') choices.sleeveLength = options.sleeveLength?.find(item => item.visual === (choice.visual === 'sleeveless' ? 'none' : ['cap', 'short', 'puff', 'butterfly', 'flutter', 'ruffle'].includes(choice.visual) ? 'short' : choice.visual === 'threequarter' ? 'threequarter' : 'full'));
      if (key === 'sleeveLength' && choice.visual === 'none') choices.sleeve = options.sleeve?.find(item => item.visual === 'sleeveless');
      return { ...current, choices };
    });
  }
  function restore(direction) {
    const source = direction === 'undo' ? past : future;
    if (!source.length) return;
    const previous = source[source.length - 1];
    if (direction === 'undo') { setPast(source.slice(0, -1)); setFuture(current => [...current, form.choices]); }
    else { setFuture(source.slice(0, -1)); setPast(current => [...current, form.choices]); }
    setForm(current => ({ ...current, choices: previous })); setSavedId('');
  }
  function measurementSaved(profile) {
    setSavedId('');
    setMeasurements(current => [...current.filter(item => item._id !== profile._id), profile]);
    setForm(current => ({ ...current, measurementId: profile._id }));
    setEditorOpen(false); setNotice('Your measurement profile is saved and attached to this design.');
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!selectedMeasurement?.measurements?.unit) {
      setError('This profile has no confirmed unit. Open the measurement editor, choose Saved profile, and confirm whether the existing values are centimetres or inches.');
      setEditorOpen(true);
      return;
    }
    setBusy(true); setError(''); setNotice(''); setSavedId('');
    const choices = { ...form.choices };
    try {
      const payload = { measurementId: form.measurementId, customizationName: form.customizationName.trim(), designOptions: persistedDesignOptions(choices, form.notes) };
      const saved = unpack(await (editingId ? api.put(`/customizations/${editingId}`, payload) : api.post('/customizations', { ...payload, productId: form.productId }))).customization;
      if (saved?._id) setSavedId(saved._id);
      setItems(unpack(await api.get('/customizations')).customizations || []);
      setNotice('Your design is saved. The studio will confirm your choices and final price before payment.');
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function addToBag(item, selectedSize) {
    setError(''); setNotice('');
    if (!selectedSize || !item.productId?._id) { setError('Choose an available size before adding this design to your bag.'); return; }
    try { await api.post('/cart', { productId: item.productId._id, customizationId: item._id, quantity: 1, selectedSize }); setNotice('Your personalized piece was added to your shopping bag.'); }
    catch (reason) { setError(getErrorMessage(reason)); }
  }
  return <div className="visual-studio">
    <div className="studio-intro"><div><p className="studio-eyebrow"><Sparkles size={13}/> THE PERSONAL ATELIER</p><h1>Your style. Your signature.</h1><p className="studio-intro-copy">Choose your details and see your garment update as you design.</p></div><Link to="/app/try-on" className="studio-text-link">View saved designs <ArrowRight size={15}/></Link></div>
    <div className="studio-process" aria-label="Design steps"><span><b>01</b> Choose your piece</span><i/><span><b>02</b> Make it yours</span><i/><span><b>03</b> Find your fit</span></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 size={18} className="shrink-0"/>{notice}</p>}
    {savedId && <Link to={`/app/try-on?customizationId=${savedId}`} className="btn-primary mb-4">View saved design <ArrowRight size={15}/></Link>}
    {loading ? <div className="panel p-10 text-center text-stone-500">Opening your atelier...</div> : !products.length ? <div className="panel p-10 text-center"><h2 className="font-display text-2xl">The collection is being prepared.</h2><p className="muted mt-2">Published garments will appear here when the studio makes them available.</p></div> : <>
      <section aria-labelledby="silhouette-title" className="studio-silhouette-section"><div className="studio-section-title"><h2 id="silhouette-title">Start with a silhouette</h2><Link to="/app/shop">View the collection <ArrowRight size={14}/></Link></div><div className="studio-products">{products.map(product => <button type="button" key={product._id} aria-pressed={form.productId === product._id} className={`studio-product ${form.productId === product._id ? 'is-selected' : ''}`} onClick={() => chooseProduct(product)}>{product.image ? <img src={product.image} alt={product.imageAlt || product.productName}/> : <span className="studio-product-fallback"><GarmentPreview category={product.category || 'dress'} miniature/></span>}<span><strong>{product.productName}</strong><small>{product.category || 'Made to measure'}</small></span>{form.productId === product._id && <Check size={15}/>}</button>)}</div></section>
      {editorOpen && <section className="studio-measurement-panel" aria-label="Create measurement profile"><div className="studio-section-title"><h2>Find your fit</h2><button type="button" className="studio-text-link" onClick={() => setEditorOpen(false)}>Back to my design</button></div><MeasurementEditor embedded profiles={measurements} onSaved={measurementSaved} category={categoryForMeasurements(selectedProduct)}/></section>}
      <form onSubmit={submit} className="studio-design-layout">
        <div className="studio-controls">
          <section className="studio-option-panel"><div className="studio-section-title"><h2>Made in the details</h2><span className="studio-small-note">Select to preview</span></div><div className="studio-history-controls"><button type="button" disabled={!past.length} onClick={() => restore('undo')}><Undo2 size={15}/> Undo</button><button type="button" disabled={!future.length} onClick={() => restore('redo')}><Redo2 size={15}/> Redo</button><button type="button" onClick={() => { setPast(current => [...current.slice(-19), form.choices]); setFuture([]); setForm(current => ({ ...current, choices: Object.fromEntries(designFields.map(({ key }) => [key, options[key]?.[0]])) })); }}><RotateCcw size={15}/> Reset</button></div><VisualDesignOptions fields={designFields} options={visibleOptions} choices={form.choices} category={selectedProduct?.category} onChange={choose}/><p className="studio-preference-note">Photography shows the original garment. Your designer confirms fabric availability, construction and the final price.</p></section>
          <section className="studio-option-panel"><div className="studio-section-title"><h2>Make it a perfect fit</h2><Ruler size={20} className="text-plum-600"/></div><label htmlFor="custom-measurements" className="field-label">Your saved measurement profile</label><select id="custom-measurements" className="field" required value={form.measurementId} onChange={event => { setSavedId(''); setForm(current => ({ ...current, measurementId: event.target.value })); }}><option value="">Choose your measurements</option>{measurements.map(profile => <option value={profile._id} key={profile._id}>{profile.profileName}{profile.measurements?.unit ? '' : ' · unit needs confirmation'}</option>)}</select>{selectedMeasurement && !selectedMeasurement.measurements?.unit && <p role="alert" className="mt-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">This historical profile’s unit is unknown. Confirm it in the measurement editor before saving this design or applying its values.</p>}<button type="button" onClick={() => { setEditorOpen(true); window.setTimeout(() => document.querySelector('.studio-measurement-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }} className="studio-add-measurements"><Plus size={15}/> Standard size or custom measurements</button><p className="studio-small-note mt-2">Start from an editable size chart, measure your own fit, or reuse a saved profile.</p></section>
        <section className="studio-option-panel"><h2 className="font-display text-2xl text-plum-900">A personal note</h2><label htmlFor="custom-name" className="field-label mt-5">Name your design</label><input id="custom-name" required maxLength="100" className="field" value={form.customizationName} onChange={event => { setSavedId(''); setForm(current => ({ ...current, customizationName: event.target.value })); }}/><label htmlFor="custom-notes" className="field-label mt-4">Anything else your designer should know?</label><textarea id="custom-notes" rows="3" maxLength="1200" className="field" placeholder="A favourite detail, an occasion, or the fit you have in mind..." value={form.notes} onChange={event => { setSavedId(''); setForm(current => ({ ...current, notes: event.target.value })); }}/><button className="btn-primary mt-5 w-full !py-3.5" disabled={busy || !form.measurementId || !form.productId || !selectedMeasurement?.measurements?.unit}>{busy ? 'Saving your design...' : 'Save my design'}<ArrowRight size={16}/></button>{(!form.measurementId || !selectedMeasurement?.measurements?.unit) && <p className="studio-small-note mt-2 text-center">Choose or save a measurement profile with a confirmed unit to continue.</p>}</section>
        </div>
        <aside className="studio-preview-column"><div className="studio-preview-card"><div className="studio-preview-top"><span>LIVE GARMENT PREVIEW</span><span className="studio-live-dot">Updates instantly</span></div><div className="studio-view-controls" role="group" aria-label="Garment view"><button type="button" aria-pressed={view === 'front'} onClick={() => setView('front')}>Front</button><button type="button" aria-pressed={view === 'back'} onClick={() => setView('back')}>Back</button></div><div className="studio-garment-stage"><GarmentPreview category={selectedProduct?.category || 'dress'} choices={previewChoices} measurements={selectedMeasurement?.measurements || {}} size={selectedMeasurement?.size || ''} view={view}/></div><div className="studio-preview-caption"><h2>{selectedProduct?.productName}</h2><p>Changes update as you design</p><small>Illustrative design preview. Final fabric and construction may vary.</small></div><div className="studio-design-summary">{designFields.map(({ key, title }) => previewChoices[key] && <div key={key}><span>{title}</span><strong>{previewChoices[key].name}</strong></div>)}</div><div className="studio-price"><span>Garment base price</span><strong>{selectedProduct?.pricing ? money(selectedProduct.pricing.newPrice) : 'Select a piece'}</strong></div><p className="studio-small-note px-5 pb-5">Customization costs are confirmed after studio review.</p></div><div className="studio-preview-help"><Sparkles size={18}/><p>Want to reopen this look?<br/>{savedId ? <Link to={`/app/try-on?customizationId=${savedId}`}>Open saved design <ArrowRight size={13}/></Link> : <span>Save your design to return to this preview.</span>}</p></div></aside>
      </form>
    </>}
    <section className="studio-saved-designs"><div className="studio-section-title"><div><p className="studio-eyebrow">YOUR PERSONAL COLLECTION</p><h2>Designs in the making</h2></div><span className="studio-small-note">{items.length} saved {items.length === 1 ? 'design' : 'designs'}</span></div><div className="studio-request-grid">{items.map(item => <DesignRequest key={item._id} item={item} onAdd={addToBag}/>)}{!items.length && <div className="studio-empty-design"><Sparkles size={22}/><p>Your first design starts here.</p><span>Save your preferences and we’ll keep your pieces together.</span></div>}</div></section>
  </div>;
}

function DesignRequest({ item, onAdd }) {
  const [size, setSize] = useState('');
  const product = typeof item.productId === 'object' ? item.productId : null;
  const choices = item.designOptions || {};
  return <article className="studio-request"><div className="studio-request-art"><GarmentPreview category={product?.category || 'dress'} choices={choices} miniature/></div><div className="studio-request-body"><span className="studio-request-status">{(item.status || 'pending_review').replaceAll('_', ' ')}</span><h3>{item.customizationName}</h3><p>{product?.productName || 'Custom garment'}</p><div className="studio-request-detail">{['fabric', 'color', 'neck', 'sleeve', 'pattern', 'embellishment', 'buttons', 'length', 'silhouette'].map(key => choices[key]?.name).filter(Boolean).join(' · ')}</div><Link to={`/app/try-on?customizationId=${item._id}`} className="studio-text-link">View saved design <ArrowRight size={13}/></Link>{product && <div className="studio-request-bag"><select aria-label={`Size for ${item.customizationName}`} className="field" value={size} onChange={event => setSize(event.target.value)}><option value="">Choose size</option>{(product.availableSizes || []).map(value => <option key={value}>{value}</option>)}</select><button type="button" className="btn-secondary" onClick={() => onAdd(item, size)}><ShoppingBag size={14}/> Add to bag</button></div>}</div></article>;
}
