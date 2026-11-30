# LUVENZA final acceptance

Execution date: 30 November 2026. Database scope: `luvenza_integration_test` only.

## Verified results

- Offline backend regression suite after the storefront contract update: 185 passed, 0 failed, 0 skipped.
- Backend JavaScript syntax: 119 files passed.
- Frontend production build: passed with `npm.cmd run build -- --configLoader runner` (1779 modules). Two dependency annotation warnings from Zod are nonblocking.
- Frontend design, measurement and image-input tests: 11 passed.
- Previously completed real MongoDB integration suite: 26 passed. It was not repeated for these UI and inference acceptance changes.
- Homepage desktop and mobile contrast and layout were visually verified in the preceding sprint. Public review screenshots contain no customer data.
- Standalone genuine FASHN VTON CPU image generation was previously verified; installation and standalone generation were not repeated during final acceptance.
- New controller tests cover successful generation before storage, the three-preview cap, concurrent cap enforcement, failure without quota consumption, and cleanup of both input photos. Existing ownership and subprocess tests also pass.

## Browser AI acceptance

PASS. One complete Chrome browser inference run finished in 845 seconds (14 minutes 5 seconds) on CPU. The test logged in through the customer UI, created a fresh synthetic owned design, uploaded the existing official sample photos, submitted generation, decoded the returned image, and reloaded the page to retrieve the saved preview from MongoDB. The history count was one and the UI showed two previews remaining. The processing indicator and duplicate submission guard were visible; a deliberate simultaneous API request returned `429 TRYON_BUSY`. Both temporary input uploads were removed.

Follow-up real API checks passed: another customer could neither retrieve the history nor generate against that design (both 404); malformed image bytes returned 400; a photo over 5 MB returned 413; the failed requests left generation count and saved history unchanged; and temporary inputs were removed. These checks did not execute another model inference.

Local evidence is retained in ignored `artifacts/ui-review/tryon-browser-history.png`, `artifacts/ui-review/local-tryon-browser.jpg` and `artifacts/acceptance-private/`. The history screenshot was visually inspected. No generated person image is proposed for Git.

The form retrieves saved preview history and remaining quota when the selected design changes. It shows processing state, disables inputs while processing, and prevents duplicate form submission. Express authenticates customers, verifies customization ownership, limits uploads to two images of at most 5 MB each, bounds upload time to 60 seconds, and rejects concurrent generation. The Python worker validates decoded image formats and dimensions and holds an OS lock shared by API processes.

CPU jobs have a 30-minute deadline and CUDA jobs have a 15-minute deadline. CUDA out-of-memory can fall back to a bounded CPU run. Axios and the Express socket allow 46 minutes for the combined attempts. Generated previews are retained in MongoDB; uploaded inputs and inference working files are temporary.

## Premium storefront and studio acceptance

Chrome verified the upgraded login and registration pages at 1440 px and 390 px, then registered and signed in a synthetic integration customer. The published customer catalogue showed seven photographed products and excluded unlisted fixtures. All seven bundled photographs decoded successfully. Category and text filters worked; size M add-to-bag reached the cart. A standard M measurement profile populated bust, waist and hip and saved through the API. The visual studio changed the garment preview colour and neckline, then saved a design. The fitting room listed catalogue garments and distinguished the complete front-view tee suitable for direct try-on from editorial photos requiring an uploaded garment photo. Desktop and mobile layouts had no horizontal overflow or page errors. Screenshots are retained locally under ignored `artifacts/premium-ui/` and excluded from Git.

The visual 2D preview is illustrative, and its fabric/finishing options are written preferences pending designer confirmation. Standard size values are demo body references. Product recommendations use shared catalogue text with wishlisted products, not a trained recommendation model. Existing genuine FASHN VTON browser inference passed earlier; this visual upgrade did not repeat a 14-minute CPU run or modify the inference pipeline. Seven demo products and the synthetic browser customer records were created only in `luvenza_integration_test`; existing development records were not edited.

## Saved-design virtual try-on integration

The studio now links both a newly saved design and each saved-design card to the fitting room. The fitting room loads the customer's owned design, renders its saved choices as a flat-lay PNG, and asks for only the person's photograph. Catalogue and manual garment photos remain optional advanced inputs. The generated garment uses a plain background and the selected colour, neckline, sleeve, pattern, embellishment, fabric treatment and approximate length. It is a design illustration, not a manufacturing pattern or a guarantee of garment fidelity.

Chrome decoded the automatically rendered 1024×1280 PNG (355,803 bytes after the continuous-sleeve revision). The 390 px mobile page had no horizontal overflow or browser errors. A browser form inspection confirmed that the automatic PNG, person photo and category are submitted together; the request was intercepted locally for that inspection and did not run inference. The initial full Chrome generation returned HTTP 201, displayed the image, saved it in the owned design's history, and removed both temporary uploads. Its image showed burgundy, a V neckline, long sleeves, stripes and pearl-like details, but also a large missing area on the right torso.

The inference flat-lay was then improved to join the sleeves and body into one silhouette and continue the selected pattern onto the sleeves. The revised PNG passed genuine offline FASHN inference in 502 seconds; visual inspection confirmed that the missing area was gone. A separate authenticated request through the existing Express endpoint returned HTTP 201 in 422 seconds using that same revised PNG. The synthetic design then had two saved previews, one of three previews remaining, and no lingering temporary uploads. A fresh mobile browser load retrieved both saved previews. The revised output visibly retained the selected burgundy colour, V neck, long striped sleeves and button-like details. Its hem shape, satin texture and exact fit remain approximate.

