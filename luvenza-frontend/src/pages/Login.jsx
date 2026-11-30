import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { loginSchema } from "../schemas/authSchema";
import { getErrorMessage } from "../services/api";
import AuthLayout from "../components/AuthLayout";

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  if (isAuthenticated) return <Navigate to="/app" replace />;
  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); setErrors({ ...errors, [event.target.name]: "" }); }
  async function submit(event) {
    event.preventDefault(); if (loading) return; setMessage("");
    const parsed = loginSchema.safeParse(form);
    if (!parsed.success) {
      const next = {}; parsed.error.issues.forEach(issue => { next[issue.path[0]] = issue.message; });
      setErrors(next); return;
    }
    try { setLoading(true); await login(parsed.data); navigate("/app", { replace: true }); }
    catch (error) { setMessage(getErrorMessage(error)); }
    finally { setLoading(false); }
  }
  return <AuthLayout eyebrow="Welcome back" title="Your next chapter." description="Sign in to discover your collection, refine a design or follow your latest order.">
    <form onSubmit={submit} className="space-y-5" aria-busy={loading}>
      {message && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{message}</div>}
      <div><label className="field-label" htmlFor="email">Email address</label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-3 text-plum-500" size={18}/><input id="email" className="field pl-10" required name="email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} value={form.email} onChange={update}/></div>{errors.email && <p id="email-error" className="mt-1 text-xs text-rose-700">{errors.email}</p>}</div>
      <div><label className="field-label" htmlFor="password">Password</label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-3 text-plum-500" size={18}/><input id="password" className="field pl-10 pr-12" required name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-error" : undefined} value={form.password} onChange={update}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-3 text-plum-600" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>{errors.password && <p id="password-error" className="mt-1 text-xs text-rose-700">{errors.password}</p>}</div>
      <button disabled={loading} className="btn-primary w-full py-3.5">{loading ? "Signing in..." : "Sign in"}<ArrowRight size={17}/></button>
      <p className="text-center text-sm text-stone-600">New to LUVENZA? <Link className="font-semibold text-plum-700 underline underline-offset-4" to="/register">Create an account</Link></p>
    </form>
  </AuthLayout>;
}
