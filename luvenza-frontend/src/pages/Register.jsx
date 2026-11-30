import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";

export default function Register() {
  const { isAuthenticated } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  if (isAuthenticated) return <Navigate to="/app" replace />;
  function change(event) { setForm({ ...form, [event.target.name]: event.target.value }); }
  async function submit(event) {
    event.preventDefault(); if (loading) return; setMessage("");
    if (form.password.length < 8 || !/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/[0-9]/.test(form.password) || !/[^A-Za-z0-9]/.test(form.password)) {
      setMessage("Use at least 8 characters, including uppercase, lowercase, a number and a special character."); return;
    }
    try { setLoading(true); await api.post("/auth/register", { ...form, name: form.name.trim(), email: form.email.trim(), role: "customer" }); setCreated(true); setForm({ ...form, password: "" }); }
    catch (error) { const messages = error.response?.data?.errors?.map(item => item.message).filter(Boolean); setMessage(messages?.length ? messages.join(". ") : getErrorMessage(error)); }
    finally { setLoading(false); }
  }
  return <AuthLayout eyebrow="Join the atelier" title="Make it personal." description="A collection of possibilities, a fit of your own. Create your customer account to begin.">
    {created ? <div role="status" className="rounded-2xl border border-plum-200 bg-white p-6"><Check className="text-plum-700"/><h3 className="mt-3 font-display text-2xl text-plum-950">Welcome to LUVENZA.</h3><p className="mt-2 text-sm text-stone-600">Your account is ready. Sign in to start exploring.</p><Link className="btn-primary mt-5" to="/login">Continue to sign in <ArrowRight size={16}/></Link></div> : <form onSubmit={submit} className="space-y-4" aria-busy={loading}>
      {message && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{message}</p>}
      {[["name", "Full name", "text", "name", UserRound], ["email", "Email address", "email", "email", Mail], ["phone", "Phone number", "tel", "tel", Phone]].map(([name, label, type, autoComplete, Icon]) => <div key={name}><label htmlFor={"register-" + name} className="field-label">{label}</label><div className="relative"><Icon size={18} className="pointer-events-none absolute left-3 top-3 text-plum-500"/><input id={"register-" + name} className="field pl-10" required name={name} type={type} autoComplete={autoComplete} maxLength={name === "name" ? 100 : name === "phone" ? 20 : 254} value={form[name]} onChange={change}/></div></div>)}
      <div><label htmlFor="register-password" className="field-label">Password</label><div className="relative"><LockKeyhole size={18} className="pointer-events-none absolute left-3 top-3 text-plum-500"/><input id="register-password" className="field pl-10 pr-12" required name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} aria-describedby="register-password-help" value={form.password} onChange={change}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-3 text-plum-600" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div><p id="register-password-help" className="mt-2 text-xs leading-5 text-stone-500">8+ characters with uppercase, lowercase, a number and a special character.</p></div>
      <button disabled={loading} className="btn-primary w-full py-3.5">{loading ? "Creating your account..." : "Create account"}<ArrowRight size={17}/></button>
      <p className="text-center text-sm text-stone-600">Already part of the atelier? <Link to="/login" className="font-semibold text-plum-700 underline underline-offset-4">Sign in</Link></p>
    </form>}
  </AuthLayout>;
}
