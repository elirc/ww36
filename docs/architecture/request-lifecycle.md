# Request Lifecycle

Request: Create a reservation hold
1. `app/api/reservations/route.ts` — `POST` builds a request context with `createReservation` permission and parses the body with `createReservationSchema`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` verifies the session and checks that the actor can create reservations.
3. `src/lib/validation/reservationSchemas.ts` — `createReservationSchema.parse()` rejects duplicate product lines, past expiration times, and invalid quantities.
4. `src/services/reservationService.ts` — `createReservation()` opens a serializable transaction, loads the products, checks availability, increments reserved counters, creates the reservation row, and writes audit history.
5. `src/repositories/productRepository.ts` — `findByIds()` loads products for stock checks and `adjustReservedQuantity()` increments the reserved counters.
6. `src/repositories/reservationRepository.ts` — `create()` writes the reservation and its lines with the related includes needed for the response.
7. `src/services/alerts/lowStockAlertService.ts` — `syncLowStockAlertForProduct()` opens or resolves alerts after the counters move.
8. Returns `200` with the reservation shape returned by `mapReservation()`.

Request: Update a product's on-hand quantity
1. `app/api/inventory/products/[productId]/route.ts` — `PATCH` requires `manageInventory` permission and parses the patch body with `updateProductSchema`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` rejects a clerk before any product lookup occurs.
3. `src/lib/validation/productSchemas.ts` — `updateProductSchema.parse()` ensures only known fields are patched and at least one field is present.
4. `src/services/inventoryService.ts` — `updateProduct()` loads the existing product, blocks changes that would move `onHandQuantity` below `reservedQuantity`, updates the product inside a transaction, syncs alerts, and writes an audit log.
5. `src/repositories/productRepository.ts` — `findById()` reads the current product and `update()` writes the mutation.
6. `src/services/alerts/lowStockAlertService.ts` — re-evaluates the current low-stock state after the product changes.
7. Returns `200` with the updated product DTO.

Request: Reconcile all alerts manually
1. `app/api/alerts/reconcile/route.ts` — `POST` requires `reconcileAlerts` permission and parses the body with `alertReconcileSchema`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` verifies the actor is an owner or manager.
3. `src/lib/validation/alertSchemas.ts` — `alertReconcileSchema.parse()` normalizes the optional `force` flag.
4. `src/services/alertService.ts` — `reconcileAlerts()` opens a transaction, loads all products, runs low-stock sync for each product, and records an audit row for the sweep.
5. `src/repositories/productRepository.ts` — `list()` loads the full product set for the sweep.
6. `src/repositories/alertRepository.ts` — `findByProductId()` and `upsertByProductId()` keep one current alert row per product.
7. Returns `200` with `{ reconciledCount, alerts }`.

Request: Clerk attempts to update inventory and is rejected
1. `app/api/inventory/products/[productId]/route.ts` — `PATCH` starts by asking for `manageInventory`.
2. `src/lib/http/request-context.ts` — `buildRequestContext()` loads the session and calls `hasPermission()` from `src/lib/permissions/roles.ts`.
3. `src/lib/permissions/roles.ts` — `hasPermission()` returns `false` for a `CLERK` asking for `manageInventory`.
4. `src/lib/http/request-context.ts` — throws `AuthorizationError`.
5. `src/lib/http/route-helpers.ts` — `withRouteHandler()` converts the error into a JSON `403`.
6. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`.

Request: Reservation create payload is invalid and is rejected
1. `app/api/reservations/route.ts` — `POST` reads the request body.
2. `src/lib/validation/reservationSchemas.ts` — `createReservationSchema.parse()` detects the invalid field such as duplicate product lines or a past expiration time.
3. `src/lib/http/route-helpers.ts` — `parseJsonBody()` converts the Zod issue into `ValidationBoundaryError`.
4. `src/lib/http/route-helpers.ts` — `withRouteHandler()` returns a JSON `422`.
5. Returns `422` with `{ error: { code: "VALIDATION_ERROR", details: ... } }`.


## Request: Manager completes a reservation (with line numbers)

1. `app/api/reservations/[reservationId]/complete/route.ts:18` — `buildRequestContext("manageReservationLifecycle")`; CLERK gets 403
   (`src/lib/permissions/roles.ts:17`).
2. Route line 19 — `parseJsonBody(request, reservationLifecycleSchema)`; `reason` is optional, 5-240 characters
   (`src/lib/validation/reservationSchemas.ts:47-49`).
3. `src/services/reservationService.ts:252-315` — serializable transaction: visible read (254), `ACTIVE` check (256-258), expiry
   check (260-262), per-line on-hand and reserved checks (264-275), paired decrement (277-281), alert sync (283), lifecycle update
   to `COMPLETED` (290-299), audit `RESERVATION_COMPLETED` (301-308).
4. Returns the mapped reservation with per-line `availableQuantity`.

Two errors a caller can see from step 3: 409 "Only active reservations can be completed" and 409 "Expired reservations cannot be
completed; release the hold first". An expired hold is still releasable through `/release`.

**Exercise — Goal:** predict the counters. **Check:** for a product at on-hand 10 / reserved 4 and a 4-unit reservation that completes,
state the counters afterwards (6 / 0) and the lines that change them (277-281).
