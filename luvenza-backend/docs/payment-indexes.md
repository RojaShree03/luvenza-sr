# Payment indexes and startup readiness

## Readiness model

Payment, webhook-event, and Order checkout indexes are deployment-managed. Their
schemas set both `autoCreate: false` and `autoIndex: false`. Model compilation
and server startup therefore do not create these collections or indexes.
`config/db.js` checks that the Orders collection and checkout index exist, then
checks the payments and webhook-event collections and their complete required
index sets. Missing collections and missing or mismatched indexes fail startup
with a readiness error. Startup does not call `createCollection()`,
`createIndexes()`, `ensureIndexes()`, `syncIndexes()`, or equivalent repair code.

The Cart model is not covered by these read-only readiness gates. It retains its
existing Mongoose initialization behavior, including its unique `userId` index.
This exception avoids changing normal initialization for unrelated application
models. The current development database's Cart index was separately verified.

After readiness succeeds, `config/db.js` runs checkout-claim recovery. That
recovery may update Cart checkout state; it is application recovery work, not an
index-readiness operation. Do not describe the whole startup sequence as
read-only.

## Required index contracts

`models/payment.js` and `config/paymentIndexReadiness.js` define the Payment
contracts. Readiness checks index name, ordered key pattern, uniqueness, sparse
setting, and partial filter expression.

| Collection | Index name | Ordered key pattern | Options |
| --- | --- | --- | --- |
| `payments` | `uniq_payment_idempotency_key` | `{ customerId: 1, orderId: 1, idempotencyKey: 1 }` | `unique: true` |
| `payments` | `uniq_razorpay_order_id` | `{ razorpayOrderId: 1 }` | `unique: true`, partial `{ razorpayOrderId: { $type: "string" } }` |
| `payments` | `uniq_razorpay_payment_id` | `{ razorpayPaymentId: 1 }` | `unique: true`, partial `{ razorpayPaymentId: { $type: "string" } }` |
| `payments` | `uniq_payment_attempt_number` | `{ orderId: 1, attemptNumber: 1 }` | `unique: true` |
| `payments` | `uniq_active_payment_per_order` | `{ activeOrderKey: 1 }` | `unique: true`, partial `{ activeOrderKey: { $type: "string" } }` |
| `payments` | `payment_customer_order_attempts` | `{ customerId: 1, orderId: 1, attemptNumber: -1 }` | nonunique |

`models/paymentWebhookEvent.js` and `config/paymentIndexReadiness.js` define the
durable webhook-event indexes:

| Collection | Index name | Ordered key pattern | Options |
| --- | --- | --- | --- |
| `paymentwebhookevents` | `uniq_payment_webhook_event` | `{ eventId: 1 }` | `unique: true` |
| `paymentwebhookevents` | `payment_webhook_status_received` | `{ status: 1, receivedAt: 1 }` | nonunique |
| `paymentwebhookevents` | `payment_webhook_status_lease` | `{ status: 1, processingLeaseExpiresAt: 1 }` | nonunique |

The Stage 4 checkout contract in `models/order.js` is:

| Collection | Index name | Ordered key pattern | Options |
| --- | --- | --- | --- |
| `orders` | `uniq_order_customer_checkout_key` | `{ customerId: 1, checkoutKey: 1 }` | `unique: true`, partial `{ checkoutKey: { $type: "string" } }` |

The Cart model separately declares a unique `{ userId: 1 }` index. Its current
Mongoose-managed index name is `userId_1`.

The `_id_` index is required by MongoDB and is not part of the application
readiness arrays. Extra indexes are retained unless a separately approved
database change explicitly removes them.

## Provisioning for the current database and fresh environments

The indexes in this document were provisioned and verified in the development
database `luvenza` during Stage 5.6A.2.2. That operation retained the existing
Cart and unrelated Order indexes. It did not change application documents.

For a fresh environment, provision the `payments`, `paymentwebhookevents`, and
`orders` collections and every required index above before starting the backend.
The webhook collection must exist even when it is initially empty. The Cart
collection and `userId_1` index continue to use the Cart model's normal
initialization behavior.

Use a controlled database change process:

1. Confirm the target database and runtime configuration without printing
   credentials.
2. Take and verify a restorable backup.
3. Stop all backend instances, workers, scheduled jobs, webhook processing, and
   any external database writers. Owner confirmation is required when Atlas
   permissions do not allow independent operation inspection.
4. Compare actual indexes with the contracts above; schema declarations alone
   do not prove an index exists in MongoDB.
5. Before any unique index build, group existing documents by the full indexed
   key, respecting partial filters. Include missing/null key values for
   non-partial unique indexes. Resolve duplicates only through a separately
   approved data-remediation plan.
6. For a mismatched index, save its exact metadata. Replace only the approved
   index, verify the drop, create the required index immediately, then verify
   its name, ordered keys, uniqueness, sparse setting, and partial filter.
   Do not use `syncIndexes()` or implicit schema reconciliation.
7. If any operation fails, stop with writers still paused. Record the failed
   operation and sanitized error, inspect current metadata, and wait for separate
   recovery approval. Do not perform automatic rollback or cleanup.
8. Re-read all required metadata, rerun duplicate checks and readiness checks,
   then resume writers only under the approved maintenance procedure.

Index readiness uses metadata reads only. `config/paymentIndexReadiness.js`
checks Payment and webhook indexes; `config/checkoutIndexReadiness.js` checks
the checkout index. Neither module creates or repairs indexes. Missing
collections are reported as readiness failures. The server starts listening
only after these checks pass.

## Payment state and idempotency

Canonical Payment states are `creating`, `created`, `authorized`, `captured`,
`failed`, and `needs_review`. An unresolved attempt retains its string
`activeOrderKey`; the unique partial index permits only one such reservation per
Order. A failed attempt releases the key. Captured and review-required attempts
retain it to prevent a second payment session before reconciliation.

Idempotency uniqueness is scoped by customer, Order, and persisted idempotency
key. Attempt allocation is separately serialized by the unique
`{ orderId: 1, attemptNumber: 1 }` index. Provider IDs are unique among string
values and excluded from their partial indexes while absent.

The current provider receipt is derived from the local Payment ID. Legacy
records using another receipt format must be reconciled against authoritative
provider data before any migration or retry. Do not convert an unknown legacy
status to `needs_review` solely to satisfy the current enum.

Payment initiation, verification, and webhook capture use server-side ownership
and provider checks. An Order must be loaded by both its ID and authenticated
`customerId`; provider capture must be confirmed before Payment or Order state is
advanced. Late verified captures do not restart a cancelled Order. Refunds are
outside this stage and remain Stage 6.

Captured Payment and webhook audit records are protected by Mongoose middleware,
but direct MongoDB access bypasses that protection. Restrict database roles and
retain operational backups.

## MongoDB compatibility

Webhook processing uses update pipelines and the `$$NOW` aggregation variable
for lease checks. Verify the deployment's MongoDB version supports those
features before rollout. No live Razorpay operation is performed by index
readiness or provisioning procedures.
