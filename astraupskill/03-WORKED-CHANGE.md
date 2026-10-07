# Worked change: reject expired completion

Before the change, `completeReservation` checked only `reservation.status !== ACTIVE`. An active row remained completable even when its `expiresAt` was yesterday. The method then iterated lines, decremented `onHandQuantity` and `reservedQuantity`, synchronized alerts, changed the status to `COMPLETED`, and wrote an audit event. That sequence was internally transactional but semantically stale: an expired hold could still consume inventory.

The change is one service guard immediately after the existing status guard:

```ts
if (reservation.expiresAt <= new Date()) {
  throw new ConflictError(
    "Expired reservations cannot be completed; release the hold first",
  );
}
```

The exact location matters. It runs after visibility and status checks, inside the serializable transaction, and before the first product mutation. It does not move the rule into the route because services are the reusable domain boundary. It does not block release because operators need a way to return reserved stock after expiry. The added test uses an expired `ACTIVE` reservation with no lines, then calls the real `reservationService.completeReservation` and expects the service's conflict code. This proves the guard is reached before line processing.

A useful extension exercise is to assert that `adjustOnHandAndReserved`, alert sync, lifecycle update, and audit creation remain untouched when the guard throws. The portable regression does this with a nonempty product line and a frozen clock, then covers the future-success path so the test proves the guard is selective rather than disabling completion. Another extension is to inject a clock abstraction if deterministic time tests become numerous. For this bounded fix, a direct `Date` comparison is readable and consistent with existing schema validation. Reviewers should check the before snapshot under `astraupskill/snapshots`, the changed service line, and the test's actor identity together. This before-and-after comparison is also a maintenance aid. If expiry policy changes later, the snapshot makes the original assumption visible, while the test documents the boundary that must be reconsidered. The patch stays easy to revert or extend.


## Exact diff

Comparing `snapshots/src-services-reservationService.ts.before` with the current file (ignoring line endings) shows exactly four
added lines, at `src/services/reservationService.ts:260-263`; nothing else changed. The test snapshot
`snapshots/tests-reservation-service-transition.test.ts.before` shows the Vitest file before the expiry cases at lines 72 and 109
were added.

**Exercise — Goal:** prove placement. **Check:** list the lines between the start of the transaction callback (253) and the guard
(260); all of them are reads or checks (254 visible read, 256-258 status), so no write can precede the guard.
