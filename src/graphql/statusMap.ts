import type { ShipmentStatus } from '../models/Package';

const GRAPHQL_TO_DB: Record<string, ShipmentStatus> = {
  Pending: 'Pending',
  Confirmed: 'Confirmed',
  Processing: 'Processing',
  In_Transit: 'In Transit',
  Arrived: 'Arrived',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
};

const DB_TO_GRAPHQL: Record<string, string> = {
  Pending: 'Pending',
  Confirmed: 'Confirmed',
  Processing: 'Processing',
  'In Transit': 'In_Transit',
  Arrived: 'Arrived',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
};

export function mapStatusIn(value: string): ShipmentStatus {
  const s = GRAPHQL_TO_DB[value];
  if (!s) throw new Error(`Unknown status: ${value}`);
  return s;
}

export function mapStatusOut(value: string): string {
  return DB_TO_GRAPHQL[value] || value;
}
