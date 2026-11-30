# LUVENZA frontend

A responsive React + Vite frontend for the LUVENZA customer storefront and role-based studio workspaces. The public home page links to premium login and registration pages; after authentication, role guards render the corresponding workspace.

The customer collection uses bundled garment photographs, category/colour/size/price filters, size selection, wishlist and bag actions. The visual design studio lets customers choose fabric, colour, neckline, sleeves, pattern, embellishment and length while inspecting an illustrative 2D preview. Measurement profiles support editable standard-size body charts, custom values, saved profiles, units and illustrated guides. **Try on my design** opens the fitting room with the saved, owned design selected. The browser exports the garment illustration as a 1024×1280 PNG for local FASHN VTON inference; the customer normally uploads only their own photograph. Catalogue and separate garment photos are advanced alternatives. The rendered garment and AI output remain approximations of the design, especially for fabric texture and small details. Demo photograph credits and license: [`../docs/catalogue-assets.md`](../docs/catalogue-assets.md).

## Stack
- React 18 + Vite
- Tailwind CSS 3
- React Router DOM 7
- Axios with JWT request interceptor
- Zod validation
- Lucide React icons

## Run locally
1. Use Node.js 22, matching the backend setup.
2. Open this repository in VS Code and enter `luvenza-frontend`.
3. Install dependencies:
   ```bash
   npm.cmd ci
   ```
