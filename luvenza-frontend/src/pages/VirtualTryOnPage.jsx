import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CircleAlert, Ruler, ScanLine } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import GarmentPreview from '../components/GarmentPreview';
import { formatMeasurement } from '../data/measurementCharts.mjs';
import './SavedDesignPreview.css';

const unpack = response => response?.data?.data ?? response?.data ?? {};

export default function VirtualTryOnPage() {
  const [params] = useSearchParams();
  const [designs, setDesigns] = useState([]), [profiles, setProfiles] = useState([]), [products, setProducts] = useState([]);
  const [designId, setDesignId] = useState(params.get('customizationId') || ''), [productId, setProductId] = useState(params.get('productId') || ''), [measurementId, setMeasurementId] = useState('');
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [view, setView] = useState('front');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.get('/customizations', { signal: controller.signal }),
      api.get('/measurements', { signal: controller.signal }),
      api.get('/products?catalogue=storefront', { signal: controller.signal })
    ]).then(([d, m, p]) => {
      const designData = unpack(d), measurementData = unpack(m), productData = unpack(p);
      const saved = Array.isArray(designData) ? designData : designData.customizations || [];
      const measurementProfiles = Array.isArray(measurementData) ? measurementData : measurementData.measurements || [];
      const catalogue = Array.isArray(productData) ? productData : productData.products || [];
      setDesigns(saved); setProfiles(measurementProfiles); setProducts(catalogue);
      const requested = saved.find(item => String(item._id) === String(params.get('customizationId') || ''));
      const first = requested || saved.find(item => String(item.productId?._id || item.productId) === String(params.get('productId') || '')) || saved[0];
      if (first) { setDesignId(String(first._id)); setProductId(String(first.productId?._id || first.productId || '')); setMeasurementId(String(first.measurementId?._id || first.measurementId || '')); }
      else if (measurementProfiles[0]) setMeasurementId(String(measurementProfiles[0]._id));
    }).catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [params]);

  const selectedDesign = designs.find(item => String(item._id) === String(designId));
  const selectedProductId = selectedDesign ? String(selectedDesign.productId?._id || selectedDesign.productId || '') : productId;
  const product = selectedDesign?.productId && typeof selectedDesign.productId === 'object'
    ? selectedDesign.productId : products.find(item => String(item._id) === selectedProductId);
  const profile = profiles.find(item => String(item._id) === String(measurementId)) || (selectedDesign?.measurementId && typeof selectedDesign.measurementId === 'object' ? selectedDesign.measurementId : null);
  const choices = useMemo(() => {
    if (selectedDesign?.designOptions) return selectedDesign.designOptions;
    return product?.defaultDesign || {};
  }, [selectedDesign, product]);

  function selectDesign(id) {
    const next = designs.find(item => String(item._id) === String(id)); setDesignId(id);
    if (next) { const nextProduct = next.productId?._id || next.productId; setProductId(String(nextProduct || '')); setMeasurementId(String(next.measurementId?._id || next.measurementId || '')); }
  }

  return <div className="virtual-fitting-room">
    <header className="virtual-fitting-heading"><div><p className="virtual-fitting-eyebrow"><ScanLine size={14}/> SAVED DESIGN</p><h1>Your design.<br/><em>In every detail.</em></h1><p>Revisit your saved garment choices and measurement profile.</p></div><Link to={selectedDesign ? `/app/customizations?customizationId=${selectedDesign._id}` : '/app/customizations'} className="virtual-fitting-cta">{selectedDesign ? 'Edit this design' : 'Create a design'} <ArrowRight size={16}/></Link></header>
    {error && <p role="alert" className="virtual-fitting-error"><CircleAlert size={17}/>{error}</p>}
    {loading ? <div role="status" className="virtual-fitting-loading">Loading your saved design…</div> : <>
      <div className="virtual-fitting-layout">
        <aside className="virtual-fitting-controls">
          <p className="virtual-fitting-step">YOUR LOOK</p>
          <label className="field-label" htmlFor="fitting-design">Saved design</label>
          <select id="fitting-design" className="field" value={designId} onChange={event => selectDesign(event.target.value)}>
            <option value="">Choose a saved design</option>{designs.map(item => <option key={item._id} value={item._id}>{item.customizationName || item.productId?.productName || 'Custom design'}</option>)}
          </select>
          {!designs.length && <p className="virtual-fitting-note">Save a design in your atelier to return to its exact colours, fabric and shape.</p>}
          {product && <div className="virtual-fitting-product"><img src={product.image || '/images/catalogue/oat-dress.jpg'} alt={product.imageAlt || product.productName} /><div><strong>{product.productName}</strong><span>{product.category}</span></div></div>}
          {selectedDesign && <dl className="virtual-fitting-details">{['fabric', 'color', 'neck', 'sleeve', 'pattern', 'embellishment', 'buttons', 'length', 'silhouette'].map(key => selectedDesign.designOptions?.[key]?.name && <div key={key}><dt>{key === 'color' ? 'Colour' : key.charAt(0).toUpperCase() + key.slice(1)}</dt><dd>{selectedDesign.designOptions[key].name}</dd></div>)}</dl>}
          <div className="virtual-fitting-rule"/>
          <p className="virtual-fitting-step"><Ruler size={14}/> YOUR MEASUREMENTS</p>
          <label className="field-label" htmlFor="fitting-profile">Measurement profile</label>
          <select id="fitting-profile" className="field" value={measurementId} onChange={event => setMeasurementId(event.target.value)}>
            <option value="">Use the sample form</option>{profiles.map(item => <option key={item._id} value={item._id}>{item.profileName}</option>)}
          </select>
          {profile && <div className="virtual-fitting-measures">{['height', 'bust', 'waist', 'hip'].map(key => profile.measurements?.[key] && <div key={key}><span>{key}</span><b>{formatMeasurement(profile.measurements[key], profile.measurements.unit, true)}</b></div>)}{!profile.measurements?.unit && <p className="col-span-full text-xs text-amber-800">This saved profile has no recorded unit. Review and confirm it before using these values for a new design.</p>}</div>}
          {!profiles.length && <p className="virtual-fitting-note">Save a size or custom profile to see its effect on your garment silhouette. <Link to="/app/measurements">Add measurements <ArrowRight size={12}/></Link></p>}
          <Link to="/app/measurements" className="virtual-fitting-manage">Manage measurement profiles <ArrowRight size={13}/></Link>
        </aside>
        <section className="virtual-fitting-preview" aria-label="Saved garment design preview"><div className="studio-view-controls" role="group" aria-label="Saved garment view"><button type="button" aria-pressed={view === 'front'} onClick={() => setView('front')}>Front</button><button type="button" aria-pressed={view === 'back'} onClick={() => setView('back')}>Back</button></div><div className="saved-garment-stage"><GarmentPreview category={product?.category || 'dress'} productName={product?.productName || selectedDesign?.customizationName} choices={choices || {}} measurements={profile?.measurements || {}} view={view}/></div><p className="saved-garment-caption">Illustrative design preview. Final fabric and construction may vary.</p></section>
      </div>
      <p className="virtual-fitting-footnote">Your saved options and measurement profile are shown for reference. Final fabric and construction may vary.</p>
    </>}
  </div>;
}