Two intermediate long-response test-client attempts lost their connection without saving another preview; the native HTTP retry above passed. The source of those transient client or transport failures was not established. Generated person images and test scripts are retained only in ignored local `artifacts/` and are excluded from the proposed commit. No development database, payment, Razorpay or model-installation operation was performed for this integration.

## Razorpay acceptance

The following is the last independently checked payment state from the earlier acceptance run. The owner is handling further Razorpay verification manually; no provider Order was created and no payment test was performed during the premium UI upgrade.

BLOCKED. The reused Test Mode Order is for 12500 paise (INR 125.00). Fresh provider reads show Order status `attempted` with one payment attempt in `created` state and `captured=false`. The associated local Payment remains `created`, and local Order remains `Awaiting_Payment`. Amount, currency and customer ownership match. No additional provider Order was created.

The owner reported completion, including a verified-success message, but the independent provider and database reads do not support captured payment. A dedicated visible Checkout window for the same Order was opened to observe the actual callback; no verification callback has reached that observer. The exact visible page message has been requested. Do not treat this as accepted payment. Actual callback signature, captured payment synchronization, `Paid` status and real callback replay idempotency remain unverified until manual Checkout completes and the callback arrives. Existing automated signature and idempotency regression tests pass, but they do not substitute for this live acceptance.

Existing Checkout URL: `http://127.0.0.1:63538/`. Keep the page open for callback verification. No capture API was called to force the provider state.

Only the existing pending provider Order is used. No additional provider Order, capture call, refund or Live Mode operation is authorized by this acceptance. Full provider identifiers, callback signatures and credentials are excluded from this report.

## Startup

The installed model is reused. From a backend terminal:

```powershell
cd luvenza-backend
$env:HOST = '127.0.0.1'
$env:PORT = '5103'
$env:FRONTEND_URL = 'http://127.0.0.1:5177'
npm.cmd run start:integration
```

From a frontend terminal:

```powershell
cd luvenza-frontend
$env:VITE_API_URL = 'http://127.0.0.1:5103/api'
npm.cmd run dev -- --host 127.0.0.1 --port 5177 --strictPort --configLoader runner
```

Open `http://127.0.0.1:5177`. Do not run a second instance on an occupied port. Use the owner-provided staff credentials and register a synthetic customer at `/register` when needed. The old seed password does not authenticate the previously created demo customer; acceptance creates fresh synthetic fixtures without resetting existing accounts.

On another machine with an accessible NVIDIA GPU, verify `nvidia-smi` and run `npm.cmd run ai:setup -- --cuda` once from the backend. The current host reports Intel UHD graphics and CPU-only PyTorch. RTX 4060 CUDA inference is not verified by this host.

## MERN and inference architecture

React uses Axios to call Express. Express owns authentication, authorization, ownership, Mongoose persistence, Razorpay verification and all business rules. A private Python child launched with `child_process.spawn` performs offline model inference using local paths. It has no HTTP server and receives no database or Razorpay credentials. No paid AI API is used. Docker is not part of this acceptance execution.

## Git reconciliation

Branch: `Roja-Shree`. At acceptance, the staged backend manifest predated the working version. During the subsequently authorized final Git reconciliation, the resolved backend `package.json` and matching `package-lock.json` were staged together. They include Multer, Razorpay, AI setup and integration scripts. The existing frontend staged lockfile was preserved. Both projects' manifest/lockfile dependency maps agree. No installation or lockfile regeneration was needed.

Only the backend manifest and lockfile were staged by the authorized reconciliation. No unstaging, commit, push, reset or stash was performed. Review the exact proposed file list below before approving final staging and commit; it includes the earlier project work and acceptance repairs.

The manifest reconciliation and review commands used were:

```powershell
git add -- luvenza-backend/package.json luvenza-backend/package-lock.json
git diff --cached -- luvenza-backend/package.json luvenza-backend/package-lock.json luvenza-frontend/package-lock.json
```

The backend pair now matches the working copies. The frontend lockfile's existing staged content is unchanged. Other files remain unstaged for the final reviewed proposal. See [`git-reconciliation.md`](git-reconciliation.md) for the final staging and commit commands, which have not been executed.

Environment secrets, Python environments, model weights, uploads, inference temporary files and all generated artifacts are ignored by Git. The default Python runtime and weights are outside the repository in local application data. Only safe environment templates are candidates for the proposed commit. Private acceptance scripts, test outputs and callback evidence remain ignored. Generated evidence is retained locally and is not automatically deleted.

Existing Docker/Compose files are preserved on disk and excluded from the proposed acceptance commit; no Docker setup was added or executed in this acceptance task.

## Readiness and limitations

AI acceptance: PASS. The local MERN demonstration and genuine local try-on workflow are verified, with slow CPU generation documented. Full project/payment acceptance: BLOCKED pending the manual Test Mode callback discrepancy. Production deployment: NOT READY for approval while that acceptance gate remains unresolved. No public deployment or commit was performed.

Production deployment is not approved by this report. Production hosting, HTTPS, secret management, backups, monitoring, GPU capacity and proxy timeouts for long inference requests remain deployment requirements. Public webhooks were not configured. CUDA speed and memory behavior need verification on the actual GPU machine. Refund and cancellation management remain outside scope. Historical ambiguous payments and orphaned orders were not modified.

## Exact proposed commit contents

The reviewed proposal contains **133 files**, exactly enumerated in [`proposed-commit-files.txt`](proposed-commit-files.txt). It includes the premium frontend and saved-design fitting room changes plus bundled Pexels catalogue photographs. It excludes ignored private evidence, local credentials, model weights, Python environments, uploads and seven existing unreviewed Docker/Compose paths. The three staged files remain unchanged; no final staging, commit or push has been executed.
