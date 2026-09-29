import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const transactionMock = vi.fn();
const findVisibleByIdMock = vi.fn();

vi.mock("@/lib/prisma/client", () => ({
  prisma: {
    $transaction: transactionMock,
  },
}));

vi.mock("@/repositories/reservationRepository", () => ({
  reservationRepository: {
    findVisibleById: findVisibleByIdMock,
    listVisible: vi.fn(),
    create: vi.fn(),
    updateLifecycle: vi.fn(),
  },
}));

const { ConflictError } = await import("@/lib/http/errors");
const { reservationService } = await import("@/services/reservationService");

describe("reservationService.releaseReservation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-21T20:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  it("rejects releasing a reservation that is already completed", async () => {
    // This matters because lifecycle bugs here would double-release stock and
    // corrupt both inventory counters and audit history under real operations.
    transactionMock.mockImplementation(async (callback: (tx: object) => Promise<unknown>) =>
      callback({}),
    );

    findVisibleByIdMock.mockResolvedValue({
      id: "reservation-1",
      code: "RES-ABC12345",
      customerName: "Taylor Reed",
      customerEmail: null,
      notes: null,
      status: "COMPLETED",
      expiresAt: new Date(),
      createdAt: new Date(),
      createdBy: {
        id: "manager-1",
        name: "Mina Manager",
        email: "manager@corner-store.test",
        role: "MANAGER",
      },
      lines: [],
    });

    await expect(
      reservationService.releaseReservation(
        "reservation-1",
        { reason: "operator mistake" },
        {
          id: "manager-1",
          email: "manager@corner-store.test",
          name: "Mina Manager",
          role: "MANAGER",
        },
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects completing an active reservation after its expiry", async () => {
    transactionMock.mockImplementation(async (callback: (tx: object) => Promise<unknown>) =>
      callback({}),
    );

    findVisibleByIdMock.mockResolvedValue({
      id: "reservation-expired",
      code: "RES-EXPIRED",
      customerName: "Taylor Reed",
      customerEmail: null,
      notes: null,
      status: "ACTIVE",
      expiresAt: new Date(Date.now() - 1_000),
      createdAt: new Date(Date.now() - 120_000),
      createdBy: {
        id: "manager-1",
        name: "Mina Manager",
        email: "manager@corner-store.test",
        role: "MANAGER",
      },
      lines: [],
    });

    await expect(
      reservationService.completeReservation(
        "reservation-expired",
        {},
        {
          id: "manager-1",
          email: "manager@corner-store.test",
          name: "Mina Manager",
          role: "MANAGER",
        },
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("treats an expiry timestamp equal to now as expired", async () => {
    transactionMock.mockImplementation(async (callback: (tx: object) => Promise<unknown>) =>
      callback({}),
    );
    findVisibleByIdMock.mockResolvedValue({
      id: "reservation-at-boundary",
      code: "RES-BOUNDARY",
      customerName: "Taylor Reed",
      customerEmail: null,
      notes: null,
      status: "ACTIVE",
      expiresAt: new Date("2026-09-21T20:00:00.000Z"),
      createdAt: new Date("2026-09-21T19:00:00.000Z"),
      createdBy: null,
      lines: [],
    });

    await expect(
      reservationService.completeReservation("reservation-at-boundary", {}, {
        id: "manager-1", email: "manager@test", name: "Manager", role: "MANAGER",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
