import type { UserDocument } from '../../models/User';
import { GraphQLContext } from '../context';
import { requireAdmin } from '../guards';
import {
  listCustomers,
  getCustomerById,
  searchCustomers,
  getCustomerShipmentHistory,
  getCustomerStats,
  setCustomerActive,
} from '../../services/userService';
import { formatPackage } from './package';

function formatUser(user: UserDocument) {
  const obj = user.toObject();
  return {
    id: obj._id.toString(),
    name: obj.name,
    email: obj.email,
    company: obj.company,
    phone: obj.phone,
    country: obj.country,
    role: obj.role,
    isActive: obj.isActive,
    createdAt: obj.createdAt.toISOString(),
    updatedAt: obj.updatedAt.toISOString(),
  };
}

export const userResolvers = {
  Query: {
    customers: async (_p: unknown, args: { page?: number; limit?: number; search?: string }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      const result = await listCustomers({
        page: args.page,
        limit: args.limit,
        search: args.search,
      });
      return {
        items: result.items.map(formatUser),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    },
    customer: async (_p: unknown, { id }: { id: string }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      const user = await getCustomerById(id);
      return formatUser(user);
    },
    searchCustomers: async (_p: unknown, { term }: { term: string }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      const items = await searchCustomers(term);
      return items.map(formatUser);
    },
    customerShipmentHistory: async (_p: unknown, { customerId }: { customerId: string }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      const items = await getCustomerShipmentHistory(customerId);
      return items.map(formatPackage);
    },
    customerStats: async (_p: unknown, { customerId }: { customerId: string }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      return getCustomerStats(customerId);
    },
  },
  Mutation: {
    setCustomerActive: async (
      _p: unknown,
      { customerId, isActive }: { customerId: string; isActive: boolean },
      ctx: GraphQLContext
    ) => {
      requireAdmin(ctx);
      const user = await setCustomerActive(customerId, isActive);
      return formatUser(user);
    },
  },
};
