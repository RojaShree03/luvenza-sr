import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Ruler, Sparkles, Plus, ShoppingBag, CheckCircle2 } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import GarmentPreview from '../components/GarmentPreview';
import VisualDesignOptions from '../components/VisualDesignOptions';
import MeasurementEditor from '../components/MeasurementEditor';
import { buildDesignChoices, designFields, persistedDesignOptions } from '../data/designOptions.mjs';
import './CustomizationStudio.css';

const unpack = response => response.data?.data ?? response.data;
const categoryForMeasurements = product => /trouser|bottom/.test(product?.category || '') ? 'bottoms' : /top|shirt|blouse/.test(product?.category || '') ? 'tops' : 'one-pieces';
const silhouettesFor = category => category === 'bottoms' ? ['fitted', 'straight', 'relaxed', 'flared'] : category === 'tops' ? ['fitted', 'relaxed', 'straight'] : ['fitted', 'relaxed', 'A-line', 'straight', 'flared'];
const defaultSilhouette = category => category === 'bottoms' ? 'straight' : category === 'tops' ? 'relaxed' : 'A-line';
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

export default function VisualCustomizationStudio() {
  const [params] = useSearchParams();
  const [products, setProducts] = useState([]), [measurements, setMeasurements] = useState([]), [components, setComponents] = useState([]), [items, setItems] = useState([]);
  const [form, setForm] = useState({ productId: params.get('productId') || '', measurementId: '', customizationName: 'My atelier design', choices: {}, notes: '' });
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [editorOpen, setEditorOpen] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [savedId, setSavedId] = useState('');
  const [silhouette, setSilhouette] = useState('A-line');
  useEffect(() => {
    let active = true;
    Promise.all([api.get('/products?catalogue=storefront'), api.get('/measurements'), api.get('/design-components?available=true'), api.get('/customizations')])
      .then(([p, m, c, d]) => {
        if (!active) return;
        const catalogue = unpack(p).products || [];
        setProducts(catalogue); setMeasurements(unpack(m).measurements || []); setComponents(unpack(c).components || []); setItems(unpack(d).customizations || []);
        const selected = catalogue.find(item => item._id === form.productId) || catalogue[0];
        setSilhouette(defaultSilhouette(categoryForMeasurements(selected)));
        setForm(current => ({ ...current, productId: selected?._id || '' }));
      }).catch(reason => { if (active) setError(getErrorMessage(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const selectedProduct = products.find(product => product._id === form.productId);
  const selectedMeasurement = measurements.find(profile => String(profile._id) === String(form.measurementId));
  const options = useMemo(() => buildDesignChoices(components, selectedProduct), [components, selectedProduct]);
  const silhouetteChoices = silhouettesFor(categoryForMeasurements(selectedProduct));
  const silhouetteChoice = silhouetteChoices.find(name => name.toLowerCase() === silhouette.toLowerCase()) || silhouetteChoices[0];
  const previewChoices = useMemo(() => ({ ...form.choices, silhouette: { name: silhouetteChoice, visual: silhouetteChoice.toLowerCase().replace(/[^a-z]/g, '') } }), [form.choices, silhouetteChoice]);
  useEffect(() => {
    setForm(current => ({ ...current, choices: Object.fromEntries(designFields.map(({ key }) => [key, options[key]?.find(option => option.name === current.choices[key]?.name) || options[key]?.[0]])) }));
  }, [options]);
  function chooseProduct(product) {
    setSavedId('');
    setSilhouette(defaultSilhouette(categoryForMeasurements(product)));
    const next = buildDesignChoices(components, product);
    setForm(current => ({ ...current, productId: product._id, choices: Object.fromEntries(designFields.map(({ key }) => [key, next[key]?.[0]])) }));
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
    setBusy(true); setError(''); setNotice(''); setSavedId('');
    const choices = { ...form.choices };
    if (/trouser|bottom/.test(selectedProduct?.category || '')) { delete choices.neck; delete choices.sleeve; }
    try {
      choices.silhouette = { name: silhouetteChoice, visual: silhouetteChoice.toLowerCase().replace(/[^a-z]/g, '') };
      const saved = unpack(await api.post('/customizations', { productId: form.productId, measurementId: form.measurementId, customizationName: form.customizationName.trim(), designOptions: persistedDesignOptions(choices, form.notes) })).customization;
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
          <section className="studio-option-panel"><div className="studio-section-title"><h2>Made in the details</h2><span className="studio-small-note">Select to preview</span></div><VisualDesignOptions options={options} choices={form.choices} category={selectedProduct?.category} onChange={(key, choice) => { setSavedId(''); setForm(current => ({ ...current, choices: { ...current.choices, [key]: choice } })); }}/><label htmlFor="garment-silhouette" className="field-label mt-4">Garment silhouette</label><select id="garment-silhouette" className="field" value={silhouetteChoice} onChange={event => { setSavedId(''); setSilhouette(event.target.value); }}>{silhouetteChoices.map(value => <option key={value} value={value}>{value === 'aline' ? 'A-line' : value.charAt(0).toUpperCase() + value.slice(1)}</option>)}</select><p className="studio-preference-note">Photography shows the original garment colour. These swatches and finishing details are unconfirmed design preferences; your designer confirms material availability and the final result.</p></section>
          <section className="studio-option-panel"><div className="studio-section-title"><h2>Make it a perfect fit</h2><Ruler size={20} className="text-plum-600"/></div><label htmlFor="custom-measurements" className="field-label">Your saved measurement profile</label><select id="custom-measurements" className="field" required value={form.measurementId} onChange={event => { setSavedId(''); setForm(current => ({ ...current, measurementId: event.target.value })); }}><option value="">Choose your measurements</option>{measurements.map(profile => <option value={profile._id} key={profile._id}>{profile.profileName}</option>)}</select><button type="button" onClick={() => { setEditorOpen(true); window.setTimeout(() => document.querySelector('.studio-measurement-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }} className="studio-add-measurements"><Plus size={15}/> Standard size or custom measurements</button><p className="studio-small-note mt-2">Start from an editable size chart, measure your own fit, or reuse a saved profile.</p></section>
          <section className="studio-option-panel"><h2 className="font-display text-2xl text-plum-900">A personal note</h2><label htmlFor="custom-name" className="field-label mt-5">Name your design</label><input id="custom-name" required maxLength="100" className="field" value={form.customizationName} onChange={event => { setSavedId(''); setForm(current => ({ ...current, customizationName: event.target.value })); }}/><label htmlFor="custom-notes" className="field-label mt-4">Anything else your designer should know?</label><textarea id="custom-notes" rows="3" maxLength="1200" className="field" placeholder="A favourite detail, an occasion, or the fit you have in mind..." value={form.notes} onChange={event => { setSavedId(''); setForm(current => ({ ...current, notes: event.target.value })); }}/><button className="btn-primary mt-5 w-full !py-3.5" disabled={busy || !form.measurementId || !form.productId}>{busy ? 'Saving your design...' : 'Save my design'}<ArrowRight size={16}/></button>{!form.measurementId && <p className="studio-small-note mt-2 text-center">Choose or save a measurement profile to continue.</p>}</section>
        </div>
        <aside className="studio-preview-column"><div className="studio-preview-card"><div className="studio-preview-top"><span>LIVE GARMENT PREVIEW</span><span className="studio-live-dot">Updates instantly</span></div><div className="studio-garment-stage"><GarmentPreview category={selectedProduct?.category || 'dress'} choices={previewChoices} measurements={selectedMeasurement?.measurements || {}} size={selectedMeasurement?.size || ''}/></div><div className="studio-preview-caption"><h2>{selectedProduct?.productName}</h2><p>Changes update as you design</p><small>Illustrative design preview. Final fabric and construction may vary.</small></div><div className="studio-design-summary">{[...designFields, { key: 'silhouette', title: 'Silhouette' }].filter(({ key }) => !(/trouser|bottom/.test(selectedProduct?.category || '') && ['neck', 'sleeve'].includes(key))).map(({ key, title }) => previewChoices[key] && <div key={key}><span>{title.replace(/^The |^Your /, '')}</span><strong>{previewChoices[key].name}</strong></div>)}</div><div className="studio-price"><span>Garment base price</span><strong>{selectedProduct?.pricing ? money(selectedProduct.pricing.newPrice) : 'Select a piece'}</strong></div><p className="studio-small-note px-5 pb-5">Customization costs are confirmed after studio review.</p></div><div className="studio-preview-help"><Sparkles size={18}/><p>Want to reopen this look?<br/>{savedId ? <Link to={`/app/try-on?customizationId=${savedId}`}>Open saved design <ArrowRight size={13}/></Link> : <span>Save your design to return to this preview.</span>}</p></div></aside>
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
