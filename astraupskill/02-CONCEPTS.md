# Concepts: ownership, time, and atomic CRUD

CRUD is not just four database verbs. In ww36, completion is a domain transition with authorization, temporal validity, inventory accounting, and audit obligations. Ownership is enforced while reading: clerks see only reservations they created, while managers and owners can see the broader set. That decision belongs in the repository query used by every service path. A later service check cannot repair a record that was already selected without the right visibility rule.

Temporal validity is a second boundary. `expiresAt` is data supplied at creation and validated as future input, but time moves after the row is stored. Therefore creation validation cannot guarantee completion validity forever. The completion service must re-evaluate the current clock at the mutation point. The comparison is intentionally `<=`, so an exact boundary is expired. A conflict is appropriate because the request shape is valid but the resource state no longer permits the requested transition.

Atomicity ties the pieces together. Product counters, alert reconciliation, reservation status, and audit logging are executed through the same serializable transaction client. If the expiry guard throws, no counter update or audit row should occur. Release has different semantics: it is the compensating operation that clears an expired hold. This distinction is a useful review question: does a guard reject an unsafe transition while leaving a recovery transition available? A senior review also asks whether the rule is centralized, whether the error maps to a stable HTTP response, and whether concurrent callers can both pass the check. Serializable isolation protects the write sequence; the guard explains the business decision.


## Availability is a derived number

`availableQuantity = onHandQuantity - reservedQuantity` (`src/services/inventoryService.ts:27`,
`reservationService.ts:64` and `115`). Creation checks it per line inside a serializable transaction (`reservationService.ts:108-126`)
and then increments `reservedQuantity` (128-140). Product edits refuse to set `onHandQuantity` below `reservedQuantity`
(`inventoryService.ts:68-69`).

## What expiry does not do

Nothing in the code releases expired holds. A search for `expiresAt` outside `reservationService.ts` finds only the creation
schema (`src/lib/validation/reservationSchemas.ts:19, 36`) and UI display. So an expired `ACTIVE` reservation keeps its units in
`reservedQuantity`, and they stay unavailable to new reservations until an OWNER or MANAGER releases it. The completion guard
makes expired holds unsellable; it does not make their stock available again.

**Exercise — Goal:** compute availability across expiry. **Check:** a product has `onHandQuantity` 10 and one expired `ACTIVE`
reservation for 4. State the available quantity a new reservation sees (6) and the lines that make it so.
