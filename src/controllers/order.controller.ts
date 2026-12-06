import type { Request, Response } from 'express';
import type pg from 'pg';
import { withTransaction } from '../db.js';
import { isOwner, sessionOf } from '../middleware/auth.middleware.js';
import { validated } from '../middleware/validate.middleware.js';
import { findMenuAvailability, returnMenuPortions, takeMenuPortions } from '../models/menu.model.js';
import {
  findRecentOrders,
  insertOrder,
  lockOrder,
  lockOrderNumbers,
  nextOrderNumber,
  setOrderStatus,
} from '../models/order.model.js';
import { findStoreSettings } from '../models/settings.model.js';
import { HttpError, param } from '../utils/http.js';
import type { CartItem, MenuItem, OrderStatus } from '../utils/types.js';
import type { NewOrderInput, OrderStatusInput } from '../validators/order.validator.js';

const FINAL_STATUSES: readonly OrderStatus[] = ['completed', 'cancelled'];

// How many recent orders the dashboard loads.
const ORDER_LIST_LIMIT = 500;

// Takes the portions off the menu stock; fails if the item is gone, switched off or sold out.
const reserveMenuItem = async (client: pg.PoolClient, menuItemId: string, quantity: number): Promise<MenuItem> => {
  const reserved = await takeMenuPortions(client, menuItemId, quantity);
  if (reserved) return reserved;

  const item = await findMenuAvailability(client, menuItemId);
  if (!item) throw new HttpError(409, 'Ada menu di keranjang yang sudah dihapus. Muat ulang halaman.');
  if (!item.isAvailable) throw new HttpError(409, `${item.name} sedang tidak tersedia.`);
  throw new HttpError(409, `Stok ${item.name} tinggal ${item.stock} porsi.`);
};

// GET /api/orders
export const listOrders = async (_req: Request, res: Response) => {
  res.json({ orders: await findRecentOrders(ORDER_LIST_LIMIT) });
};

// POST /api/orders — checkout from the POS. Body checked by newOrderBody. Prices, tax and change are
// computed here from the database, never trusted from the browser. The logged-in account is the cashier.
export const createOrder = async (_req: Request, res: Response) => {
  const { account } = sessionOf(res);
  const input = validated<NewOrderInput>(res);

  const order = await withTransaction(async (client) => {
    await lockOrderNumbers(client);
    const taxRate = (await findStoreSettings(client))?.taxRate ?? 0;

    // Same menu item twice in the cart (e.g. with different notes) → reserve the total at once.
    const totals = new Map<string, number>();
    for (const item of input.items) totals.set(item.menuItemId, (totals.get(item.menuItemId) ?? 0) + item.quantity);
    const menuById = new Map<string, MenuItem>();
    for (const [menuItemId, quantity] of totals) menuById.set(menuItemId, await reserveMenuItem(client, menuItemId, quantity));

    const items: CartItem[] = input.items.map((item) => ({
      menuItem: menuById.get(item.menuItemId)!,
      quantity: item.quantity,
      ...(item.notes ? { notes: item.notes } : {}),
    }));

    const subtotal = items.reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0);
    const discount = Math.min(input.discount, subtotal);
    const tax = taxRate > 0 ? Math.round((subtotal - discount) * (taxRate / 100)) : 0;
    const total = Math.max(0, subtotal - discount + tax);

    let amountPaid = total;
    if (input.paymentMethod === 'cash') {
      if (input.amountPaid < total) throw new HttpError(400, 'Jumlah uang tunai kurang dari total tagihan.');
      amountPaid = input.amountPaid;
    }

    const orderNumber = await nextOrderNumber(client);
    return insertOrder(client, {
      orderNumber,
      customerName: input.customerName,
      tableNumber: input.tableNumber ?? null,
      orderType: input.orderType,
      items,
      subtotal,
      tax,
      discount,
      total,
      paymentMethod: input.paymentMethod,
      amountPaid,
      change: amountPaid - total,
      notes: input.notes,
      cashierLoginId: account.login_id,
      cashierName: account.name,
    });
  });

  res.status(201).json({ order });
};

// PATCH /api/orders/:id  { status } — kitchen flow. Body checked by orderStatusBody.
// Kasir move orders along; only the Owner may cancel. Finished orders are frozen; cancelling gives the portions back.
export const updateOrderStatus = async (req: Request, res: Response) => {
  const session = sessionOf(res);
  const id = param(req, 'id');
  const { status } = validated<OrderStatusInput>(res);
  if (status === 'cancelled' && !isOwner(session)) {
    throw new HttpError(403, 'Hanya Owner yang boleh membatalkan transaksi.');
  }

  const order = await withTransaction(async (client) => {
    const current = await lockOrder(client, id);
    if (!current) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    if (FINAL_STATUSES.includes(current.status)) {
      throw new HttpError(409, current.status === 'completed' ? 'Pesanan sudah selesai.' : 'Pesanan sudah dibatalkan.');
    }

    if (status === 'cancelled') {
      for (const ci of current.items) await returnMenuPortions(client, ci.menuItem.id, ci.quantity);
    }

    return setOrderStatus(client, id, status);
  });

  res.json({ order });
};
