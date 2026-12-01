import ResourcePage,{statusColumn} from "../components/ResourcePage";
import StatusBadge from "../components/StatusBadge";
import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import api,{getErrorMessage} from "../services/api";
import { measurementSummary } from "../data/measurementCharts.mjs";

export function AdminOrders(){return <ResourcePage title="Order management" endpoint="/admin/orders" description="Approve paid Orders, update production progress and assign staff." columns={[
 {key:"_id",label:"Order",render:r=>(r._id||"").slice(-8)},
 {key:"customerId",label:"Customer",render:r=>r.customerId?.name||r.customerId?.email||"—"},
 {key:"totalAmount",label:"Amount",render:r=>`₹${r.totalAmount??"—"}`},
 {key:"items",label:"Garment measurements",render:r=><div className="space-y-2">{(r.items||[]).map((item,index)=><div key={index}><strong className="text-xs">{item.productName||"Garment"} · {item.selectedSize}</strong><p className="text-xs text-stone-600">{item.measurementSnapshot?measurementSummary(item.measurementSnapshot):"No measurements attached"}</p></div>)}</div>},
 statusColumn,
 {key:"assignedTailor",label:"Tailor",render:r=>r.assignedTailor?.name||"Unassigned"},
 {key:"assignedDeliveryPartner",label:"Delivery partner",render:r=>r.assignedDeliveryPartner?.name||"Unassigned"}
]} actions={[
 {label:"Approve",path:"/status",fields:[{name:"status",label:"Set status to Approved",defaultValue:"Approved"}],when:r=>["Pending","Awaiting_Approval"].includes(r.status)},
 {label:"Request payment",path:"/status",fields:[{name:"status",label:"Set status to Awaiting_Payment",defaultValue:"Awaiting_Payment"}],when:r=>r.status==="Approved"},
 {label:"Assign tailor",path:"/assign-tailor",fields:[{name:"tailorId",label:"Tailor User ID"}],when:r=>r.status==="Paid"&&!r.assignedTailor},
 {label:"Approve quality check",path:"/status",fields:[{name:"status",label:"Set status to Ready_For_Dispatch",defaultValue:"Ready_For_Dispatch"}],when:r=>r.status==="Quality_Check"},
 {label:"Assign delivery",path:"/assign-delivery",fields:[{name:"deliveryPartnerId",label:"Delivery partner User ID"}],when:r=>r.status==="Ready_For_Dispatch"&&!r.assignedDeliveryPartner},
]}/>;}

export function AdminCustomers(){return <ResourcePage title="Customer management" endpoint="/admin/customers" description="View customer accounts and manage account status." columns={[
 {key:"name",label:"Name"},{key:"email",label:"Email"},{key:"phone",label:"Phone"},
 {key:"isActive",label:"Account",render:r=><StatusBadge status={r.isActive?"active":"inactive"}/>}
]} actions={[
 {label:"Activate / deactivate",path:"/status",fields:[{name:"isActive",label:"Set active? Enter true or false"}]}
]}/>;}

export function AdminTailors(){return <ResourcePage title="Tailor management" endpoint="/admin/tailors" description="Manage approved tailoring staff and availability." columns={[
 {key:"_id",label:"User ID"},
 {key:"name",label:"Name"},{key:"email",label:"Email"},
 {key:"professionalDetails",label:"Specialization",render:r=>r.professionalDetails?.specialization||"—"},
 {key:"availabilityStatus",label:"Availability"},{key:"isApproved",label:"Approved",render:r=>r.isApproved?"Yes":"No"}
]} actions={[{label:"Update status",path:"/status",fields:[{name:"isActive",label:"Active? true / false"},{name:"isApproved",label:"Approved? true / false"}]}]}/>;}

export function AdminDeliveryPartners(){return <ResourcePage title="Delivery partners" endpoint="/admin/delivery-partners" description="Manage delivery accounts, approval and availability." columns={[
 {key:"_id",label:"User ID"},
 {key:"name",label:"Name"},{key:"email",label:"Email"},
 {key:"deliveryDetails",label:"Vehicle",render:r=>r.deliveryDetails?.vehicleType||"—"},
 {key:"availabilityStatus",label:"Availability"},{key:"isApproved",label:"Approved",render:r=>r.isApproved?"Yes":"No"}
]} actions={[{label:"Update status",path:"/status",fields:[{name:"isActive",label:"Active? true / false"},{name:"isApproved",label:"Approved? true / false"}]}]}/>;}

