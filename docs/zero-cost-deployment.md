# LUVENZA Academic Demo Deployment (₹0)

This is a non-commercial academic and portfolio demo. Vercel Hobby permits personal/non-commercial use under its current terms. Render Free is for preview and hobby use; it is not production service. Do not use this setup for commercial transactions, real customer data, or live payments. Limits and account eligibility can change; reviewed 30 November 2026.

## Prepared configuration

- `luvenza-frontend/vercel.json`: Vite build output and React Router SPA fallback.
- `render.yaml`: Node/Express service under `luvenza-backend`, Node 22, free plan, generated JWT secret, required secret prompts, `DEMO_MODE=1`, and `ALLOW_DEMO_SEED=0`. Build/start install only the backend npm dependencies.
- In `DEMO_MODE=1`, the backend refuses to start unless MongoDB URI targets exactly `luvenza_demo` and Razorpay key ID begins `rzp_test_`. Mongoose automatic collection/index creation is disabled. Application routes still use Express and MongoDB as usual.
- The demo provisioning script derives collections and indexes from active model schemas, excluding the retired try-on collection. It checks unique-index conflicts, never drops indexes or records, and requires both `--apply` and `ACADEMIC_DEMO_DB_WRITE_APPROVED=1` before writes. Its default mode is a no-network dry run; `--verify` connects read-only. Both provisioning and seeding verify that the connected user has only `readWrite` on `luvenza_demo`.
- The synthetic data seed requires `ALLOW_DEMO_SEED=1`, `ACADEMIC_DEMO_DB_WRITE_APPROVED=1`, a `DEMO_SEED_PASSWORD` of at least 16 characters, and an exact `luvenza_demo` URI. It is disabled under `NODE_ENV=production`, uses fixed synthetic records with insert-only updates, and never prints the password. Synthetic role accounts are `admin@luvenza.demo`, `customer1@luvenza.demo` through `customer3@luvenza.demo`, `tailor@luvenza.demo`, and `delivery@luvenza.demo`; the seed operator privately chooses the shared password.

## Free-tier behavior

