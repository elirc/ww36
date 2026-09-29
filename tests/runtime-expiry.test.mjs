import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadTypeScript } from './helpers/load-typescript.mjs';

const NOW = Date.parse('2026-09-21T20:00:00.000Z');
class FixedDate extends Date { constructor(...args) { super(args.length ? args[0] : NOW); } static now() { return NOW; } }
const calls = { product: 0, audit: 0, alert: 0, lifecycle: 0 };
const product = { id: 'p1', sku: 'SKU-1', name: 'Coffee', onHandQuantity: 10, reservedQuantity: 2, reorderPoint: 1, isActive: true };
const active = (expiresAt) => ({ id: 'r1', code: 'RES-R1', customerName: 'Taylor Reed', customerEmail: null, notes: null, status: 'ACTIVE', expiresAt, createdAt: new Date('2026-09-21T18:00:00Z'), createdBy: null, lines: [{ id: 'line-1', productId: 'p1', quantity: 2, productSnapshotName: 'Coffee', productSnapshotSku: 'SKU-1', product }] });
let current = active(new Date('2026-09-21T19:00:00Z'));
const reservationRepository = {
  findVisibleById: async () => current,
  updateLifecycle: async (id, data) => { calls.lifecycle++; current = { ...current, ...data }; return current; },
};
const productRepository = {
  adjustReservedQuantity: async () => { calls.product++; return product; },
  adjustOnHandAndReserved: async () => { calls.product++; return product; },
};
const service = await loadTypeScript('src/services/reservationService.ts', {
  root: path.resolve('.'),
  globals: { Date: FixedDate },
  stubs: {
    '@prisma/client': { AuditAction: { RESERVATION_CREATED: 'RESERVATION_CREATED', RESERVATION_RELEASED: 'RESERVATION_RELEASED', RESERVATION_COMPLETED: 'RESERVATION_COMPLETED' }, Prisma: { TransactionIsolationLevel: { Serializable: 'Serializable' } }, ReservationStatus: { ACTIVE: 'ACTIVE', RELEASED: 'RELEASED', COMPLETED: 'COMPLETED' } },
    '@/lib/http/errors': { ConflictError: class ConflictError extends Error { constructor(message, details) { super(message); this.code = 'CONFLICT'; this.details = details; } }, NotFoundError: class NotFoundError extends Error {} },
    '@/lib/prisma/client': { prisma: { $transaction: async (fn) => fn({}) } },
    '@/repositories/reservationRepository': { reservationRepository },
    '@/repositories/productRepository': { productRepository },
    '@/repositories/auditLogRepository': { auditLogRepository: { create: async () => { calls.audit++; } } },
    '@/services/alerts/lowStockAlertService': { syncLowStockAlertForProduct: async () => { calls.alert++; } },
  },
});

test('expired completion rejects at the transition boundary without writes', async () => {
  current = active(new Date('2026-09-21T19:00:00Z'));
  await assert.rejects(() => service.reservationService.completeReservation('r1', {}, { id: 'u1', role: 'MANAGER' }), /Expired reservations/);
  assert.deepEqual(calls, { product: 0, audit: 0, alert: 0, lifecycle: 0 });
});

test('exact expiry timestamp is rejected without writes', async () => {
  current = active(new Date(NOW));
  calls.product = calls.audit = calls.alert = calls.lifecycle = 0;
  await assert.rejects(() => service.reservationService.completeReservation('r1', {}, { id: 'u1', role: 'MANAGER' }), /Expired reservations/);
  assert.deepEqual(calls, { product: 0, audit: 0, alert: 0, lifecycle: 0 });
});

test('future completion mutates stock and writes lifecycle/audit side effects', async () => {
  current = active(new Date('2026-09-21T21:00:00Z'));
  calls.product = calls.audit = calls.alert = calls.lifecycle = 0;
  const result = await service.reservationService.completeReservation('r1', {}, { id: 'u1', role: 'MANAGER' });
  assert.equal(result.status, 'COMPLETED');
  assert.equal(calls.product, 1);
  assert.equal(calls.audit, 1);
  assert.equal(calls.alert, 1);
  assert.equal(calls.lifecycle, 1);
});

test('release remains available for an expired hold', async () => {
  current = active(new Date('2026-09-21T19:00:00Z'));
  calls.product = calls.audit = calls.alert = calls.lifecycle = 0;
  const result = await service.reservationService.releaseReservation('r1', {}, { id: 'u1', role: 'MANAGER' });
  assert.equal(result.status, 'RELEASED');
  assert.equal(calls.product, 1);
  assert.equal(calls.audit, 1);
  assert.equal(calls.alert, 1);
  assert.equal(calls.lifecycle, 1);
});
