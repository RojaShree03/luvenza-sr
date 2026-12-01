# LUVENZA

LUVENZA is a MERN fashion storefront and studio workflow for customer shopping, garment customization, measurement profiles, order review, tailoring and delivery. Customer garment previews are rendered in the browser as configurable SVG illustrations. Express remains the only application API server.

## Local setup

Use Node.js 22. Configure `luvenza-backend/.env` from [`luvenza-backend/.env_example`](luvenza-backend/.env_example) and `luvenza-frontend/.env` from [`luvenza-frontend/.env.example`](luvenza-frontend/.env.example). Keep credentials local and untracked. Use Razorpay Test Mode credentials for payment testing.

In separate PowerShell terminals:

```powershell
cd luvenza-backend
npm.cmd ci
npm.cmd run dev
```

```powershell
cd luvenza-frontend
npm.cmd ci
npm.cmd run dev
```

The API defaults to `http://localhost:5000/api` and Vite to `http://localhost:5173`. Set backend `FRONTEND_URL` if the origin differs.

## Isolated local demonstration

The isolated `luvenza_integration_test` database is separate from the development `luvenza` database. Start the backend and frontend in separate terminals:

```powershell
cd luvenza-backend
$env:HOST = '127.0.0.1'
$env:PORT = '5101'
$env:FRONTEND_URL = 'http://localhost:5173'
npm.cmd run start:integration
```

```powershell
cd luvenza-frontend
$env:VITE_API_URL = 'http://127.0.0.1:5101/api'
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort --configLoader runner
```

The integration database contains synthetic published catalogue products. Public registration creates customer accounts only; create staff accounts through the trusted staff-management process. The storefront seed script accepts only `luvenza_integration_test` and inserts missing deterministic demo products without updating existing records.

## Customer design and garment preview

The storefront includes bundled catalogue photography, collection filters, wishlist, bag and order history. In the customization studio, fabric, colour, front and back neckline, sleeves, pattern, texture, waistline, hemline, closures, pockets, embellishment, buttons, length and silhouette selections update a live SVG garment illustration. Front and back views, undo, redo and reset are available. Saved designs reopen with their stored options and owned measurement profile. Measurement profiles remain available for sizing and garment visualization.

An expanded 48-piece academic catalogue is prepared locally across eight collections. It has not been published to Atlas. Run `node scripts/previewAcademicCatalogue.js` from `luvenza-backend` to validate the records and 17 local image assets without a database connection. See [`docs/catalogue-assets.md`](docs/catalogue-assets.md) for photo sources, licensing and exact publication limits.

The garment illustration is an SVG rendered in the customer browser. It needs no customer photograph, Python runtime, model download, cloud inference service or paid API. It is a design visualization and does not guarantee final fit. Catalogue image sources and licensing are documented in [`docs/catalogue-assets.md`](docs/catalogue-assets.md).

## Architecture and deployment

React, Vite and Axios call the Express API. Express owns authentication, authorization, MongoDB/Mongoose operations and verified Razorpay payments. SVG rendering is part of the frontend; no second API server is used.

The prepared Vercel and Render academic demonstration configuration and manual setup instructions are in [`docs/zero-cost-deployment.md`](docs/zero-cost-deployment.md). Do not provision or seed `luvenza_demo` until its required database-write approval is given. Deployment is not performed by local startup commands.

## Tests

```powershell
cd luvenza-backend
npm.cmd test
npm.cmd run test:integration
```

The offline backend suite does not connect to MongoDB or Razorpay. Read [`luvenza-backend/docs/integration-testing.md`](luvenza-backend/docs/integration-testing.md) before running the opt-in integration suite.

```powershell
cd luvenza-frontend
npm.cmd test
npm.cmd run build -- --configLoader runner
```

Refund and cancellation management are outside the current release scope. Historical payment, order and try-on data is not removed by the frontend migration.
