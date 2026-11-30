import { Link } from "react-router-dom";
import { ArrowUpRight, Scissors } from "lucide-react";

export default function AuthLayout({ eyebrow, title, description, children }) {
  return <main className="min-h-screen bg-ivory lg:grid lg:grid-cols-2">
    <section className="relative hidden min-h-screen overflow-hidden bg-plum-950 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <img src="/images/atelier-hero.jpg" alt="Carefully selected garments in the LUVENZA atelier" className="absolute inset-0 h-full w-full object-cover opacity-45" />
      <div className="absolute inset-0 bg-gradient-to-t from-plum-950 via-plum-950/35 to-plum-950/30" />
      <Link to="/" className="relative font-display text-3xl tracking-[.24em] text-ivory">LUVENZA</Link>
      <div className="relative max-w-lg text-ivory">
        <p className="mb-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[.22em] text-plum-200"><Scissors size={17}/> The personal atelier</p>
        <h1 className="font-display text-6xl leading-[1.05] xl:text-7xl">A wardrobe.<br/><em>A little more you.</em></h1>
        <p className="mt-7 max-w-sm text-base leading-7 text-plum-100">Discover considered pieces. Shape the details. Find a fit that feels like your own.</p>
        <Link to="/" className="mt-8 inline-flex items-center gap-2 border-b border-white/50 pb-1 text-sm text-white">Discover LUVENZA <ArrowUpRight size={16}/></Link>
      </div>
      <p className="relative mt-8 text-xs text-plum-100">Designed around you. © {new Date().getFullYear()} LUVENZA</p>
    </section>
    <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10 lg:px-12">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-10 inline-block font-display text-2xl tracking-[.22em] text-plum-900 lg:hidden">LUVENZA</Link>
        <p className="text-xs font-bold uppercase tracking-[.22em] text-plum-600">{eyebrow}</p>
        <h2 className="mt-3 font-display text-4xl leading-tight text-plum-950 sm:text-5xl">{title}</h2>
        <p className="mt-4 text-sm leading-6 text-stone-600">{description}</p>
        <div className="mt-8">{children}</div>
        <p className="mt-7 border-t border-plum-200/70 pt-5 text-xs leading-5 text-stone-500">Your personal LUVENZA account keeps your designs, measurements and orders together.</p>
      </div>
    </section>
  </main>;
}
