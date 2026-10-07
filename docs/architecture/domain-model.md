# Domain Model

```mermaid
erDiagram
  User ||--o{ Session : creates
  User ||--o{ InventoryReservation : creates
  User ||--o{ InventoryReservation : releases
  User ||--o{ InventoryReservation : completes
  User ||--o{ AuditLog : writes
  Product ||--o{ ReservationLine : appears_in
  InventoryReservation ||--|{ ReservationLine : contains
  Product ||--o| InventoryAlert : has_current_alert
```

## Entities

- `User`
  Schema/model file: `prisma/schema.prisma` model `User`
  Primary service owner: `src/services/authService.ts` via `authService.login()`
  Notes: The role on `User` is the root of route-level authorization in `src/lib/permissions/roles.ts`.

- `Session`
  Schema/model file: `prisma/schema.prisma` model `Session`
  Primary service owner: `src/services/authService.ts` via `authService.login()`
  Notes: Session lookup is re-verified on every request in `src/lib/auth/session.ts`.

- `Product`
  Schema/model file: `prisma/schema.prisma` model `Product`
  Primary service owner: `src/services/inventoryService.ts`
  Notes: `onHandQuantity` and `reservedQuantity` are both stored so reads stay cheap and reservation math stays explicit.

- `InventoryReservation`
  Schema/model file: `prisma/schema.prisma` model `InventoryReservation`
  Primary service owner: `src/services/reservationService.ts`
  Notes: Status transitions are restricted in `releaseReservation()` and `completeReservation()`.

- `ReservationLine`
  Schema/model file: `prisma/schema.prisma` model `ReservationLine`
  Primary service owner: `src/services/reservationService.ts`
  Notes: Snapshot fields preserve the product label even if the product later changes.

- `InventoryAlert`
  Schema/model file: `prisma/schema.prisma` model `InventoryAlert`
  Primary service owner: `src/services/alertService.ts` and `src/services/alerts/lowStockAlertService.ts`
  Notes: There is one current alert row per product, with status moving between `OPEN` and `RESOLVED`.

- `AuditLog`
  Schema/model file: `prisma/schema.prisma` model `AuditLog`
  Primary service owner: shared across `src/services/authService.ts`, `src/services/inventoryService.ts`, `src/services/reservationService.ts`, and `src/services/alertService.ts`
  Notes: Audit writes are intentionally kept inside the same transactions as domain mutations where possible.


## Reservation lifecycle and stock counters

| Transition | Service lines | `onHandQuantity` | `reservedQuantity` |
|---|---|---|---|
| create (`ACTIVE`) | `src/services/reservationService.ts:94-186` | — | + line quantity |
| release (`ACTIVE` -> `RELEASED`) | 187-246 | — | − line quantity |
| complete (`ACTIVE` -> `COMPLETED`, not expired) | 247-316 | − line quantity | − line quantity |

`availableQuantity` is always `onHandQuantity - reservedQuantity`. Expiry is stored (`expiresAt`) but no process releases expired
holds, so an expired `ACTIVE` reservation keeps reducing availability until someone releases it. Product edits cannot push
`onHandQuantity` below `reservedQuantity` (`src/services/inventoryService.ts:68-69`).

**Exercise — Goal:** find the leak. **Check:** search `src/` and `app/` for code that reads `expiresAt` after creation; you should find only
the completion guard at `reservationService.ts:260` and UI display.
