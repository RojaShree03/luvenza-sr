import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Menu, X, LogOut, Bell, UserCircle, LayoutDashboard, ShoppingBag, Users, Shirt, Ruler, Truck, Layers, Palette, ClipboardList, Settings, Heart, Activity, Wallet } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const roleMenus = {
  customer: [
    ["Dashboard","/app",LayoutDashboard],["Shop","/app/shop",ShoppingBag],["Shopping Bag","/app/cart",ShoppingBag],["Wishlist","/app/wishlist",Heart],["My Customizations","/app/customizations",Palette],["Measurements","/app/measurements",Ruler],["My Orders","/app/orders",ClipboardList],["My Profile","/app/profile",UserCircle]
  ],
  admin: [
    ["Dashboard","/app",LayoutDashboard],["Orders","/app/admin/orders",ClipboardList],["Payments","/app/admin/payments",Wallet],["Customers","/app/admin/customers",Users],["Products","/app/admin/products",ShoppingBag],["Categories","/app/admin/categories",Layers],["Tailors","/app/admin/tailors",Users],["Delivery Partners","/app/admin/delivery-partners",Truck],["Collections","/app/admin/collections",Layers],["Design Components","/app/admin/design-components",Palette],["Templates","/app/admin/templates",Shirt],["Customizations","/app/admin/customizations",ClipboardList]
  ],
  tailor: [
    ["Dashboard","/app",LayoutDashboard],["Assigned Orders","/app/tailor/orders",ClipboardList],["My Profile","/app/tailor/profile",UserCircle],["Availability","/app/tailor/availability",Settings],["Reports","/app/tailor/reports",Activity]
  ],
  deliver_partner: [
    ["Dashboard","/app",LayoutDashboard],["My Deliveries","/app/delivery/orders",Truck],["My Profile","/app/delivery/profile",UserCircle],["Availability","/app/delivery/availability",Settings],["Reports","/app/delivery/reports",Activity]
  ]
};

const shoppingLinks = [["Home", "/"], ["Shop", "/app/shop"], ["Customize", "/app/customizations"], ["Virtual Try-On", "/app/try-on"], ["Wishlist", "/app/wishlist"], ["Shopping Bag", "/app/cart"], ["My Orders", "/app/orders"], ["My Measurements", "/app/measurements"], ["Profile", "/app/profile"]];

