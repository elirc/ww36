# Testing and debugging the transition

Start with `npm test -- --run tests/reservation-service-transition.test.ts` from the staged ww36 directory. The test file mocks Prisma's transaction wrapper and repository reads, then invokes the production service. This is valuable because the bug lives in service ordering, not in a duplicated test implementation. The first existing test proves a completed reservation cannot be released. The new test proves an expired active reservation cannot be completed.

When debugging a failure, inspect the error shape first. `ConflictError` extends `AppError` and carries the `CONFLICT` code used by `withRouteHandler` to produce a predictable response. If the test receives `INTERNAL_ERROR`, the service may be throwing a raw value or the mock may not match the imported module. If the test resolves successfully, verify the fixture has `status: "ACTIVE"` and an expiry strictly before `Date.now()`. A future date tests the wrong branch. If a line mutation mock was called, the guard is in the wrong location or the fixture bypassed the service.

Use a timeline while investigating: reservation created, hold expires, operator requests completion, service loads visible row, status checked, time checked, mutation attempted. The expected stopping point is before the mutation. For an integration follow-up, seed a product and expired reservation in a test database and inspect both counters and audit rows after a rejected completion. That check is stronger than only inspecting the HTTP status. Also test release of the same expired row, because a fix that rejects both operations creates a stock leak. The debugging lesson is to test both the forbidden transition and the permitted recovery path.


## Test inventory

| File | Line | Case |
|---|---|---|
| `tests/reservation-service-transition.test.ts` | 33 | releasing a completed reservation is rejected |
| | 72 | completing an expired active reservation is rejected |
| | 109 | `expiresAt` equal to now counts as expired |
| `tests/runtime-expiry.test.mjs` | 34, 40, 47, 58 | past and exact expiry reject with no writes; future completion writes; expired release still works |
| `tests/reservation-visibility.test.ts` | 18 | a clerk gets not-found for another clerk's reservation |
| `tests/reservation-schemas.test.ts` | 6 | duplicate product lines are rejected by the schema |
| `tests/inventory-route-auth.test.ts` | 23 | clerks cannot update inventory (403) |

The Vitest suite (`npm test`) and the `node:test` lab (`node --experimental-vm-modules --test tests/runtime-expiry.test.mjs`) are
separate commands.

## Gaps

- No test creates two reservations concurrently for the last units of a product.
- No test covers an expired hold's effect on availability (there is no sweep to test).
- No test exercises `syncLowStockAlertForProduct` after release.

**Exercise — Goal:** write the concurrency plan. **Check:** describe a database-backed test that starts two transactions each
reserving the last 3 units, and state the expected outcome under `Serializable` (one commits, the other fails with a serialization
error that surfaces as a 500 unless mapped).
