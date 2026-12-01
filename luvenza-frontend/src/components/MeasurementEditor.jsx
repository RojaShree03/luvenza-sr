import { useEffect, useId, useState } from "react";
import { Check, ChevronDown, Info, Ruler, Save } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import MeasurementGuide from "./MeasurementGuide";
import { MEASUREMENT_FIELDS, SIZE_CHARTS, SIZES, convertMeasurements, convertValue, formatMeasurement, measurementPayload, standardMeasurements, validateMeasurements } from "../data/measurementCharts.mjs";

const blank = () => Object.fromEntries(MEASUREMENT_FIELDS.map(({ key }) => [key, ""]));
const categoryKey = category => SIZE_CHARTS[category] ? category : /bottom|trouser|skirt/i.test(category) ? "bottoms" : /top|blouse|shirt/i.test(category) ? "tops" : "one-pieces";

export default function MeasurementEditor({ profiles = [], onSaved, category = "one-pieces", embedded = false }) {
  const id = useId();
  const [mode, setMode] = useState("standard");
  const [garment, setGarment] = useState(categoryKey(category));
  const [size, setSize] = useState("");
  const [unit, setUnit] = useState("cm");
  const [values, setValues] = useState(blank);
  const [profileName, setProfileName] = useState("My perfect fit");
  const [savedProfiles, setSavedProfiles] = useState(profiles);
  const [savedId, setSavedId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [activeGuide, setActiveGuide] = useState("bust");
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (profiles.length) setSavedProfiles(profiles); }, [profiles]);
  useEffect(() => { setGarment(categoryKey(category)); }, [category]);
  useEffect(() => {
    let active = true;
    if (!profiles.length) api.get("/measurements").then(({ data }) => {
      if (active) setSavedProfiles(data.measurements || data.data?.measurements || []);
    }).catch(reason => { if (active) setErrors({ general: getErrorMessage(reason) }); });
    return () => { active = false; };
  }, []);
  function changeMode(next) { setMode(next); setErrors({}); setMessage(""); setEditingId(""); }
  function editProfile(profile, confirmedUnit = profile.measurements?.unit) {
    if (!['cm', 'inches'].includes(confirmedUnit)) return;
    const raw = profile.measurements || {};
    setUnit(confirmedUnit);
    setValues(Object.fromEntries(MEASUREMENT_FIELDS.map(({ key }) => [key, raw[key] ?? ""])));
    setProfileName(profile.profileName || "My perfect fit");
    setEditingId(profile._id);
    setSavedId(profile._id);
    setErrors({});
    setMessage(raw.unit ? "Editing this profile. Saving updates the existing profile." : "Unit confirmed for this profile. Values were kept as entered; saving will record the unit.");
    setMode("custom");
  }
  function selectSize(next, nextCategory = garment) {
    setSize(next); setValues(standardMeasurements(nextCategory, next, unit));
    setProfileName(`${SIZE_CHARTS[nextCategory].shortLabel} · ${next}`);
    setErrors({}); setMessage("");
  }
  function changeGarment(next) {
    setGarment(next); setErrors({});
    if (mode === "standard" && size) selectSize(size, next);
  }
  function changeUnit(next) {
    setValues(current => convertMeasurements(current, unit, next));
    setUnit(next); setErrors({});
  }
  async function save(event) {
    event.preventDefault(); if (saving) return;
    const validation = validateMeasurements(values, garment, unit);
    if (!profileName.trim()) validation.profileName = "Give this profile a name.";
    if (profileName.trim().length > 100) validation.profileName = "Use 100 characters or fewer.";
    if (mode === "standard" && !size) validation.general = "Choose a standard size or switch to custom measurements.";
    setErrors(validation); setMessage("");
    if (Object.keys(validation).length) return;
    setSaving(true);
    try {
      const request = { profileName: profileName.trim(), measurements: measurementPayload(values, unit) };
      const { data } = editingId ? await api.put(`/measurements/${editingId}`, request) : await api.post("/measurements", request);
      const saved = data.measurement || data.data?.measurement;
      if (!saved?._id) throw new Error("The saved profile could not be confirmed. Refresh your profiles before retrying.");
      setSavedProfiles(current => editingId ? current.map(item => item._id === saved._id ? saved : item) : [saved, ...current.filter(item => item._id !== saved._id)]);
      setSavedId(saved._id);
      setEditingId(saved._id);
      setMessage("Your measurement profile is saved and ready for your design.");
      onSaved?.(saved);
    } catch (reason) { setErrors({ general: getErrorMessage(reason) }); }
    finally { setSaving(false); }
  }
  const saved = savedProfiles.find(item => item._id === savedId);
  const chart = SIZE_CHARTS[garment];
  return <section className={embedded ? "" : "panel overflow-hidden"} aria-labelledby={`${id}-title`}>
    <div className="border-b border-plum-100 p-5 md:p-6"><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-plum-600"><Ruler size={14} /> Made for your proportions</p><h2 id={`${id}-title`} className="mt-2 font-display text-2xl text-plum-900">Find your fit</h2><p className="mt-2 text-sm leading-6 text-stone-600">Start with a size guide, enter your own measurements, or choose a profile you saved.</p></div>
    <div className="p-5 md:p-6">
      <div className="grid gap-2 rounded-2xl bg-[#f7f2f3] p-1.5 sm:grid-cols-3" aria-label="Measurement mode">
        {[["standard", "01", "Standard size"], ["custom", "02", "Custom measurements"], ["saved", "03", "Saved profile"]].map(([value, step, label]) => <button type="button" key={value} aria-pressed={mode === value} onClick={() => changeMode(value)} className={`flex min-h-12 items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${mode === value ? "bg-white text-plum-900 shadow-sm" : "text-stone-600 hover:text-plum-800"}`}><span className={`text-[10px] ${mode === value ? "text-plum-500" : "text-stone-400"}`}>{step}</span>{label}</button>)}
      </div>
      {errors.general && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{errors.general}</p>}
      {message && <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><Check size={17} className="shrink-0" />{message}</p>}
      {mode === "saved" ? <div className="mt-5 space-y-4">
        <label className="block text-sm font-medium text-plum-900">Choose an existing profile<select value={savedId} onChange={event => setSavedId(event.target.value)} className="field mt-2"><option value="">Select saved measurements</option>{savedProfiles.map(item => <option value={item._id} key={item._id}>{item.profileName}</option>)}</select></label>
        {!savedProfiles.length && <p className="rounded-xl border border-dashed border-plum-200 p-4 text-sm text-stone-600">You have no saved profiles yet. Choose Standard size or Custom measurements to create your first.</p>}
        {saved && <><p className={`rounded-xl p-3 text-sm ${saved.measurements?.unit ? "bg-[#f7f2f3] text-stone-700" : "bg-amber-50 text-amber-900"}`}>{saved.measurements?.unit ? `Values recorded in ${saved.measurements.unit === "cm" ? "centimetres" : "inches"}.` : "This historical profile has no recorded unit. The original unit is unknown; the values below are shown without conversion."}</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{MEASUREMENT_FIELDS.filter(({ key }) => saved.measurements?.[key] !== undefined && saved.measurements?.[key] !== "").map(field => <div key={field.key} className="rounded-xl bg-[#f7f2f3] p-3"><p className="text-xs text-stone-600">{field.label}</p><p className="mt-1 text-lg font-semibold text-plum-900">{formatMeasurement(saved.measurements[field.key], saved.measurements.unit, true)}</p></div>)}</div>
          {!saved.measurements?.unit ? <div className="rounded-xl border border-amber-200 p-4"><p className="text-sm font-semibold text-amber-950">Confirm the unit before using this profile</p><p className="mt-1 text-xs leading-5 text-amber-900">Choose the unit these existing numbers were originally entered in. This will not convert them; it records your confirmation when you save the correction.</p><div className="mt-3 flex flex-wrap gap-2"><button className="btn-secondary" type="button" onClick={() => editProfile(saved, "cm")}>These values are centimetres</button><button className="btn-secondary" type="button" onClick={() => editProfile(saved, "inches")}>These values are inches</button></div></div> : <div className="flex flex-wrap gap-2">{onSaved && embedded && <button className="btn-primary" type="button" onClick={() => { onSaved(saved); setMessage("Saved profile selected for your design."); }}>Use this profile</button>}<button className="btn-secondary" type="button" onClick={() => editProfile(saved)}>Edit profile</button></div>}</>}
      </div> : <form onSubmit={save} className="mt-5 space-y-5" noValidate>
        <fieldset disabled={saving} className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex flex-wrap gap-2" aria-label="Garment size chart">{Object.entries(SIZE_CHARTS).map(([key, item]) => <button type="button" key={key} aria-pressed={garment === key} onClick={() => changeGarment(key)} className={`rounded-full border px-3 py-2 text-xs font-semibold ${garment === key ? "border-plum-700 bg-plum-700 text-white" : "border-plum-200 text-plum-800 hover:bg-plum-50"}`}>{item.shortLabel}</button>)}</div><div className="inline-flex rounded-full border border-plum-200 p-1" aria-label="Measurement units">{["cm", "inches"].map(value => <button type="button" key={value} aria-pressed={unit === value} onClick={() => changeUnit(value)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${unit === value ? "bg-plum-100 text-plum-900" : "text-stone-600"}`}>{value === "cm" ? "cm" : "inches"}</button>)}</div></div>
          {mode === "standard" && <div className="rounded-2xl border border-plum-100 bg-[#fdfaf8] p-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold text-plum-900">{chart.label} size guide</h3><span className="text-xs text-stone-600">Demo collection · body measurements</span></div><div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">{SIZES.map(value => <button type="button" key={value} aria-label={`Size ${value}`} aria-pressed={size === value} onClick={() => selectSize(value)} className={`rounded-xl border py-3 text-sm font-semibold transition ${size === value ? "border-plum-700 bg-plum-700 text-white" : "border-plum-200 bg-white text-plum-900 hover:border-plum-500"}`}>{value}</button>)}</div><p className="mt-3 flex items-start gap-2 text-xs leading-5 text-stone-600"><Info size={14} className="mt-0.5 shrink-0" />These are LUVENZA demo body-size references, not a universal fit standard. Check the populated values against your body. Height, shoulder and desired lengths are never guessed from a size.</p><details className="mt-3 border-t border-plum-100 pt-3"><summary className="cursor-pointer text-xs font-semibold text-plum-800">View this category’s size chart <ChevronDown size={12} className="inline" /></summary><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[310px] text-left text-xs"><caption className="sr-only">{chart.label} body reference measurements in {unit}</caption><thead><tr><th className="py-2">Size</th>{chart.required.map(key => <th key={key} className="py-2 capitalize">{key} ({unit === "cm" ? "cm" : "in"})</th>)}</tr></thead><tbody>{SIZES.map(value => <tr key={value} className="border-t border-plum-100"><th className="py-2 font-medium">{value}</th>{chart.required.map(key => <td key={key}>{convertValue(chart.rows[value][key], "cm", unit)}</td>)}</tr>)}</tbody></table></div></details></div>}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
            <div className="space-y-4"><div><label className="field-label" htmlFor={`${id}-name`}>Profile name</label><input className="field" id={`${id}-name`} value={profileName} maxLength={100} onChange={event => setProfileName(event.target.value)} aria-invalid={!!errors.profileName} />{errors.profileName && <p className="mt-1 text-xs text-rose-800">{errors.profileName}</p>}</div>
              <div className="grid gap-4 sm:grid-cols-2">{MEASUREMENT_FIELDS.map(field => { const required = chart.required.includes(field.key); return <div key={field.key}><div className="mb-1 flex items-center justify-between gap-2"><label className="text-sm font-medium text-plum-900" htmlFor={`${id}-${field.key}`}>{field.label}{required ? <span aria-hidden="true"> *</span> : <span className="ml-1 text-[10px] font-normal text-stone-500">optional</span>}</label><button type="button" onClick={() => setActiveGuide(field.key)} aria-label={`How to measure ${field.label.toLowerCase()}`} className="rounded-full p-1 text-plum-500 hover:bg-plum-50"><Info size={15} /></button></div><div className="relative"><input id={`${id}-${field.key}`} className="field pr-12" type="number" step="0.01" min={convertValue(field.min, "cm", unit)} max={convertValue(field.max, "cm", unit)} value={values[field.key]} onFocus={() => setActiveGuide(field.key)} onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} aria-invalid={!!errors[field.key]} aria-describedby={`${id}-${field.key}-help`} required={required} placeholder={required ? "Enter value" : "If known"} /><span className="pointer-events-none absolute right-3 top-3 text-xs text-stone-500">{unit === "cm" ? "cm" : "in"}</span></div><p className="mt-1 text-[10px] text-stone-500">{field.kind}</p><p id={`${id}-${field.key}-help`} className="mt-1 text-xs leading-5 text-stone-600">{field.help}</p>{errors[field.key] && <p role="alert" className="mt-1 text-xs text-rose-800">{errors[field.key]}</p>}</div>; })}</div>
            </div>
            <aside className="self-start xl:sticky xl:top-24"><MeasurementGuide field={activeGuide} /></aside>
          </div>
          <p className="rounded-xl border border-plum-100 p-3 text-xs leading-5 text-stone-600">Bust, waist and hip are body measurements. Sleeve and garment lengths express your preferred finished length. The studio adds garment-specific wearing ease and confirms final dimensions; a saved body size is not a finished garment size.</p>
          <button type="submit" className="btn-primary" disabled={saving}><Save size={15} />{saving ? "Saving your fit…" : editingId ? "Update measurement profile" : "Save measurement profile"}</button>
        </fieldset>
      </form>}
    </div>
  </section>;
}
