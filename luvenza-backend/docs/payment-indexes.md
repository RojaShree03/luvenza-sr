# Payment indexes and startup readiness

`models/payment.js` is the source of truth for these indexes. `config/paymentIndexReadiness.js` creates the declared indexes during startup and then compares MongoDB's actual index metadata to the required key pattern, uniqueness, sparse option, and partial filter. The server does not begin listening if index creation or verification fails.

| Name | Key | Options | Purpose |
| --- | --- | --- | --- |
| `uniq_active_payment_per_order` | `{ activeOrderKey: 1 }` | `unique: true`, `partialFilterExpression: { activeOrderKey: { $type: "string" } }` | Allows at most one active attempt per Order; terminal attempts unset `activeOrderKey`. |
| `uniq_payment_attempt_number` | `{ orderId: 1, attemptNumber: 1 }` | `unique: true` | Prevents duplicate allocated attempt numbers for an Order. |
| `uniq_payment_idempotency_key` | `{ orderId: 1, idempotencyKey: 1 }` | `unique: true` | Makes replay and key-conflict checks durable across backend instances. |
| `uniq_razorpay_order_id` | `{ razorpayOrderId: 1 }` | `unique: true`, `sparse: true` | Prevents one provider Order from being attached to multiple local attempts. |

The active index intentionally uses a string-typed partial filter. `activeOrderKey` is stored as the string form of the local Order ObjectId while the reservation is live; it is unset when that attempt becomes paid, cancelled, or definitively failed. `initiating`, `ambiguous`, and `created` attempts retain the reservation. A lease can be reclaimed only for the same idempotency key after expiry; recovery queries Razorpay by the stable receipt before attempting another create.

Startup index creation will fail if existing data violates a unique index. Resolve duplicate records before deploying this version. The readiness matcher checks the exact index name, ordered key document, `unique`, `sparse`, and partial filter. It intentionally ignores server-generated metadata such as `v` and `ns`.

db.payments.createIndex(
  { razorpayOrderId: 1 },
  { unique: true, partialFilterExpression: { razorpayOrderId: { $type: "string" } } }
)

db.payments.createIndex(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: "string" } } }
)

db.payments.createIndex(
  { customerId: 1, orderId: 1, attemptNumber: -1 }
)

db.payments.createIndex(
  { activeOrderKey: 1 },
  { unique: true, partialFilterExpression: { activeOrderKey: { $type: "string" } } }
)

db.paymentwebhookevents.createIndex(
  { eventId: 1 },
  { unique: true }
)

db.paymentwebhookevents.createIndex(
  { status: 1, receivedAt: 1 }
)