export function AdminCustomizations(){return <ResourcePage title="Customization review" endpoint="/admin/customizations" description="Review customer designs before approval and tailor assignment." columns={[
 {key:"_id",label:"Request",render:r=>(r._id||"").slice(-8)},
 {key:"customizationName",label:"Design"},
 {key:"userId",label:"Customer",render:r=>r.userId?.name||"—"},
 statusColumn
]} actions={[
 {label:"Approve",path:"/status",method:"patch",fields:[{name:"status",label:"Status (customer_confirmed / approved)"},{name:"estimatedCost",label:"Estimated cost",type:"number"}]},
 {label:"Reject",path:"/status",fields:[{name:"status",label:"Status (rejected)"},{name:"reason",label:"Reason"}]}
]}/>;}

export function AdminCollections(){return <ResourcePage title="Collections" endpoint="/collections" description="Publish curated boutique collections." allowCreate createFields={[
 {name:"name",label:"Collection name"},{name:"description",label:"Description"},{name:"coverImage",label:"Cover image URL"},{name:"category",label:"Category ID"}
]} columns={[{key:"name",label:"Name"},{key:"description",label:"Description"},{key:"isActive",label:"Active",render:r=>r.isActive?"Yes":"No"}]} actions={[
 {label:"Edit",method:"put",fields:[{name:"name",label:"Collection name"},{name:"description",label:"Description"},{name:"coverImage",label:"Cover image URL"}]},
 {label:"Delete",method:"delete"}
]}/>;}

export function AdminComponents(){return <ResourcePage title="Design components" endpoint="/design-components" description="Manage fabric, color, sleeve, neckline and embellishment choices." allowCreate createFields={[
 {name:"name",label:"Component name"},{name:"type",label:"Type",options:["fabric","color","sleeve","neck","pattern","embellishment","other"]},{name:"image",label:"Image URL"},{name:"description",label:"Description"},{name:"additionalCost",label:"Additional cost",type:"number"}
]} columns={[{key:"name",label:"Name"},{key:"type",label:"Type"},{key:"additionalCost",label:"Extra cost"},{key:"isAvailable",label:"Available",render:r=>r.isAvailable?"Yes":"No"}]}/>;}

export function AdminTemplates(){return <ResourcePage title="Clothing templates" endpoint="/templates" description="Create base outfit templates customers can personalize." allowCreate createFields={[
 {name:"name",label:"Template name"},{name:"description",label:"Description"},{name:"category",label:"Category ID"},{name:"image",label:"Image URL"},{name:"basePrice",label:"Base price",type:"number"}
]} columns={[{key:"name",label:"Name"},{key:"description",label:"Description"},{key:"basePrice",label:"Base price"},{key:"isActive",label:"Active",render:r=>r.isActive?"Yes":"No"}]}/>;}

export function AdminCategories(){return <ResourcePage title="Product categories" endpoint="/admin/categories" description="Organize the collection with clear customer-facing category details." allowCreate createFields={[
 {name:"name",label:"Category name"},{name:"description",label:"Description",required:false},{name:"image",label:"Image URL",required:false}
]} columns={[{key:"name",label:"Name"},{key:"description",label:"Description"},{key:"isActive",label:"Status",render:r=>r.isActive?"Active":"Inactive"}]} actions={[
 {label:"Edit",method:"put",fields:[{name:"name",label:"Category name"},{name:"description",label:"Description"},{name:"image",label:"Image URL"}]},
 {label:"Deactivate",method:"delete",when:r=>r.isActive!==false}
]}/>;}

