import assert from 'node:assert/strict';
import test from 'node:test';
import type { Order } from '@resto-qr/types';
import { summarizeOrders } from '../src/core/stats.ts';

const order = (overrides: Partial<Order>): Order => ({
  id: 'order-1',
  number: 1,
  restaurantId: 'restaurant-1',
  status: 'served',
  lines: [
    {
      id: 'line-1',
      dishId: 'dish-1',
      dishName: 'Tajine',
      quantity: 2,
      removedIngredients: [],
      addedIngredients: [],
      unitPrice: 10,
      lineTotal: 20,
    },
  ],
  total: 20,
  createdAt: '2026-01-05T13:00:00.000Z',
  updatedAt: '2026-01-05T13:10:00.000Z',
  history: [
    { status: 'in_preparation', at: '2026-01-05T13:00:00.000Z' },
    { status: 'ready', at: '2026-01-05T13:10:00.000Z' },
  ],
  ...overrides,
});

test('statistics aggregate dish quantity, preparation duration, hourly peaks, and exclude cancelled revenue', () => {
  const cancelled = order({
    id: 'order-2',
    number: 2,
    status: 'cancelled',
    total: 90,
    lines: [],
    history: [],
  });
  const stats = summarizeOrders([order({}), cancelled], new Date('2026-01-05T20:00:00.000Z'));

  assert.deepEqual(stats.topDishes, [{ dishName: 'Tajine', count: 2 }]);
  assert.equal(stats.avgPreparationSeconds, 600);
  assert.equal(stats.revenueByPeriod.reduce((total, day) => total + day.amount, 0), 20);
  assert.deepEqual(stats.peakHours[0], { hour: 13, count: 2 });
});
