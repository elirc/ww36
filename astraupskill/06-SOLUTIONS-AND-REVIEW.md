# Solutions and review rubric

Exercise 1 should predict completion: the row is visible, active, and not expired, so each product line may be checked and the transaction can move the reservation to `COMPLETED`. Exercise 2 should predict a not-found result from `findVisibleById`; returning forbidden would disclose that the ID belongs to another user. Exercise 3 should build an expired `ACTIVE` fixture and assert a `CONFLICT` error plus no stock, alert, or audit calls. The important assertion is against the real `reservationService`, because a copied predicate cannot prove production ordering.

For the route-placement review, the service is the correct home because completion can have more than one caller and the rule depends on loaded reservation state. For the recovery exercise, release remains legal for an expired active row and decrements only `reservedQuantity`; completion decrements both counters and represents a sale. Confusing those operations is a data integrity defect.

Use this rubric when reviewing a peer patch. Full credit requires the guard to run after visibility and active-status checks, inside the transaction, before product updates; a stable `ConflictError`; a focused regression test; and documentation that explains why release remains available. Deduct for checking only the UI, relying on client time, changing the schema without a migration need, or blocking release. A senior reviewer should ask whether a concurrent completion can pass twice; serializable transaction behavior remains the protection for the write sequence. The patch should also preserve audit semantics for successful completions and avoid adding an audit row for the rejected transition unless product policy explicitly requires rejected-attempt logging.


## Solutions to the additional exercises

6. Availability subtracts `reservedQuantity` regardless of expiry, and nothing decrements it when a hold expires. A periodic job that
   selects `ACTIVE` reservations with `expiresAt <= now` and calls the existing release path would reuse its counter and audit
   logic.
7. Only OWNER and MANAGER (`src/lib/permissions/roles.ts:17`). The clerk who created the hold cannot even release it early.
8. Accepted. The units stay reserved for ten years unless someone releases them.

## Senior-review findings outside the patch

1. **Expired holds are never released automatically** — no code acts on `expiresAt` after creation except the new completion guard
   (`src/services/reservationService.ts:260-262`). Stock leaks into `reservedQuantity`.
2. **No upper bound on `expiresAt`** — `src/lib/validation/reservationSchemas.ts:19, 36` only require the future.
3. **Counter updates are unguarded in SQL** — `src/repositories/productRepository.ts:61-85` increments and decrements blindly; the
   service checks for drift first (`reservationService.ts:203-205, 273-275`), so correctness depends on serializable isolation.
4. **Serialization failures are not mapped** — every lifecycle method uses `Serializable` (for example line 313) without a retry,
   so contention returns a generic error.
5. **Clerks cannot release their own holds** — a policy choice in `roles.ts:17` that increases reliance on managers for cleanup.
6. **Release does not check expiry or reason** — any manager can release any hold; the reason is optional
   (`reservationSchemas.ts:48`).
