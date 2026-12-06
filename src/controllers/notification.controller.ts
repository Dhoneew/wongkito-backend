import type { Request, Response } from 'express';
import { isOwner, sessionOf } from '../middleware/auth.middleware.js';
import { findActiveOrders, findLowPortionMenuItems, findLowStockItems } from '../models/notification.model.js';

// Notifications are computed from the current data (no table to keep in sync):
//   - raw materials at or below their minimum
//   - menu items with only a few portions left
//   - orders waiting for the kitchen, and orders ready to be picked up (last 24 hours)

const LOW_PORTIONS = 5;
const ORDER_WINDOW_HOURS = 24;

interface Notification {
  id: string;
  category: 'order' | 'stock';
  level: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  createdAt: string;
  targetTab: 'orders' | 'inventory' | 'menu' | null;
}

// GET /api/notifications
export const listNotifications = async (_req: Request, res: Response) => {
  const owner = isOwner(sessionOf(res));

  const [stock, menu, orders] = await Promise.all([
    findLowStockItems(),
    findLowPortionMenuItems(LOW_PORTIONS),
    findActiveOrders(ORDER_WINDOW_HOURS),
  ]);

  const notifications: Notification[] = [
    ...orders.map((o): Notification => ({
      id: `order-${o.id}-${o.status}`,
      category: 'order',
      level: 'info',
      title: o.status === 'pending' ? 'Pesanan Baru Masuk' : 'Pesanan Siap Diambil',
      description:
        o.status === 'pending'
          ? `Pesanan ${o.orderNumber} (${o.customerName}, ${o.itemsCount} item) menunggu diproses.`
          : `Pesanan ${o.orderNumber} (${o.customerName}) sudah siap diambil.`,
      createdAt: o.createdAt.toISOString(),
      targetTab: 'orders',
    })),
    ...stock.map((s): Notification => {
      const empty = s.currentStock <= 0;
      return {
        id: `stock-${s.id}`,
        category: 'stock',
        level: empty ? 'critical' : 'warning',
        title: empty ? 'Stok Bahan Habis' : 'Peringatan Stok Menipis',
        description: `${s.name} tersisa ${s.currentStock} ${s.unit} (batas minimum ${s.minStock} ${s.unit}).`,
        createdAt: s.updatedAt.toISOString(),
        targetTab: 'inventory',
      };
    }),
    ...menu.map((m): Notification => ({
      id: `menu-${m.id}`,
      category: 'stock',
      level: m.stock === 0 ? 'critical' : 'warning',
      title: m.stock === 0 ? 'Menu Habis' : 'Porsi Menu Hampir Habis',
      description: m.stock === 0 ? `${m.name} sudah habis.` : `${m.name} tinggal ${m.stock} porsi.`,
      createdAt: m.updatedAt.toISOString(),
      // Only the Owner can open the menu page.
      targetTab: owner ? 'menu' : null,
    })),
  ];

  notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ notifications });
};
