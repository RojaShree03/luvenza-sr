# LUVENZA

LUVENZA is a made-to-measure fashion storefront and studio workflow built with React, Express and MongoDB. It supports customer shopping and customization, admin/design review, verified Razorpay payments, tailoring progress and delivery tracking.

## Local setup

Use Node.js 22. Configure `luvenza-backend/.env` from [`luvenza-backend/.env_example`](luvenza-backend/.env_example) and `luvenza-frontend/.env` from [`luvenza-frontend/.env.example`](luvenza-frontend/.env.example). Keep real credentials local and untracked. For payment testing, use Razorpay Test Mode credentials only.

In separate terminals:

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

The API defaults to `http://localhost:5000/api`; Vite defaults to `http://localhost:5173`. Set `FRONTEND_URL` on the backend if the frontend origin differs. Do not expose the backend publicly without deployment review.

## Isolated local demo

Use the existing `luvenza-backend/.env.integration` configuration and provisioned `luvenza_integration_test` database. Start the API and storefront in separate PowerShell terminals from the repository root.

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

Open `http://localhost:5173`. Use the owner-provided synthetic staff credentials. A customer can register at `/register`; do not assume the seed script's password matches previously created accounts. Public registration creates customers only.

The final acceptance instance uses API `http://127.0.0.1:5103/api` and storefront `http://127.0.0.1:5177`. To reproduce that instance, use the commands above with `PORT=5103`, `FRONTEND_URL=http://127.0.0.1:5177`, `VITE_API_URL=http://127.0.0.1:5103/api`, and Vite `--port 5177`. The existing instances remain running for manual demonstration; do not start another process on an occupied port.

The isolated integration database already has seven published demonstration garments. For a fresh `luvenza_integration_test` database only, run `node scripts/seedStorefrontDemo.js` from `luvenza-backend` after provisioning and while other writers are stopped. This script refuses any database with a different name and does not update existing products. The admin product editor can explicitly publish a product after a bundled image, description and colour are supplied. Unlisted integration fixtures stay out of the customer collection. Photo credits and licensing are in [`docs/catalogue-assets.md`](docs/catalogue-assets.md).

Customers can browse the photographed catalogue, filter by category, colour, size and price, save a wishlist item, select a size and add to the bag. The design studio has visual finishing choices and a live illustrative 2D preview. The measurement page offers an editable demo size chart, custom inputs, saved profiles, centimetres and inches, and illustrated guides. Saved designs open directly in the virtual fitting room, which renders their selected garment as a flat-lay PNG. Catalogue and manually uploaded garment photos remain advanced alternatives.

## Local virtual try-on

From `luvenza-backend`, run `npm.cmd run ai:setup` once, then use the isolated API and storefront startup commands above. On a compatible NVIDIA CUDA machine use `npm.cmd run ai:setup -- --cuda`. Setup detects an NVIDIA driver and prefers CUDA. Use `-- --cpu` to select CPU explicitly. A CUDA environment also runs on CPU if the GPU is unavailable at inference time. Setup needs Git, a Python launcher with pip, network access for the free weights, and several GB of disk space. It installs its own Python 3.11 environment in local application data. No API key is required.

Save a design in **My Customizations**, then choose **Try on my design**. The fitting room loads that owned design and renders its saved fabric, colour, neckline, sleeve, pattern, embellishment and length choices into a 1024x1280 PNG on a plain background. Upload only your own photograph. The rendered garment and your photograph are sent to Express; advanced options allow a catalogue garment or a separate flat-lay photo. The design image is an illustration, so the generated fit, texture and fine details may differ from the saved choices. Express authenticates the customer and stores successful previews in their design history. A private Python child runs the pretrained [FASHN VTON inference pipeline](https://github.com/fashn-AI/fashn-vton-1.5) with offline model loading. One inference runs at a time. CUDA jobs have a 15-minute deadline; slower CPU jobs have a 30-minute deadline and use fewer sampling steps.

The browser and Express allow 46 minutes for the CUDA attempt plus a possible CPU fallback. Uploads have a separate 60-second limit and a 5 MB limit per photo. The form disables repeated submissions, and the API rejects concurrent jobs. Each owned design permits three successful previews. Use **Saved previews** or **Refresh history** to retrieve results after reloading the page. Source photos and inference working files are temporary; generated previews remain in the customer's MongoDB history.

The current execution host exposes Intel UHD graphics and CPU-only PyTorch. Genuine CPU output was verified; CUDA on the owner's RTX 4060 remains to be checked on that machine using `nvidia-smi` and `npm.cmd run ai:setup -- --cuda`. No new installation is needed on the current host.

## Application architecture

React and Axios call the Express API. Express owns authentication, role and ownership checks, MongoDB/Mongoose operations, Razorpay verification, request limits and preview history. Express starts one private Python process using Node `child_process.spawn` for FASHN VTON inference and stops it on timeout or client cancellation. Python receives local image paths and model settings, runs inference offline, and returns a JPEG through a temporary file. It has no HTTP server and receives no database or payment credentials.

Keep model weights and the Python environment in local application data. Git excludes environment secrets, virtual environments, model binaries, uploads, private acceptance scripts and generated try-on images. The reviewable acceptance and commit proposal is in [`docs/final-acceptance.md`](docs/final-acceptance.md).

The current repository status, exact commit file list and approval commands are in [`docs/git-reconciliation.md`](docs/git-reconciliation.md). Razorpay acceptance is now being handled manually by the project owner; no further automated payment testing is part of repository preparation.

## Demonstration flow

1. Register a customer, add a delivery address in **Profile**, and save a measurement profile.
2. Search the catalogue, save a wishlist item, choose a size and add a product or customization to the bag.
3. Place an Order. An Admin/Designer reviews and approves it, then moves it to **Awaiting Payment**.
4. The customer starts Razorpay Checkout from **My Orders**. The backend verifies the provider signature and captured payment before marking the Order paid.
5. The Admin assigns a Tailor. The Tailor sends production to quality review; the Admin approves dispatch and assigns a Delivery Partner.
6. The Delivery Partner accepts the assignment, records tracking progress and marks the Order delivered.

Create admin, tailor and delivery accounts through the trusted staff-management process; public registration creates customers only. Backend role checks remain authoritative.

## Tests and builds

```powershell
cd luvenza-backend
npm.cmd test
npm.cmd run test:integration
```

The offline backend suite does not connect to MongoDB or Razorpay. The opt-in payment integration suite uses only `luvenza_integration_test`; read [`luvenza-backend/docs/integration-testing.md`](luvenza-backend/docs/integration-testing.md) before provisioning or running it.

```powershell
cd luvenza-frontend
npm.cmd run build -- --configLoader runner
node --test tests/*.test.mjs
```

## Current capability notes

- Payment checkout requires Test Mode credentials and backend verification. A browser success callback alone never marks an Order paid.
- Product recommendations use content overlap with customer wishlisted products.
- Virtual try-on uses the locally installed model. The fitting room reports availability from Express and removes temporary input photos after processing.
- Refund and cancellation management are outside this release scope.
- Deployment is not performed by these local commands. Configure production secrets, MongoDB access, HTTPS, CORS and hosting separately before release.