export function AdminPayments(){return <ResourcePage title="Payment activity" endpoint="/admin/payments" description="Read-only monitoring of server-verified payment attempts. Provider credentials and full provider identifiers are not shown." columns={[
 {key:"_id",label:"Payment",render:r=>(r._id||"").slice(-8)},
 {key:"orderId",label:"Order",render:r=>(String(r.orderId||"")).slice(-8)},
 {key:"customerId",label:"Customer",render:r=>(String(r.customerId||"")).slice(-8)},
 {key:"amountMinor",label:"Amount",render:r=>`${r.currency||"INR"} ${(Number(r.amountMinor||0)/100).toFixed(2)}`},
 {key:"attemptNumber",label:"Attempt"},{key:"status",label:"Status",render:r=><StatusBadge status={r.status}/>},
 {key:"createdAt",label:"Created",render:r=>r.createdAt?new Date(r.createdAt).toLocaleString():"—"}
]}/>;}

export function AdminProducts(){
 const empty={productName:"",description:"",price:"",strikePrice:"",sizes:"XS, S, M, L, XL",features:"",shortContent:"",catalogueVisibility:"unlisted",category:"dress",image:"",imageAlt:"",colorName:"",colorHex:""};
 const [products,setProducts]=useState([]);const [form,setForm]=useState(empty);const [editing,setEditing]=useState("");const [open,setOpen]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [message,setMessage]=useState("");const [query,setQuery]=useState("");
 const load=useCallback(async()=>{setError("");try{const response=await api.get("/products");const data=response.data?.data??response.data;setProducts(Array.isArray(data)?data:(data.products||[]));}catch(e){setError(getErrorMessage(e));}},[]);
 useEffect(()=>{load();},[load]);
 function startEdit(product){setEditing(product._id);setForm({productName:product.productName||"",description:product.longDescription||"",price:String(product.pricing?.newPrice??""),strikePrice:String(product.pricing?.strikePrice??product.pricing?.newPrice??""),sizes:(product.availableSizes||[]).join(", "),features:(product.features||[]).join(", "),shortContent:(product.shortContent||[]).join(", "),catalogueVisibility:product.catalogueVisibility||"unlisted",category:product.category||"dress",image:product.image||"",imageAlt:product.imageAlt||"",colorName:product.colors?.[0]?.name||"",colorHex:product.colors?.[0]?.hex||""});setOpen(true);}
 function reset(){setForm(empty);setEditing("");setOpen(false);}
 async function submit(event){event.preventDefault();setBusy(true);setError("");setMessage("");const price=Number(form.price),strike=Number(form.strikePrice);const split=value=>value.split(",").map(item=>item.trim()).filter(Boolean);if(!Number.isFinite(price)||price<=0||!Number.isFinite(strike)||strike<price){setError("Enter a positive price and a strike price that is at least the selling price.");setBusy(false);return;}if(form.catalogueVisibility==="storefront"&&(!form.image||!form.imageAlt||!form.colorName||!/^#[0-9a-fA-F]{6}$/.test(form.colorHex))){setError("Published products need a local photo, image description and a named colour with a six-digit hex value.");setBusy(false);return;}const payload={productName:form.productName.trim(),pricing:{newPrice:price,strikePrice,discountPercentage:strike?Math.max(0,Math.round((strike-price)/strike*100)):0},shortContent:split(form.shortContent),features:split(form.features),availableSizes:split(form.sizes),longDescription:form.description.trim(),catalogueVisibility:form.catalogueVisibility,category:form.category,image:form.image.trim(),imageAlt:form.imageAlt.trim(),colors:form.colorName.trim()?[{name:form.colorName.trim(),hex:form.colorHex.trim()}]:[]};if(!payload.productName||!payload.longDescription||!payload.availableSizes.length){setError("Name, description and at least one size are required.");setBusy(false);return;}try{if(editing){await api.put(`/products/${editing}`,payload);setMessage("Product updated.");}else{await api.post("/products",payload);setMessage("Product created.");}reset();await load();}catch(e){setError(getErrorMessage(e));}finally{setBusy(false);}}
 const filtered=products.filter(product=>`${product.productName} ${product.longDescription}`.toLowerCase().includes(query.toLowerCase()));
 return <div className="space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="page-title">Product catalogue</h1><p className="muted mt-2">Manage the styles and sizes customers can shop.</p></div><div className="flex gap-2"><button className="btn-secondary" onClick={load}><RefreshCw size={15}/> Refresh</button><button className="btn-primary" onClick={()=>{reset();setOpen(true);}}><Plus size={16}/> Add product</button></div></div>{error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{message&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
 {open&&<form onSubmit={submit} className="panel grid gap-4 p-5 md:grid-cols-2"><div><label className="field-label">Product name</label><input className="field" required value={form.productName} onChange={e=>setForm({...form,productName:e.target.value})}/></div><div className="grid grid-cols-2 gap-3"><div><label className="field-label">Price</label><input className="field" type="number" step="0.01" min="0.01" required value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></div><div><label className="field-label">List price</label><input className="field" type="number" step="0.01" min="0.01" required value={form.strikePrice} onChange={e=>setForm({...form,strikePrice:e.target.value})}/></div></div><div><label className="field-label">Available sizes (comma separated)</label><input className="field" required value={form.sizes} onChange={e=>setForm({...form,sizes:e.target.value})}/></div><div><label className="field-label">Highlights (comma separated)</label><input className="field" value={form.features} onChange={e=>setForm({...form,features:e.target.value})}/></div><div className="md:col-span-2"><label className="field-label">Short details (comma separated)</label><input className="field" value={form.shortContent} onChange={e=>setForm({...form,shortContent:e.target.value})}/></div><div><label htmlFor="catalogue-visibility" className="field-label">Customer catalogue</label><select id="catalogue-visibility" className="field" value={form.catalogueVisibility} onChange={e=>setForm({...form,catalogueVisibility:e.target.value})}><option value="unlisted">Unlisted</option><option value="storefront">Published</option></select></div><div><label htmlFor="catalogue-category" className="field-label">Garment category</label><select id="catalogue-category" className="field" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option value="dress">Dress</option><option value="top">Top or blouse</option><option value="trousers">Trousers</option></select></div><div><label htmlFor="catalogue-image" className="field-label">Local product image path</label><input id="catalogue-image" className="field" placeholder="/images/catalogue/example.jpg" value={form.image} onChange={e=>setForm({...form,image:e.target.value})}/></div><div><label htmlFor="catalogue-image-alt" className="field-label">Image description</label><input id="catalogue-image-alt" className="field" value={form.imageAlt} onChange={e=>setForm({...form,imageAlt:e.target.value})}/></div><div><label htmlFor="catalogue-colour-name" className="field-label">Photo colour name</label><input id="catalogue-colour-name" className="field" value={form.colorName} onChange={e=>setForm({...form,colorName:e.target.value})}/></div><div><label htmlFor="catalogue-colour-hex" className="field-label">Photo colour hex</label><input id="catalogue-colour-hex" className="field" placeholder="#50243B" value={form.colorHex} onChange={e=>setForm({...form,colorHex:e.target.value})}/></div><p className="md:col-span-2 text-xs text-stone-600">Only publish reviewed products with a bundled photograph. Integration fixtures and unfinished products stay unlisted. The garment preview updates with the selected design details.</p><div className="md:col-span-2"><label className="field-label">Description</label><textarea className="field" rows="3" required value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></div><div className="flex gap-2 md:col-span-2"><button disabled={busy} className="btn-primary">{busy?"Saving…":editing?"Save product":"Create product"}</button><button type="button" className="btn-secondary" onClick={reset}>Cancel</button></div></form>}
 <div className="panel p-4"><input className="field mb-4" aria-label="Search products" placeholder="Search product catalogue" value={query} onChange={e=>setQuery(e.target.value)}/><div className="table-wrap"><table className="w-full min-w-[700px] border-collapse"><thead><tr><th>Product</th><th>Sizes</th><th>Price</th><th>Highlights</th><th>Actions</th></tr></thead><tbody>{filtered.length?filtered.map(product=><tr key={product._id}><td><p className="font-semibold">{product.productName}</p><p className="text-xs text-stone-500">{product.longDescription}</p></td><td>{(product.availableSizes||[]).join(", ")}</td><td>₹{product.pricing?.newPrice??"—"}</td><td>{(product.features||[]).slice(0,3).join(", ")}</td><td><button className="btn-secondary !px-3 !py-1.5" onClick={()=>startEdit(product)}>Edit</button></td></tr>):<tr><td colSpan="5" className="py-10 text-center text-stone-400">No matching products.</td></tr>}</tbody></table></div></div></div>;
}