db.paymentwebhookevents.createIndex(
  { status: 1, processingLeaseExpiresAt: 1 }
)
```

The existing Stage 4 checkout index remains a separate required index and is
still checked by `config/checkoutIndexReadiness.js`.

Payment attempt numbers may contain gaps. `paymentRepository.js` allocates the
next number from the persisted maximum, retries a bounded number of times only
for a duplicate `{ orderId, attemptNumber }`, and relies on that unique index
for cross-instance serialization. The partial unique `{ activeOrderKey: 1 }`
index is the atomic per-Order active-session reservation. It is present while
an attempt is `creating`, `created`, `authorized`, `captured` or `needs_review`;
a transition to terminal `failed` releases it atomically. Captured and review
attempts retain it to prevent another payment session before later reconciliation.
There is no expiring reservation lease: an ambiguous attempt remains attached
to the same local Payment ID and receipt, and same-key retries reconcile it.
Different idempotency keys conflict while the reservation exists.

Captured payment and webhook event deletion is blocked through supported
Mongoose model and document deletion methods. This is application-level
protection only: native MongoDB collection operations and direct database
access bypass Mongoose middleware. Production database credentials and
operator access must therefore remain restricted, and operational procedures
must not delete these audit records.

Webhook event identity, payload, signature-verification time, and received time
are immutable through both hydrated document saves and query updates. Processing
status, lease, retry, and processing timestamp changes remain limited to the
approved atomic repository operations.

Production payment writes are centralized in the payment repositories.
`paymentRepository.js` creates attempts idempotently and changes payment state
through compare-and-set. `paymentWebhookEventRepository.js` creates verified
pending events idempotently, claims/reclaims and fails/retries them. The
general event repository does not export completion. Completion is available
to `utils/paymentWebhookProcessing.js` through
`paymentWebhookEventCompletion.js`, after the business-effects handler
resolves. External side effects must be independently idempotent because a
lease cannot make an external effect and MongoDB completion atomic.

`config/db.js` imports no payment models. It calls only
`repositories/paymentIndexReadinessRepository.js`, whose public interface
exposes the index check and not the collections. Startup order remains Stage 4
checkout index verification, payment index verification, checkout recovery,
then server listening. `autoIndex` is disabled; readiness checks inspect
indexes but do not create or change them.

Webhook claims use one atomic `findOneAndUpdate` with the event/status/expiry
filter. MongoDB `$$NOW` is used both to compare an expired lease and to compute
the new lease expiry in an update pipeline; token, status and version checks
remain in place. Update pipelines and aggregation variable `NOW` require
MongoDB 4.2 or newer. This project does not pin or report the deployed server
version, so operators must verify the target cluster meets that minimum before
deployment. MongoDB documents update pipelines [here](https://www.mongodb.com/docs/manual/tutorial/update-documents-with-aggregation-pipeline/)
and the deployment-wide `NOW` variable [here](https://www.mongodb.com/docs/manual/reference/aggregation-variables/).

The source analyzer tokenizes production `.js`, `.cjs` and `.mjs` files and
checks direct model imports/re-exports, saved and bracketed model-registry
access, common literal native collection writes including stored handles,
middleware-skip options, test-seam references, completion access, and model
write methods outside the per-repository allowlist. Readiness modules and
startup files are treated as read-only. This is a static guard, not complete
JavaScript AST or runtime enforcement. Computed module paths, dynamically
constructed names/options, indirect driver handles, generated code, and direct
privileged database access can evade source inspection. Keep database roles
restricted and review new database access paths.

The repository's deterministic model factories are test-only. Production
processing tokens use Node's cryptographic `randomUUID()` and lease duration
and time are not caller-controlled. Payment attempt numbers may contain gaps;
payment attempt creation preserves the stable customer/order idempotency key.

## Stage 5.3 initiation

`POST /api/orders/:orderId/payment-attempts` requires authentication, the
`customer` role, and an `Idempotency-Key` header. It loads the Order by both
`_id` and the authenticated customer ID, requires `Awaiting_Payment`, and uses
the saved `totalAmount`. The body accepts no fields. Amount conversion parses
the stored decimal representation into integer paise and rejects precision
that cannot be represented exactly; it does not round. Currency is fixed to
INR. `RAZORPAY_MAX_AMOUNT_PAISE` must match the merchant account's configured
per-order limit.

Each local Payment is one Razorpay Order session. The provider receipt is
`lv` plus the persisted Payment ObjectId (26 ASCII characters), so retries use
the same receipt. The official SDK is configured with a bounded 12-second HTTP
timeout. After an ambiguous network outcome, the attempt remains `creating`;
the service searches Orders by receipt, validates the full provider identity,
and may repeat only the identical create request with the same receipt. The
provider's unique receipt behavior prevents a second Order; duplicate receipts
are reconciled rather than treated as success. An unresolved attempt never
releases the active-order reservation. The client must retry using the same
idempotency key.

The endpoint returns only local Payment ID, Razorpay Order ID, amount in paise,
INR and the public `RAZORPAY_KEY_ID`. `RAZORPAY_KEY_SECRET` remains server-side.
Razorpay automatic capture must be enabled in the merchant account settings; this
endpoint does not capture or verify payments.
The Order remains `Awaiting_Payment`; this stage does not verify capture, mark
an Order `Paid`, or start production. Admin cancellation can race an open
provider session; the Order remains cancelled, no checkout data is returned
after cancellation is observed, and any later verified capture belongs to the
future verification/reconciliation workflow. Refunds remain Stage 6.

Before rollout, provision the new active-order unique partial index through the
approved database change process. The application does not create it and fails
startup if it is absent. Validate indexes and concurrency behavior on a
disposable MongoDB deployment, including simultaneous active reservations,
attempt-number races, duplicate provider receipts, and startup failure on a
missing or mismatched index. No live MongoDB or Razorpay integration has been
tested here.
