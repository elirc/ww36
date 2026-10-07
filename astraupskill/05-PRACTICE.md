# Practice exercises

Exercise 1, prediction: an `ACTIVE` reservation with `expiresAt` one minute in the future calls `completeReservation`. Predict whether the service enters the product loop and which status it writes. Explain why the status check and time check both pass. Grade yourself on identifying that the new guard is a narrow temporal rule, not a general active-state replacement.

Exercise 2, trace ownership: a clerk calls completion with an ID created by another clerk. Identify the repository predicate that prevents selection, the resulting error, and why the service must not reveal whether the row exists. A strong answer names `createdByUserId` filtering and the intentional not-found response. A weak answer only says “authorization fails.”

Exercise 3, write a regression test for an expired reservation with one line. Mock `productRepository.adjustOnHandAndReserved`, `syncLowStockAlertForProduct`, and `auditLogRepository.create`; call the real service; assert the conflict and zero calls. Include an actor whose identity matches the fixture. This tests both the outcome and the side-effect boundary.

Exercise 4, review a proposed change that moves the expiry check into the completion route. List two risks: another caller can bypass the route, and domain behavior becomes duplicated across entry points. Then propose a smaller patch in the service. Exercise 5, design the recovery test: release an expired active reservation and verify it is allowed, because release removes the hold. For each exercise, write the expected status, error code, and database side effects before running code. The review rubric is 40% correct trace, 30% invariant reasoning, 20% meaningful assertions, and 10% clear explanation of the authorization and concurrency boundary.


## Goals and Checks for the exercises above

1. **Goal:** predict success. **Check:** the trace passes lines 256 and 260 and reaches the line loop at 264; final status `COMPLETED`.
2. **Goal:** trace ownership. **Check:** today a clerk is stopped by the permission check (403) before the repository; name
   `roles.ts:17`. The `createdByUserId` predicate (`reservationRepository.ts:42`) protects single reads and lists instead.
3. **Goal:** assert side effects. **Check:** zero calls to `adjustOnHandAndReserved`, `syncLowStockAlertForProduct`,
   `updateLifecycle` and `auditLogRepository.create`.
4. **Goal:** reject route placement. **Check:** you name a non-route caller that would bypass it (a job or a script calling the service).
5. **Goal:** recovery. **Check:** release of an expired `ACTIVE` reservation succeeds and only `reservedQuantity` decreases.

## Additional exercises

6. **Goal:** find the stock leak. **Check:** explain why expired holds still reduce availability and propose where an automatic
   release would run (a scheduled job calling `releaseReservation` with a system actor, or a query-time filter).
7. **Goal:** read the clerk workflow. **Check:** a clerk creates a hold that expires; list who can release it (OWNER, MANAGER) and why the
   clerk cannot (`manageReservationLifecycle` excludes CLERK).
8. **Goal:** bound the hold. **Check:** confirm the schema has no maximum `expiresAt` (`reservationSchemas.ts:19, 36`) and describe the
   effect of a hold that expires in ten years.
