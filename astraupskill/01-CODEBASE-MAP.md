# Codebase map: the reservation completion path

The user action begins at `app/api/reservations/[reservationId]/complete/route.ts`. That route obtains the session actor, parses the optional lifecycle reason, and delegates to `reservationService.completeReservation`. It does not decide whether a reservation is completeable; its job is transport and authorization. The service in `src/services/reservationService.ts` opens a serializable transaction, loads a reservation through `reservationRepository.findVisibleById`, and hides records a clerk does not own. This query-level ownership boundary prevents an ID probe from becoming a data leak.

The service then applies state and time rules. `ACTIVE` is the only status eligible for completion. The new rule adds `expiresAt <= new Date()` as a conflict before entering the line loop. Each line is checked against the product's on-hand and reserved counters. `productRepository.adjustOnHandAndReserved` performs the paired decrement using the transaction client. `syncLowStockAlertForProduct` keeps alert state aligned with the resulting product, and `auditLogRepository.create` records the actor and reservation identity.

The Prisma schema explains why placement matters. `InventoryReservation` stores both status and expiry, while `Product` stores two counters whose difference is availability. A route-level check could be bypassed by another caller and a repository-level check lacks actor and lifecycle context. The service has all three inputs. Follow this map when debugging: inspect route inputs, service decisions, repository query shape, then transaction side effects. The focused test mocks only the real service dependencies, so the assertion exercises production lifecycle code rather than a copied model. The route file is intentionally a thin boundary. When a failure appears, start there to confirm the actor and body, then step into the service and repository rather than patching the component. This keeps ownership and lifecycle rules reusable for future jobs or administrative tools.


## Line-level map

| Concern | Location |
|---|---|
| Route | `app/api/reservations/[reservationId]/complete/route.ts:13-23` — `buildRequestContext("manageReservationLifecycle")`, then `parseJsonBody(request, reservationLifecycleSchema)`, then awaited params |
| Permission matrix | `src/lib/permissions/roles.ts:10-18` — lifecycle actions are OWNER and MANAGER only; CLERK can create and view |
| Visibility | `src/repositories/reservationRepository.ts:38-45` — CLERK sees only `createdByUserId = actor.id` |
| Not-found wrapper | `src/services/reservationService.ts:70-84` |
| Completion | `reservationService.ts:247-316` — status (256-258), expiry (260-262), per-line checks (264-275), paired decrement (277-281), alert sync (283), lifecycle (290-299), audit (301-308) |
| Release | `reservationService.ts:187-246` — no expiry check, decrements `reservedQuantity` only |
| Counter writes | `src/repositories/productRepository.ts:61-85` — plain `increment`/`decrement`, no guard in SQL |

**Exercise — Goal:** connect role and visibility. **Check:** explain why the clerk branch in `findVisibleById` never matters for
completion today (clerks are stopped earlier by `manageReservationLifecycle` in `roles.ts:17`) and where it does matter (`GET`
of a single reservation and the list).