- Vercel Hobby is limited to personal and non-commercial projects. Check the account's current included usage before importing the repository. See [Hobby plan](https://vercel.com/docs/plans/hobby) and [Terms](https://vercel.com/legal/terms).
- Render Free is preview/hobby only, not production. It has 512 MB RAM, sleeps after 15 idle minutes and takes about a minute to wake, has an ephemeral filesystem, no persistent disk, and 750 free instance-hours/workspace/month. It may restart or suspend services at usage limits. No payment method or paid upgrade is needed; leave billing disabled and accept suspension at free limits. [Render Free limits](https://render.com/docs/free).
- Atlas Free provides 512 MB storage with shared CPU/RAM, supported-region restrictions, no private endpoint/peering, and backups only in private preview. [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [pricing](https://www.mongodb.com/pricing).
- Render Free blocks outbound SMTP ports 25, 465, and 587. Email-based forgot-password delivery is unavailable on this configuration unless an approved compatible delivery method is added. Do not add paid email service.

## Storefront media and garment preview

- Storefront imagery is bundled under `luvenza-frontend/public/images/catalogue/` and deployed as static frontend assets. The admin editor stores image URLs/paths rather than uploading files; adding a photo requires a frontend deploy.
- The configurable SVG garment illustration renders entirely in the customer's browser. No external rendering service is required.
- The saved-design preview does not ask for customer photographs or store generated results. Atlas Free storage is used only for application records and customer-selected designs/measurements; keep academic demo records synthetic and do not enter sensitive personal information.

## Manual dashboard setup

### 1. GitHub and Vercel

1. Sign in to Vercel and import the intended GitHub repository.
2. Select branch `Roja-Shree` as the Production Branch.
3. Set Root Directory to `luvenza-frontend` and leave “Include files outside the root directory” disabled. The Vercel project will use `luvenza-frontend/vercel.json`.
4. After the Render service has a URL, add only this frontend environment variable in Vercel **Production**: `VITE_API_URL=https://<render-service>.onrender.com/api`.
5. Do not add MongoDB, JWT, Razorpay or email secrets to Vercel or any `VITE_` variable. Use the Vercel `*.vercel.app` domain; do not buy a domain.

### 2. New Atlas demo database

1. Create a new Atlas project/Free cluster for the academic demo; do not select either existing `luvenza` or `luvenza_integration_test` cluster/database.
2. Create a new database user with exactly one database role: `readWrite` on `luvenza_demo`. Do not grant `readWriteAnyDatabase`, `atlasAdmin`, `dbAdmin`, or a role on `luvenza` or `luvenza_integration_test`. Use a unique strong password and TLS. The database appears when collections are first created.
3. Render Free has no fixed outbound IP and Atlas Free has no private endpoint. Review Atlas Network Access before adding any broad IP rule. If `0.0.0.0/0` is the only option, that exposes the cluster network surface; proceed only with the database-scoped least-privilege user and strong credential. Never grant `readWriteAnyDatabase` or admin roles.
4. Keep the Atlas URI in a local environment variable and Render secret UI only; never save it in Git or paste it into Vercel.

### 3. Render

1. Sign in to Render with GitHub and create a Blueprint instance from repository branch `Roja-Shree`, selecting the root `render.yaml`.
2. Choose the declared Free plan. Do not attach a disk, change to a paid plan, add a payment method or enable paid billing.
3. Enter prompted secret values only in Render: `MONGODB_URI` (restricted user, database path exactly `/luvenza_demo`), `FRONTEND_URL` (exact Vercel origin, scheme + host only), Razorpay Test Mode key ID (`rzp_test_...`), Test Mode key secret, Test Mode webhook secret, and `RAZORPAY_MAX_AMOUNT_PAISE` (safe integer at least 100). The Blueprint generates `JWT_SECRET`; keep `DEMO_MODE=1` and `ALLOW_DEMO_SEED=0`.
4. Render Blueprint `sync: false` values are requested during initial creation only. Later secret changes must be entered in the Render service Environment page, not in `render.yaml`.
5. `PORT` is supplied by Render; leave `HOST` unset. CORS allows only the exact `FRONTEND_URL` origin. The Blueprint checks `GET /health` after database readiness succeeds at startup.

## Database approval gate and commands

Do not run `--apply` or seed until the owner explicitly approves writes to `luvenza_demo` after reviewing the isolated user, URI target, exact contracts, backup/recovery expectations and free storage. No database credential is currently embedded in this repository. These scripts reject other database names.

From PowerShell in `luvenza-backend`, first review the no-network dry run:

```powershell
npm.cmd run demo:provision
```

For a connection-backed, read-only check, set `ACADEMIC_DEMO_MONGODB_URI` for the current terminal to the restricted `/luvenza_demo` URI, then run:

```powershell
npm.cmd run demo:verify
```

Only after explicit database-write approval, set `ACADEMIC_DEMO_DB_WRITE_APPROVED=1` for the current terminal and run:

```powershell
npm.cmd run demo:provision -- --apply
```

Then seed synthetic users/products/orders with `NODE_ENV=development`, `ALLOW_DEMO_SEED=1`, the same explicit write-approval flag, the same restricted `MONGODB_URI`, and a private `DEMO_SEED_PASSWORD` (16+ characters):

```powershell
npm.cmd run seed:demo
```

Do not put secrets directly into shell history or print them. Remove the temporary environment variables after use. The database scripts do not touch historical records because they only accept `luvenza_demo`.

## Order of deployment

1. Complete dashboard setup, but don't deploy yet.
2. Run dry-run and read-only database verification. Get separate explicit approval before index/collection writes or synthetic data seeding.
3. Provision and verify indexes/collections, then seed only synthetic records after approval.
4. Deploy Render with Test Mode secrets and the isolated URI. Confirm `GET /health` returns HTTP 200 and that `DEMO_MODE` restrictions are active.
5. Set Vercel `VITE_API_URL` to Render `/api`, deploy the frontend, then set Render `FRONTEND_URL` to the final Vercel origin and redeploy Render.
6. Verify CORS, catalogue, account registration, orders and the browser-rendered garment preview. Razorpay remains Test Mode; payment verification is manual and is not part of this procedure.

Deployment is a **non-commercial demo only**. Free-tier quotas, cold starts, lack of durable media storage, SMTP restrictions, shared Atlas resources and the potential need for broad Atlas network allowlisting are accepted demo limitations. This setup is not suitable for commercial use or real customer data.
