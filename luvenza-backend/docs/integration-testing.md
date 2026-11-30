# Isolated payment integration environment

The integration environment uses only the dedicated `luvenza_integration_test` database. The normal `.env` and `MONGODB_URI`/`MONGO_URI` values are not integration URI fallbacks. Integration startup binds to loopback by default and disables Mongoose collection and index auto-creation before models load.

## Atlas setup

Create two Atlas database users scoped to the existing cluster and the `luvenza_integration_test` database only:

- Runtime user: `readWrite` on `luvenza_integration_test`.
- Provisioner user: `readWrite` on `luvenza_integration_test`.

Do not reuse the cluster administrator. Add the developer's current public IP to the Atlas Network Access list only for the approved test window; remove the temporary rule when work ends. Keep TLS enabled. Percent-encode reserved characters in URI credentials.

Copy `.env.integration.example` to `.env.integration` and fill it locally or inject equivalent values from a secret manager. Keep the file untracked. `INTEGRATION_MONGODB_URI` must name `luvenza_integration_test`; `INTEGRATION_PROVISION_MONGODB_URI` uses the provisioner user and the same database. The Razorpay key ID must start with `rzp_test_`. Use a Test Mode key secret and a separate webhook secret. Never copy Live Mode values into this file.

## Provision and verify

Provisioning is opt-in and fails closed on a database mismatch, duplicate unique-index keys, a same-key index with a different name, or a required index that exists with incompatible options. It only creates the eight named collections and missing exact indexes. It does not use `syncIndexes`, drop indexes, or delete documents.

```powershell
cd luvenza-backend
npm.cmd run integration:provision -- --apply
npm.cmd run integration:verify
```

Review the target database and backup before using `--apply`. Run provisioning only after all writers to the isolated database are stopped and explicit provisioning approval has been granted. Verification is read-only.

## Offline and MongoDB tests

The normal `npm test` command stays offline. It must not discover `tests/payment.integration.js`.

```powershell
npm.cmd test
npm.cmd run integration:fixture
npm.cmd run test:integration
```

The opt-in fixture command creates a uniquely identified synthetic customer, admin, product, measurement, customization, cart and order. It runs checkout and the admin approval transitions through the real controllers, leaving the Order in `Awaiting_Payment` for a manual checkout. Set `INTEGRATION_FIXTURE_EMAIL` and `INTEGRATION_FIXTURE_PASSWORD` to synthetic values before running it; the password is hashed and never printed. The command prints the generated email and non-secret record IDs. The opt-in test suite connects to the isolated database, checks exact collection/index readiness first, and mocks Razorpay provider operations. Both deliberately retain synthetic records as evidence; neither drops data or automatically cleans up after failures. Use a fresh isolated database or review retained records before rerunning a test scenario.

## Manual Razorpay Test Mode checkout

The integration suite does not create Razorpay Orders or initiate provider payments. After the owner separately approves provider activity, start the isolated server with `npm.cmd run start:integration` and complete checkout manually using the intended Test Mode account. The normal `.env` is not loaded by this entry point. Keep the server on loopback unless an owner separately authorizes a temporary, secured webhook test path. Do not configure a public provider webhook as part of this procedure.

For local webhook tests, send a synthetic payload to the test harness with an HMAC generated from the exact raw bytes and `RAZORPAY_WEBHOOK_SECRET`. The real integration suite signs only synthetic payloads locally. Do not expose the webhook secret or use a real provider callback endpoint.

## Evidence and deferred blockers

Retain test output, the unique integration run identifier, and sanitized record IDs outside source control. Do not record database URIs, credentials, customer data, or full provider identifiers. Existing ambiguous legacy payment reconciliation remains a separate release blocker and must not be changed by this integration environment. Do not run integration scenarios against the development `luvenza` database.

## Stage 5.6B and project acceptance execution record

Environment scope was freshly verified: both integration identities have only `readWrite` on `luvenza_integration_test`. Provisioning was applied only to that database, then exact collection/index contracts and read-only readiness checks passed. The current real MongoDB payment integration run passes **26/26** after the workflow repairs; provider calls in this suite are mocked, so it does not create additional Razorpay Orders. A separate real-database, loopback API test passes **1/1** for Customer checkout → Admin approval → synthetic verified capture → Tailor quality review → Admin dispatch approval → Delivery acceptance → Delivered. It uses synthetic users and does not call Razorpay.

The most recent local offline regression suite passes **172/172**. Syntax checks pass for **114 backend JavaScript files**, and the previous import check passed for **17 application/controller/route modules**. The frontend production build passed. Chrome verified synthetic registration and login, product browsing and search, measurements, customization, wishlist, cart, order submission and history. It also verified the Admin and Designer, Tailor, and Delivery dashboards. Saving a style showed related products linked to their detail pages. For a separate synthetic Order, Chrome verified that the admin could approve and request payment, and the customer then saw `Awaiting_Payment` and the Pay button in order history.

Chrome verified that the existing Test Mode Checkout page and Razorpay SDK load. A storefront regression check forced two SDK download failures, confirmed that the Pay button could retry, and blocked provider Order creation. A read-only provider check confirmed that the existing Test Mode Order matched the local Payment receipt, amount and currency. Razorpay reported `created` with zero payment attempts, while the local Order was `Awaiting_Payment` and the Payment was `created`. Stage 5 acceptance requires verified provider capture and a matching local `Paid` Order.

Virtual try-on now uses a locally installed FASHN VTON model through an authenticated Express endpoint and a private Python inference child. The endpoint reports unavailable until `npm.cmd run ai:setup` completes, rejects invalid input, and removes temporary uploads. Content-based product recommendations are implemented locally from shared product attributes and wishlisted styles.

Refund/cancellation management is excluded from this release. Do not proceed to Stage 6 or deployment until payment acceptance is complete and the owner has reviewed the Git reconciliation requirement for the staged package manifest changes.
