import type { Order, StatsSummary } from '@resto-qr/types';

export function summarizeOrders(orders: Order[], now = new Date()): StatsSummary {
  const dishCounts = new Map<string, number>();
  const peakHours = new Map<number, number>();
  const dailyRevenue = new Map<string, number>();
  const preparationTimes: number[] = [];

  for (const order of orders) {
    const hour = new Date(order.createdAt).getUTCHours();
    peakHours.set(hour, (peakHours.get(hour) ?? 0) + 1);
    for (const line of order.lines) {
      dishCounts.set(line.dishName, (dishCounts.get(line.dishName) ?? 0) + line.quantity);
    }

    if (order.status !== 'cancelled' && order.status !== 'refused') {
      const day = new Date(order.createdAt).toISOString().slice(0, 10);
      dailyRevenue.set(day, (dailyRevenue.get(day) ?? 0) + order.total);
    }

    const started = order.history.find((change) => change.status === 'in_preparation');
    const ready = started && order.history.find(
      (change) => change.status === 'ready' && change.at >= started.at
    );
    if (started && ready) {
      const seconds = (Date.parse(ready.at) - Date.parse(started.at)) / 1000;
      if (Number.isFinite(seconds) && seconds >= 0) preparationTimes.push(seconds);
    }
  }

  const periods = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const day = date.toISOString().slice(0, 10);
    return {
      period: date.toLocaleDateString('fr-FR', { weekday: 'short' }),
      amount: dailyRevenue.get(day) ?? 0,
    };
  });

  return {
    topDishes: [...dishCounts]
      .map(([dishName, count]) => ({ dishName, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    avgPreparationSeconds: preparationTimes.length
      ? Math.round(preparationTimes.reduce((total, seconds) => total + seconds, 0) / preparationTimes.length)
      : 0,
    revenueByPeriod: periods,
    peakHours: [...peakHours]
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3),
  };
}
