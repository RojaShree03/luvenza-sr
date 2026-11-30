import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./layouts/AppLayout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Unauthorized from "./pages/Unauthorized";
import Home from "./pages/Home";
import { useAuth } from "./context/AuthContext";
import ShopPage from "./pages/VisualShopPage";
import { CartPage, ProductDetails, WishlistPage } from "./pages/CommercePages";
import CustomerOrdersPage from "./pages/CustomerOrdersPage";
import CustomerProfilePage from "./pages/CustomerProfilePage";
import Measurements from "./pages/MeasurementsPage";
import CustomizationStudio from "./pages/VisualCustomizationStudio";
import VirtualTryOnPage from "./pages/VirtualTryOnPage";
import { AdminOrders,AdminCustomers,AdminTailors,AdminDeliveryPartners,AdminCustomizations,AdminCollections,AdminComponents,AdminTemplates,AdminProducts,AdminCategories,AdminPayments } from "./pages/AdminPages";
import { TailorOrders,DeliveryOrders,ProfilePage,Availability,MonthlyReport } from "./pages/StaffPages";

function RoleHome() {
 const { user } = useAuth();
 return user?.role === 'customer' ? <Navigate to="/app/shop" replace/> : <Dashboard/>;
}

export default function App(){
 return <Routes>
  <Route path="/" element={<Home/>}/>
  <Route path="/login" element={<Login/>}/>
  <Route path="/register" element={<Register/>}/>
  <Route path="/unauthorized" element={<Unauthorized/>}/>
  <Route element={<ProtectedRoute/>}>
   <Route path="/app" element={<AppLayout/>}>
    <Route index element={<RoleHome/>}/>
    <Route element={<ProtectedRoute roles={["customer"]}/>}>
     <Route path="shop" element={<ShopPage/>}/>
     <Route path="products/:id" element={<ProductDetails/>}/>
     <Route path="cart" element={<CartPage/>}/>
     <Route path="wishlist" element={<WishlistPage/>}/>
     <Route path="customizations" element={<CustomizationStudio/>}/>
     <Route path="try-on" element={<VirtualTryOnPage/>}/>
     <Route path="measurements" element={<Measurements/>}/>
     <Route path="orders" element={<CustomerOrdersPage/>}/>
     <Route path="profile" element={<CustomerProfilePage/>}/>
    </Route>
    <Route element={<ProtectedRoute roles={["admin"]}/>}>
     <Route path="admin/orders" element={<AdminOrders/>}/>
     <Route path="admin/customers" element={<AdminCustomers/>}/>
     <Route path="admin/tailors" element={<AdminTailors/>}/>
     <Route path="admin/delivery-partners" element={<AdminDeliveryPartners/>}/>
     <Route path="admin/customizations" element={<AdminCustomizations/>}/>
     <Route path="admin/collections" element={<AdminCollections/>}/>
     <Route path="admin/design-components" element={<AdminComponents/>}/>
     <Route path="admin/templates" element={<AdminTemplates/>}/>
     <Route path="admin/products" element={<AdminProducts/>}/>
     <Route path="admin/categories" element={<AdminCategories/>}/>
     <Route path="admin/payments" element={<AdminPayments/>}/>
    </Route>
    <Route element={<ProtectedRoute roles={["tailor"]}/>}>
     <Route path="tailor/orders" element={<TailorOrders/>}/>
     <Route path="tailor/profile" element={<ProfilePage kind="tailor"/>}/>
     <Route path="tailor/availability" element={<Availability/>}/>
     <Route path="tailor/reports" element={<MonthlyReport kind="tailor"/>}/>
    </Route>
    <Route element={<ProtectedRoute roles={["deliver_partner"]}/>}>
     <Route path="delivery/orders" element={<DeliveryOrders/>}/>
     <Route path="delivery/profile" element={<ProfilePage kind="delivery"/>}/>
     <Route path="delivery/availability" element={<Availability/>}/>
     <Route path="delivery/reports" element={<MonthlyReport kind="delivery"/>}/>
    </Route>
   </Route>
  </Route>
  <Route path="*" element={<Navigate to="/login" replace/>}/>
 </Routes>;
}
