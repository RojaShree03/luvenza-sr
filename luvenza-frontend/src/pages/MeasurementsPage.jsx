import { useEffect, useState } from "react";
import { Ruler, ShieldCheck } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import MeasurementEditor from "../components/MeasurementEditor";
import { MEASUREMENT_FIELDS, formatMeasurement, measurementUnitLabel } from "../data/measurementCharts.mjs";

export default function MeasurementsPage() {
  const [profiles, setProfiles] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get("/measurements").then(({ data }) => { if (active) setProfiles(data.measurements || data.data?.measurements || []); })
      .catch(reason => { if (active) setError(getErrorMessage(reason)); });
    return () => { active = false; };
  }, []);
  return <div className="space-y-7">
    <header className="grid gap-5 border-b border-plum-100 pb-7 md:grid-cols-[1fr_240px]"><div><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-plum-600"><Ruler size={14} /> The fit atelier</p><h1 className="mt-3 font-display text-4xl text-plum-900 md:text-5xl">A little detail.<br /><span className="italic text-plum-600">A beautiful fit.</span></h1><p className="mt-4 max-w-xl text-sm leading-6 text-stone-600">Build a measurement profile for your next piece. Start with our collection’s size guide or make it entirely your own.</p></div><div className="flex items-start gap-3 self-end rounded-2xl bg-[#f1e6e9] p-5"><ShieldCheck size={22} className="shrink-0 text-plum-600" /><p className="text-xs leading-5 text-plum-800">Your measurements belong to your account and are shared with the studio only for your design.</p></div></header>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <MeasurementEditor profiles={profiles} onSaved={profile => setProfiles(current => [profile, ...current.filter(item => item._id !== profile._id)])} />
    <section aria-labelledby="measurement-profiles"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="measurement-profiles" className="font-display text-2xl text-plum-900">Your saved fits</h2><span className="text-xs text-stone-500">{profiles.length} {profiles.length === 1 ? "profile" : "profiles"}</span></div><div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{profiles.map(profile => <article className="panel p-5" key={profile._id}><div className="flex items-start justify-between gap-3"><h3 className="font-semibold text-plum-900">{profile.profileName}</h3><Ruler size={18} className="shrink-0 text-plum-400" /></div><p className={`mt-1 text-xs ${profile.measurements?.unit ? "text-stone-500" : "font-medium text-amber-800"}`}>Body profile · {measurementUnitLabel(profile.measurements?.unit)}{!profile.measurements?.unit && " · confirm in the editor above"}</p><dl className="mt-4 grid grid-cols-3 gap-3">{MEASUREMENT_FIELDS.filter(({ key }) => profile.measurements?.[key] !== undefined).map(field => <div key={field.key}><dt className="text-[10px] text-stone-500">{field.label}</dt><dd className="mt-0.5 text-sm font-semibold text-plum-900">{formatMeasurement(profile.measurements[field.key], profile.measurements?.unit, true)}</dd></div>)}</dl></article>)}</div>{!profiles.length && <div className="mt-4 rounded-2xl border border-dashed border-plum-200 p-7 text-center"><Ruler className="mx-auto text-plum-400" size={24} /><p className="mt-3 text-sm text-stone-600">Your first saved fit will appear here.</p></div>}</section>
  </div>;
}
