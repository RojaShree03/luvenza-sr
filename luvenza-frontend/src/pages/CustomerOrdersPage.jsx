import { useCallback, useEffect, useState } from "react";
import { CreditCard, PackageCheck, RefreshCw } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { measurementSummary } from "../data/measurementCharts.mjs";

const responseBody = response => response?.data?.data ?? response?.data;
const idempotencyKey = orderId => {
  const key = `luvenza-payment-key:${orderId}`;
  let value = sessionStorage.getItem(key);
  if (!value) { value = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`; sessionStorage.setItem(key, value); }
  return value;
};
let checkoutScriptPromise;

function loadCheckout() {
  if (typeof window.Razorpay === "function") return Promise.resolve();
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    const fail = () => {
      script.remove();
      reject(new Error("Secure checkout could not be loaded. Check your connection and retry."));
    };
    script.onerror = fail;
    script.onload = () => {
      if (typeof window.Razorpay === "function") resolve();
      else fail();
    };
    document.head.appendChild(script);
  }).finally(() => {
    checkoutScriptPromise = undefined;
  });

  return checkoutScriptPromise;
}

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState([]); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    try { const body = responseBody(await api.get("/orders/my-orders")); setOrders(body?.orders || []); setError(""); }
    catch (reason) { setError(getErrorMessage(reason)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function pay(order) {
    setBusyId(order._id); setError(""); setNotice("");
    try {
      await loadCheckout();
      const initiated = responseBody(await api.post(`/payments/orders/${order._id}/initiate`, {}, { headers: { "Idempotency-Key": idempotencyKey(order._id) } }));
      const payment = initiated?.payment;
      if (!payment?.razorpayOrderId || !payment?.keyId || !Number.isSafeInteger(payment.amount)) throw new Error("Payment session response is incomplete. Refresh the order and retry.");
      const checkout = new window.Razorpay({
        key: payment.keyId,
        order_id: payment.razorpayOrderId,
        amount: payment.amount,
        currency: payment.currency,
        name: "LUVENZA",
        description: "Made-to-measure fashion order",
        handler: async result => {
          try {
            const verified = responseBody(await api.post(`/payments/orders/${order._id}/verify`, result));
            if (!verified?.success) throw new Error(verified?.message || "Payment verification did not complete.");
            if (verified.payment?.orderStatus === "Cancelled") setNotice("The provider captured this payment, but the Order is cancelled and requires studio reconciliation. No production will be started.");
            else setNotice("Payment captured and verified by LUVENZA. Your Order is marked Paid.");
            sessionStorage.removeItem(`luvenza-payment-key:${order._id}`);
            await load();
          } catch (reason) { setError(`${getErrorMessage(reason)} If the provider shows a completed payment, keep the receipt and contact the studio; do not pay again until this Order is refreshed.`); }
        },
        modal: { ondismiss: () => setNotice("Checkout closed. Your Order remains unpaid unless the backend confirms capture.") },
        theme: { color: "#6b3a59" }
      });
      checkout.on("payment.failed", event => setError(event?.error?.description || "Payment did not complete. You can retry this Order."));
      checkout.open();
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusyId(""); }
  }

  return <div className="space-y-6"><div className="flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-plum-600">Your studio journey</p><h1 className="page-title mt-2">My orders</h1><p className="muted mt-2">Follow approval, payment, tailoring and delivery in one place.</p></div><button className="btn-secondary" onClick={load}><RefreshCw size={15}/> Refresh</button></div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {orders.length ? <div className="space-y-4">{orders.map(order => <article className="panel p-5 sm:p-6" key={order._id}><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-stone-400">Order · {(order._id || "").slice(-8)}</p><h2 className="mt-1 font-display text-2xl text-plum-900">{order.status?.replaceAll("_", " ") || "Processing"}</h2><p className="mt-1 text-sm text-stone-500">Placed {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "recently"}</p></div><span className="rounded-full bg-plum-50 px-3 py-1 text-sm font-semibold text-plum-800">₹{Number(order.totalAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">{(order.items || []).map((item,index) => <div className="rounded-xl bg-stone-50 p-3 text-sm" key={`${item.productId}-${index}`}><p className="font-semibold text-plum-900">{item.productName}</p><p className="mt-1 text-stone-500">Size {item.selectedSize} · Qty {item.quantity}</p>{item.measurementSnapshot && <p className="mt-2 text-xs leading-5 text-stone-600">Measurements: {measurementSummary(item.measurementSnapshot)}</p>}</div>)}</div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4"><p className="flex items-center gap-2 text-xs text-stone-500"><PackageCheck size={15}/> Payment: {order.payment?.status || "not started"}{order.deliveryDetails?.trackingNote ? ` · ${order.deliveryDetails.trackingNote}` : ""}</p>{order.status === "Awaiting_Payment" && <button className="btn-primary" disabled={busyId === order._id} onClick={() => pay(order)}><CreditCard size={16}/>{busyId === order._id ? "Preparing checkout…" : "Pay securely"}</button>}</div>
    </article>)}</div> : <div className="panel p-10 text-center text-sm text-stone-500">{error ? "Orders could not be loaded." : "No Orders yet. Styles you place from the shopping bag will appear here."}</div>}
  </div>;
}
