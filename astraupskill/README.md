# ww36 CRUD upskill lab

Read the production [`reservationService.ts`](../src/services/reservationService.ts), the regression [`reservation-service-transition.test.ts`](../tests/reservation-service-transition.test.ts), and the exact original [`reservationService.ts.before`](snapshots/src-services-reservationService.ts.before) while following this lab.

This lab follows one concrete inventory reservation defect in ww36. The application already uses serializable Prisma transactions, visibility scoping, and lifecycle guards. The added behavior closes a narrower boundary: an active reservation whose `expiresAt` is in the past must not be completed. Completion decrements on-hand stock and reserved stock, so allowing it after expiry can turn an operator's stale hold into a sale. Releasing remains the cleanup operation for an expired hold.

Read `src/services/reservationService.ts` with `src/repositories/reservationRepository.ts`, then run the focused Vitest file. Trace the `completeReservation` call from the API route to `getVisibleReservationOrThrow`, the status check, the expiry check, and finally the stock mutation loop. The goal is to learn where a business rule belongs: request schemas protect shape, route helpers protect transport errors, repositories protect persistence vocabulary, and the service owns cross-record invariants.

The worked change is deliberately small. It compares the persisted `Date` with a fresh clock value inside the transaction before any product update or audit write. The new regression test supplies an expired active reservation and proves that a `ConflictError` is raised. Existing release behavior is preserved because an expired hold still needs a safe path to return reserved quantity to availability. When reviewing this lab, ask whether the rule is observable, whether its error is stable, and whether the transaction can leave counters partially changed. Those questions connect junior CRUD implementation to production ownership and concurrency reasoning. Keep the exercise grounded in these files and values. The reservation ID, actor role, status enum, expiry date, repository method, and audit action are all inspectable facts. A reviewer should be able to reproduce the decision from the trace without inventing product policy. That discipline makes the course useful during a real incident review.


## Course map

| File | Topic |
|---|---|
| [01-CODEBASE-MAP.md](01-CODEBASE-MAP.md) | Route to repository, with line numbers |
| [02-CONCEPTS.md](02-CONCEPTS.md) | Ownership, time and atomic counters; what expiry does not do |
| [03-WORKED-CHANGE.md](03-WORKED-CHANGE.md) | The four-line guard |
| [04-TESTING-AND-DEBUGGING.md](04-TESTING-AND-DEBUGGING.md) | Both harnesses and gaps |
| [05-PRACTICE.md](05-PRACTICE.md) | Exercises with Goal and Check |
| [06-SOLUTIONS-AND-REVIEW.md](06-SOLUTIONS-AND-REVIEW.md) | Answers and senior-review findings |
| [07-TRACE-LAB.md](07-TRACE-LAB.md) | Expired vs future traces |
| [VERIFICATION.md](VERIFICATION.md) | What was and was not run |

The most important limit: the guard stops expired holds from being sold, but nothing ever releases them, so their units stay
reserved until a manager acts (see [06-SOLUTIONS-AND-REVIEW.md](06-SOLUTIONS-AND-REVIEW.md)).
