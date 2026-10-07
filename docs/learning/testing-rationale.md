# Testing Rationale

## `tests/inventory-route-auth.test.ts` — clerk inventory update is rejected
This is worth testing because inventory writes are a privileged operation with direct financial impact. If `app/api/inventory/products/[productId]/route.ts` ever stops rejecting clerks through `src/lib/http/request-context.ts`, the app would allow the lowest-privilege role to rewrite stock truth.

The production bug class this catches is privilege escalation through a thin route that accidentally skips or weakens centralized RBAC.

A more thorough production suite would add:
- an owner success case
- a manager success case
- a no-session `401` case
- a test that proves the service is not called when the guard fails

## `tests/reservation-schemas.test.ts` — duplicate reservation lines are rejected at the boundary
This is worth testing because duplicated product lines look harmless in the UI but become ambiguous in stock accounting. Catching them in `src/lib/validation/reservationSchemas.ts` prevents `src/services/reservationService.ts` from inheriting a malformed request and guessing what the caller meant.

The production bug class this catches is bad input slipping into stock-affecting code and producing unexpected reservation totals or duplicate counter updates.

A more thorough production suite would add:
- a past-expiration test
- a zero-quantity test
- an invalid email test
- a route-level test that checks the `422` response body from `app/api/reservations/route.ts`

## `tests/reservation-service-transition.test.ts` — completed reservations cannot be released
This is worth testing because release and completion both move counters. If `src/services/reservationService.ts` ever allows a completed reservation back through `releaseReservation()`, the system could double-credit available stock and hide a real sale.

The production bug class this catches is invalid state transitions causing silent inventory corruption rather than loud failures.

A more thorough production suite would add:
- the mirror case for completing a released reservation
- tests that assert product repository methods are not called on invalid transitions
- a concurrency-oriented integration test around repeated lifecycle requests

## `tests/reservation-visibility.test.ts` — clerks cannot fetch another clerk's reservation
This is worth testing because read isolation matters as much as write protection. `src/repositories/reservationRepository.ts` scopes clerk queries by `createdByUserId`, and `src/services/reservationService.ts` turns invisible records into `NotFoundError` so reservation IDs cannot be enumerated.

The production bug class this catches is coworker data leakage through detail endpoints that look harmless because they are "read only."

A more thorough production suite would add:
- a clerk list query test
- a manager visibility success case
- a route-level test for `app/api/reservations/[reservationId]/route.ts`
- a future tenant-isolation variant if the app becomes multi-tenant


## Tests added with the expiry guard

- `tests/reservation-service-transition.test.ts:72` — completing an expired active reservation raises a conflict.
- `tests/reservation-service-transition.test.ts:109` — `expiresAt` equal to now counts as expired.
- `tests/runtime-expiry.test.mjs` (lines 34, 40, 47, 58) — a `node:test` lab run with `node --experimental-vm-modules --test`: past and
  exact expiry reject with no writes, a future completion performs the stock, lifecycle, audit and alert writes, and release of an
  expired hold still works.

## Still missing

| Test | Would expose | Location |
|---|---|---|
| Availability with an expired hold | Expired holds keep stock reserved | `src/services/reservationService.ts`, no sweep |
| Two concurrent creates for the last units | Behaviour under `Serializable` contention | `reservationService.ts:95-185` |
| Hold with a ten-year expiry | No maximum on `expiresAt` | `src/lib/validation/reservationSchemas.ts:19, 36` |

**Exercise — Goal:** write the first one. **Check:** seed or mock a product at 10/4 with an expired 4-unit hold, list products, and assert
`availableQuantity` is 6; then write down what you think it should be.
