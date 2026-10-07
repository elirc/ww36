# Trace lab: follow one expired hold

Use this concrete fixture: reservation `reservation-expired`, actor `manager-1`, status `ACTIVE`, expiry ten seconds ago, and one line for product `p-1` with quantity two. Start at the complete route and write each boundary on paper. The route authenticates the actor and parses the optional reason. The service opens a serializable transaction. `findVisibleById` loads the reservation and its product relation. The service confirms the actor can see it. The status guard passes because the row is active. The expiry guard then compares the stored date with the current date and throws `ConflictError`.

At the stopping point, `adjustOnHandAndReserved` has not run. `syncLowStockAlertForProduct` has not run. `updateLifecycle` has not run, so the row remains active and available for release. `auditLogRepository.create` has not run, avoiding a misleading sale audit. The route helper would serialize the error as a conflict response with a stable code and message.

Now change only the fixture expiry to ten seconds in the future. The trace should continue into the line loop, verify on-hand and reserved quantities, decrement both counters through the transaction client, synchronize alerts, update lifecycle metadata, and write the completion audit. Finally, change the status to `COMPLETED` while keeping the past expiry; the earlier status guard should reject before the time branch. These three traces distinguish state, time, and side-effect ordering. If your observed trace differs, inspect imports and mocks before changing production code. The lab is complete when you can predict which repository call is the first one that must not happen in each rejected case.


## Trace table with line numbers

| Step | Location | Expired fixture | Future fixture |
|---|---|---|---|
| permission | `app/api/reservations/[reservationId]/complete/route.ts:18` | pass (manager) | pass |
| body parse | route line 19 | reason optional | reason optional |
| visible read | `src/services/reservationService.ts:254` | found | found |
| status | 256-258 | ACTIVE, pass | pass |
| expiry | 260-262 | **throws 409** | pass |
| on-hand / reserved checks | 264-275 | not reached | pass |
| paired decrement | 277-281 | not reached | on-hand -2, reserved -2 |
| alert sync | 283 | not reached | runs |
| lifecycle + audit | 290-308 | not reached | `COMPLETED`, audit written |

**Exercise — Goal:** add the clerk row. **Check:** for a CLERK actor, state the first line that rejects (route line 18,
`AuthorizationError`, 403) and confirm the service is never called.
