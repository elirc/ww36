# Practice exercises

Exercise 1, prediction: an `ACTIVE` reservation with `expiresAt` one minute in the future calls `completeReservation`. Predict whether the service enters the product loop and which status it writes. Explain why the status check and time check both pass. Grade yourself on identifying that the new guard is a narrow temporal rule, not a general active-state replacement.

Exercise 2, trace ownership: a clerk calls completion with an ID created by another clerk. Identify the repository predicate that prevents selection, the resulting error, and why the service must not reveal whether the row exists. A strong answer names `createdByUserId` filtering and the intentional not-found response. A weak answer only says “authorization fails.”

Exercise 3, write a regression test for an expired reservation with one line. Mock `productRepository.adjustOnHandAndReserved`, `syncLowStockAlertForProduct`, and `auditLogRepository.create`; call the real service; assert the conflict and zero calls. Include an actor whose identity matches the fixture. This tests both the outcome and the side-effect boundary.

Exercise 4, review a proposed change that moves the expiry check into the completion route. List two risks: another caller can bypass the route, and domain behavior becomes duplicated across entry points. Then propose a smaller patch in the service. Exercise 5, design the recovery test: release an expired active reservation and verify it is allowed, because release removes the hold. For each exercise, write the expected status, error code, and database side effects before running code. The review rubric is 40% correct trace, 30% invariant reasoning, 20% meaningful assertions, and 10% clear explanation of the authorization and concurrency boundary.
