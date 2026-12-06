import type { Request, Response } from 'express';
import { getSalesSummary } from '../models/dashboard.model.js';

// How many best sellers the dashboard shows.
const TOP_MENU_LIMIT = 5;

// GET /api/dashboard/summary — today, today per hour, the last 7 days and the best sellers.
export const getSummary = async (_req: Request, res: Response) => {
  res.json(await getSalesSummary(TOP_MENU_LIMIT));
};