function CustomerShoppingLayout({ user, onSignOut }) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const close = event => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  return <div className="min-h-screen bg-ivory">
    <div className="bg-plum-900 px-4 py-2 text-center text-[10px] font-medium uppercase tracking-[.16em] text-ivory sm:text-xs">Considered style. Made personal.</div>
    <header className="sticky top-0 z-30 border-b border-plum-200/70 bg-ivory/95 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-[1600px] items-center justify-between gap-4 px-5 md:px-10">
        <Link to="/" aria-label="LUVENZA home" className="font-display text-xl tracking-[.2em] text-plum-950 sm:text-3xl">LUVENZA</Link>
        <nav aria-label="Main shopping navigation" className="hidden items-center gap-7 text-sm xl:flex">{shoppingLinks.slice(1, 4).map(([label, to]) => <NavLink key={to} to={to} className={({ isActive }) => `border-b py-2 transition ${isActive ? "border-plum-700 font-semibold text-plum-900" : "border-transparent text-stone-600 hover:text-plum-800"}`}>{label}</NavLink>)}</nav>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link to="/app/wishlist" aria-label="Wishlist" className="rounded-full p-2.5 text-plum-800 hover:bg-plum-50"><Heart size={20}/></Link>
          <Link to="/app/cart" aria-label="Shopping Bag" className="rounded-full p-2.5 text-plum-800 hover:bg-plum-50"><ShoppingBag size={20}/></Link>
          <Link to="/app/profile" aria-label="Profile" className="hidden rounded-full p-2.5 text-plum-800 hover:bg-plum-50 sm:block"><UserCircle size={21}/></Link>
          <button type="button" aria-label={expanded ? "Close shopping navigation" : "Open shopping navigation"} aria-expanded={expanded} aria-controls="customer-nav" onClick={() => setExpanded(!expanded)} className="rounded-full p-2.5 text-plum-800 xl:hidden">{expanded ? <X size={21}/> : <Menu size={21}/>}</button>
        </div>
      </div>
      <nav aria-label="Your account" className="mx-auto hidden max-w-[1600px] items-center justify-between border-t border-plum-100 px-10 py-3 text-xs xl:flex"><span className="text-stone-600">Welcome, {user?.name?.split(" ")[0] || "to your atelier"}</span><div className="flex items-center gap-6">{shoppingLinks.slice(6).map(([label, to]) => <NavLink className={({ isActive }) => isActive ? "font-semibold text-plum-800" : "text-stone-600 hover:text-plum-800"} key={to} to={to}>{label}</NavLink>)}<button onClick={onSignOut} className="text-stone-600 hover:text-plum-800">Sign out</button></div></nav>
      {expanded && <nav id="customer-nav" aria-label="Shopping navigation" className="max-h-[70vh] overflow-y-auto border-t border-plum-100 bg-ivory px-5 pb-5 xl:hidden"><div className="grid sm:grid-cols-2">{shoppingLinks.map(([label, to]) => <NavLink key={to} to={to} end={to === "/"} onClick={() => setExpanded(false)} className={({ isActive }) => `border-b border-plum-100 py-3 text-sm ${isActive ? "font-semibold text-plum-800" : "text-stone-600"}`}>{label}</NavLink>)}</div><button type="button" onClick={onSignOut} className="mt-4 flex items-center gap-2 text-sm text-plum-800"><LogOut size={16}/> Sign out</button></nav>}
    </header>
    <main className="mx-auto min-h-[65vh] max-w-[1600px] px-5 py-8 md:px-10 md:py-10"><Outlet/></main>
    <footer className="mt-8 border-t border-plum-200 bg-plum-950 px-5 py-10 text-ivory md:px-10"><div className="mx-auto flex max-w-[1500px] flex-wrap items-start justify-between gap-7"><div><Link to="/" className="font-display text-2xl tracking-[.2em]">LUVENZA</Link><p className="mt-3 max-w-xs text-xs leading-6 text-plum-100">Considered pieces. Personal details.<br/>A wardrobe that feels like you.</p></div><div className="flex flex-wrap gap-8 text-sm"><Link to="/app/shop">The collection</Link><Link to="/app/customizations">Your atelier</Link><Link to="/app/orders">Track an order</Link></div><p className="text-xs text-plum-100">© {new Date().getFullYear()} LUVENZA</p></div></footer>
  </div>;
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menu = roleMenus[user?.role] || [];
  function signOut() { logout(); navigate("/login"); }

  if (user?.role === "customer") return <CustomerShoppingLayout user={user} onSignOut={signOut}/>;

  return <div className="min-h-screen bg-[#faf7f5]">
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col transform bg-plum-900 px-4 py-5 text-white transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="mb-8 flex items-center justify-between px-2">
        <span className="font-display text-2xl tracking-[.2em]">LUVENZA</span>
        <button aria-label="Close navigation" className="lg:hidden" onClick={() => setOpen(false)}><X/></button>
      </div>
      <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.2em] text-plum-200">Workspace · {user?.role?.replace("_"," ")}</p>
      <nav aria-label="Workspace navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto pb-3">
        {menu.map(([label,path,Icon]) => <NavLink key={path} to={path} end={path === "/app"} onClick={() => setOpen(false)}
          className={({isActive}) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive ? "bg-white/15 text-white" : "text-plum-100 hover:bg-white/10"}`}>
          <Icon size={17}/>{label}
        </NavLink>)}
      </nav>
      <div className="mt-3 shrink-0 rounded-xl border border-white/10 bg-white/5 p-3">
        <p className="truncate text-sm font-semibold">{user?.username || user?.name || user?.email}</p>
        <p className="mt-1 text-xs capitalize text-plum-200">{user?.role?.replace("_"," ")}</p>
        <button onClick={signOut} className="mt-3 flex items-center gap-2 text-xs text-plum-100 hover:text-white"><LogOut size={14}/> Sign out</button>
      </div>
    </aside>
    {open && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)}/>}
    <div className="lg:pl-64">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-stone-200/80 bg-white/90 px-4 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <button aria-label="Open navigation" className="text-plum-800 lg:hidden" onClick={() => setOpen(true)}><Menu/></button>
          <span className="font-display text-lg tracking-[.18em] text-plum-800 lg:hidden">LUVENZA</span>
          <span className="hidden text-sm text-stone-500 lg:block">Personalized fashion, thoughtfully made.</span>
        </div>
        <div className="flex items-center gap-4">
          <button className="relative text-stone-500" title="Notifications"><Bell size={19}/><i className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-plum-600"/></button>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-plum-100 text-plum-800"><UserCircle size={20}/></div>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] p-4 md:p-8"><Outlet/></main>
    </div>
  </div>;
}