4. Copy `.env.example` to `.env` and update `VITE_API_URL` if needed:
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```
5. Start:
   ```bash
   npm.cmd run dev -- --configLoader runner
   ```
6. Create a production build:
   ```bash
   npm.cmd run build -- --configLoader runner
   ```

## Authentication contract
The frontend sends:
- `POST /api/auth/login` with `{ "email": "...", "password": "..." }`
- `POST /api/auth/register` with customer fields. It always sends `role: "customer"`; do not allow public users to register themselves as admin, tailor, or delivery partner.

The login response must contain both a JWT and a user object. Supported examples:
```json
{ "token": "JWT_VALUE", "user": { "_id": "...", "username": "Asha", "email": "asha@example.com", "role": "customer" } }
```
or:
```json
{ "data": { "token": "JWT_VALUE", "user": { "_id": "...", "role": "admin" } } }
```
Roles must exactly match backend values:
- `customer`
- `admin`
- `tailor`
- `deliver_partner`

JWT is stored in localStorage and automatically sent as `Authorization: Bearer <token>`. A 401 response clears the local session.

## Role access
- **Customer:** Shop and product details, search/size filters, Wishlist, Shopping Bag, checkout, verified Test Mode payment, Customizations, Measurements, Orders and delivery profile
- **Admin / Fashion Designer:** Studio dashboard, Orders, read-only Payment activity, Customers, Products, Categories, Tailors, Delivery Partners, Collections, Design Components, Templates and Customization review
- **Tailor:** Tailor dashboard, Assigned Orders, Profile, Availability, Reports
- **Delivery partner:** Delivery dashboard, My Deliveries, Profile, Availability, Reports

Frontend route guards improve navigation and user experience. They are not a security boundary. Keep `authMiddleware` and `authorizeRoles(...)` on every protected backend route.

## Backend endpoints used

All paths below are relative to `VITE_API_URL`.

### Shared authentication
- `POST /auth/login`
- `POST /auth/register`

### Customer
- `GET /products?catalogue=storefront`, `GET /products/:id`
- `GET|POST /wishlist`, `DELETE /wishlist/:productId`
- `GET|POST /cart`, `PUT|DELETE /cart/:itemId`
- `POST /orders` with an `Idempotency-Key`; `GET /orders/my-orders`
- `POST /payments/orders/:orderId/initiate` and `/verify`
- `GET|POST /measurements`
- `GET|POST /customizations`
- `GET /design-components?available=true`
- `GET|PUT /users/profile`

### Admin
- `GET /admin/dashboard/overview`
- `GET /admin/orders`
- `PATCH /admin/orders/:id/status`
- `PATCH /admin/orders/:id/assign-tailor` body `{ "tailorId": "..." }`
- `PATCH /admin/orders/:id/assign-delivery` body `{ "deliveryPartnerId": "..." }`
- `GET /admin/payments` (bounded, read-only summary; never exposes provider credentials)
- `GET /admin/customers`
- `PATCH /admin/customers/:id/status`
- `GET /admin/tailors`
- `PATCH /admin/tailors/:id/status`
- `GET /admin/delivery-partners`
- `PATCH /admin/delivery-partners/:id/status`
- `GET /admin/customizations`
- `PATCH /admin/customizations/:id/status`
- `GET|POST /products`
- `GET|POST /admin/categories`
- `GET|POST /collections`
- `GET|POST /design-components`
- `GET|POST /templates`

The Admin UI uses a generic action prompt for assignment IDs and status updates. Keep the `admin` role and all server-side role checks; frontend guards are not a security boundary.

### Tailor
- `GET /tailor/dashboard/overview`
- `GET /tailor/orders`
- `PATCH /tailor/orders/:id/progress` body `{ "note": "..." }`; this sends an assigned In_Production Order to Quality_Check
- `GET|PUT /tailor/profile`
- `PATCH /tailor/availability` body `{ "availabilityStatus": "available" }`
- `GET /tailor/dashboard/monthly-report?year=2026&month=11`

### Delivery partner
- `GET /delivery/dashboard/overview`
- `GET /delivery/orders`
- `PATCH /delivery/orders/:id/accept`
- `PATCH /delivery/orders/:id/reject` body `{ "reason": "..." }`
- `PATCH /delivery/orders/:id/status` body `{ "status": "Out_For_Delivery"|"Delivered", "trackingNote": "..." }` after the partner accepts the assignment
- `GET|PUT /delivery/profile`
- `PATCH /delivery/availability` body `{ "availabilityStatus": "available" }`
- `GET /delivery/dashboard/monthly-report?year=2026&month=11`

## Important backend integration notes
1. Keep the backend role values exactly as listed above. The frontend never trusts a role supplied during public registration.
2. The frontend assumes list endpoints return either an array directly or an object containing `data`, `items`, `results`, `orders`, `customizations`, `customers`, `tailors`, or `deliveryPartners`. Adjust the extraction helper if your controllers use another response shape.
3. The frontend assumes `GET /products` returns product documents with `productName`, `shortContent`, and `pricing.newPrice`.
4. Measurement payload fields are `profileName`, `height`, `bust`, `waist`, `hip`, `shoulder`, `sleeveLength`, `dressLength`, and `unit`.
5. Design component options are customer-selectable preferences; any additional price must be reviewed and confirmed by the studio before payment.
6. Virtual try-on uses the locally installed FASHN VTON model through the Express API. Run `npm.cmd run ai:setup` from `luvenza-backend` once; the fitting room reports unavailable until setup is complete. Successful previews are generated by a private Python child process and saved to the customer's design history.
7. Recommendations rank products by shared catalog text/features with a customer's wishlisted styles; they do not use an external model.
8. Do not expose all admin/tailor/delivery records to the browser. Return only the fields needed by the signed-in role, and always enforce ownership on the server.

## Folder structure
```text
src/
  components/       reusable tables, status badges, protected routes
  context/          authentication context
  layouts/          role-aware application shell and navigation
  pages/            login, customer, admin, tailor and delivery pages
  schemas/          Zod schemas
  services/         Axios instance and JWT interceptor
  App.jsx
  main.jsx
```

## Before testing
- Start your Express/MongoDB backend.
- Confirm CORS allows the Vite origin (usually `http://localhost:5173`).
- Confirm the login controller returns `{ token, user }`.
- Create staff accounts through the admin/database workflow; do not register staff through the public registration page.
- Use separate Postman accounts/tokens for customer, admin, tailor and delivery partner.

Homepage photography: [Pexels photograph 994517](https://www.pexels.com/photo/994517/), distributed under the [Pexels license](https://www.pexels.com/license/).

Frontend-only regression checks: `node --test tests/*.test.mjs`. Build: `npm.cmd run build -- --configLoader runner`.
