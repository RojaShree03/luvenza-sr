import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../services/api";

const empty = { name: "", phone: "", addressLine1: "", addressLine2: "", landmark: "", city: "", state: "", postalCode: "", country: "India" };
const fields = [
  ["name", "Full name", true], ["phone", "Phone number", true], ["addressLine1", "Address line 1", true],
  ["addressLine2", "Address line 2", false], ["landmark", "Landmark", false], ["city", "City", true],
  ["state", "State", true], ["postalCode", "Postal code", true], ["country", "Country", true]
];

export default function CustomerProfilePage() {
  const [form, setForm] = useState(empty); const [email, setEmail] = useState(""); const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    api.get("/users/profile").then(response => {
      if (!active) return;
      const profile = response.data?.profile || response.data?.data?.profile || {};
      setEmail(profile.email || "");
      setForm({ ...empty, ...profile.address, name: profile.name || "", phone: profile.phone || "" });
    }).catch(reason => { if (active) setError(getErrorMessage(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function submit(event) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    const address = Object.fromEntries(fields.filter(([key]) => !["name", "phone"].includes(key)).map(([key]) => [key, form[key].trim()]));
    try { await api.put("/users/profile", { name: form.name.trim(), phone: form.phone.trim(), address }); setMessage("Your profile and delivery address are saved."); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusy(false); }
  }
  return <div className="max-w-4xl space-y-6"><div><p className="text-xs font-bold uppercase tracking-widest text-plum-600">Your account</p><h1 className="page-title mt-2">Profile & delivery details</h1><p className="muted mt-2">Keep your contact and delivery address ready for studio fulfillment.</p></div>{error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{message&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
    {loading?<div className="panel p-8 text-center text-stone-500">Loading your profile…</div>:<form onSubmit={submit} className="panel grid gap-4 p-6 sm:grid-cols-2">{email&&<div className="sm:col-span-2"><label className="field-label">Email address</label><input className="field bg-stone-50" value={email} readOnly/></div>}{fields.map(([key,label,required])=><div className={key==="addressLine1"||key==="addressLine2"?"sm:col-span-2":""} key={key}><label className="field-label" htmlFor={`profile-${key}`}>{label}</label><input id={`profile-${key}`} className="field" required={required} maxLength={key.includes("address")?200:100} value={form[key]||""} onChange={event=>setForm({...form,[key]:event.target.value})}/></div>)}<div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy?"Saving…":"Save profile"}</button></div></form>}</div>;
}
