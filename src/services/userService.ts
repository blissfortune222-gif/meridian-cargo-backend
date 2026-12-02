import { Types } from "mongoose";

import { User, UserDocument } from "../models/User";
import { Package } from "../models/Package";
import { NotFoundError } from "../utils/validators";

export interface CustomerStats {
  total: number;
  active: number;
  completed: number;
}

interface CustomerListOptions {
  page?: number;
  limit?: number;
  search?: string;
}

/**
 * Escape special regex characters in customer search terms.
 */
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validate a MongoDB customer ID.
 */
function validateCustomerId(id: string): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new NotFoundError("Customer not found");
  }
}

/**
 * Find a customer and ensure the account belongs to a CUSTOMER.
 */
async function ensureCustomerExists(id: string): Promise<UserDocument> {
  validateCustomerId(id);

  const customer = await User.findOne({
    _id: id,
    role: "CUSTOMER",
  });

  if (!customer) {
    throw new NotFoundError("Customer not found");
  }

  return customer;
}

/**
 * LIST CUSTOMERS
 *
 * Supports:
 * - Pagination
 * - Search by name
 * - Search by email
 * - Search by company
 * - Newest customers first
 */
export async function listCustomers(
  options: CustomerListOptions = {},
): Promise<{
  items: UserDocument[];
  total: number;
  page: number;
  limit: number;
}> {
  const page = Math.max(1, Math.floor(options.page || 1));

  const limit = Math.min(100, Math.max(1, Math.floor(options.limit || 20)));

  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {
    role: "CUSTOMER",
  };

  const search = options.search?.trim();

  if (search) {
    const safeSearch = escapeRegex(search);

    filter.$or = [
      {
        name: {
          $regex: safeSearch,
          $options: "i",
        },
      },
      {
        email: {
          $regex: safeSearch,
          $options: "i",
        },
      },
      {
        company: {
          $regex: safeSearch,
          $options: "i",
        },
      },
    ];
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),

    User.countDocuments(filter),
  ]);

  return {
    items,
    total,
    page,
    limit,
  };
}

/**
 * GET CUSTOMER BY ID
 */
export async function getCustomerById(id: string): Promise<UserDocument> {
  return ensureCustomerExists(id);
}

/**
 * SEARCH CUSTOMERS
 *
 * Searches customer name, email and company.
 */
export async function searchCustomers(
  term: string,
  limit = 20,
): Promise<UserDocument[]> {
  const search = term.trim();

  if (!search) {
    return [];
  }

  const safeSearch = escapeRegex(search);

  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));

  return User.find({
    role: "CUSTOMER",

    $or: [
      {
        name: {
          $regex: safeSearch,
          $options: "i",
        },
      },
      {
        email: {
          $regex: safeSearch,
          $options: "i",
        },
      },
      {
        company: {
          $regex: safeSearch,
          $options: "i",
        },
      },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(safeLimit);
}

/**
 * GET CUSTOMER SHIPMENT HISTORY
 *
 * Returns all shipments belonging to one customer.
 */
export async function getCustomerShipmentHistory(customerId: string) {
  await ensureCustomerExists(customerId);

  return Package.find({
    customerId,
  }).sort({
    createdAt: -1,
  });
}

/**
 * GET CUSTOMER SHIPMENT STATISTICS
 *
 * total     = all customer shipments
 * active    = shipments not yet delivered or cancelled
 * completed = delivered shipments
 */
export async function getCustomerStats(
  customerId: string,
): Promise<CustomerStats> {
  await ensureCustomerExists(customerId);

  const [total, active, completed] = await Promise.all([
    Package.countDocuments({
      customerId,
    }),

    Package.countDocuments({
      customerId,
      status: {
        $in: ["Pending", "Confirmed", "Processing", "In_Transit", "Arrived"],
      },
    }),

    Package.countDocuments({
      customerId,
      status: "Delivered",
    }),
  ]);

  return {
    total,
    active,
    completed,
  };
}

/**
 * ACTIVATE OR DEACTIVATE CUSTOMER
 *
 * isActive = true  -> customer can access account
 * isActive = false -> customer account is deactivated
 */
export async function setCustomerActive(
  customerId: string,
  isActive: boolean,
): Promise<UserDocument> {
  const customer = await ensureCustomerExists(customerId);

  customer.isActive = isActive;

  await customer.save();

  return customer;
}
