import type { Request } from 'express';
import { HttpError, requireNumber, requireOneOf, requireString } from '../utils/http.js';
import type { OrderStatus, OrderType, PaymentMethod } from '../utils/types.js';

const ORDER_TYPES = ['dine_in', 'takeaway', 'delivery'] as const;
const PAYMENT_METHODS = ['cash', 'qris', 'transfer', 'debit'] as const;
const ORDER_STATUSES = ['pending', 'accepted', 'processing', 'ready', 'completed', 'cancelled'] as const;

// What the POS sends at checkout. There are no prices in it: the controller takes them from the database.
export interface NewOrderInput {
  customerName: string;
  tableNumber?: string;
  orderType: OrderType;
  items: { menuItemId: string; quantity: number; notes: string }[];
  discount: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  notes: string;
}

// POST /api/orders
export const newOrderBody = (body: Record<string, unknown>): NewOrderInput => {
  if (!Array.isArray(body.items) || body.items.length === 0) throw new HttpError(400, 'Keranjang masih kosong.');
  if (body.items.length > 100) throw new HttpError(400, 'Terlalu banyak item dalam satu pesanan.');

  const items = body.items.map((raw: unknown) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
      menuItemId: requireString(item.menuItemId, 'Menu', { min: 1, max: 100 }),
      quantity: requireNumber(item.quantity, 'Jumlah', { min: 1, max: 999 }),
      notes: requireString(item.notes ?? '', 'Catatan item', { max: 200 }),
    };
  });

  const orderType = requireOneOf(body.orderType, ORDER_TYPES, 'Tipe pesanan');
  const tableNumber = requireString(body.tableNumber ?? '', 'Nomor meja', { max: 30 });

  return {
    customerName: requireString(body.customerName ?? '', 'Nama pelanggan', { max: 100 }) || 'Pelanggan',
    ...(orderType === 'dine_in' && tableNumber ? { tableNumber } : {}),
    orderType,
    items,
    discount: requireNumber(body.discount ?? 0, 'Diskon'),
    paymentMethod: requireOneOf(body.paymentMethod, PAYMENT_METHODS, 'Metode pembayaran'),
    amountPaid: requireNumber(body.amountPaid ?? 0, 'Jumlah bayar'),
    notes: requireString(body.notes ?? '', 'Catatan', { max: 500 }),
  };
};

export interface OrderStatusInput {
  status: OrderStatus;
}

// PATCH /api/orders/:id  { status }
export const orderStatusBody = (body: Record<string, unknown>): OrderStatusInput => ({
  status: requireOneOf(body.status, ORDER_STATUSES, 'Status pesanan'),
});

export interface OrderHistoryQuery {
  search: string;
  page: number;
}

// GET /api/orders/history?page=1&q=...  Never rejects: the search is cut to 100 characters and a page that
// isn't a number becomes 1 (the controller then keeps the page within the real number of pages).
export const orderHistoryQuery = (query: Request['query']): OrderHistoryQuery => {
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const requestedPage = Number.parseInt(typeof query.page === 'string' ? query.page : '1', 10);
  return { search, page: Number.isFinite(requestedPage) ? requestedPage : 1 };
};
