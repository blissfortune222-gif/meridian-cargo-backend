import type { PaymentDocument } from '../../models/Payment';
import { GraphQLContext } from '../context';
import { requireAuth, requireAdmin } from '../guards';
import {
  createPayment,
  getPaymentById,
  listCustomerPayments,
  listAllPayments,
  updatePaymentStatus,
} from '../../services/paymentService';

function formatPayment(p: PaymentDocument) {
  const obj = p.toObject();
  return {
    id: obj._id.toString(),
    customerId: obj.customerId.toString(),
    packageId: obj.packageId.toString(),
    amount: obj.amount,
    currency: obj.currency,
    status: obj.status,
    paymentReference: obj.paymentReference,
    paymentMethod: obj.paymentMethod,
    paidAt: obj.paidAt ? obj.paidAt.toISOString() : null,
    createdAt: obj.createdAt.toISOString(),
    updatedAt: obj.updatedAt.toISOString(),
  };
}

export const paymentResolvers = {
  Query: {
    payments: async (_p: unknown, args: { page?: number; limit?: number; status?: any }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      const result = await listAllPayments({ page: args.page, limit: args.limit, status: args.status });
      return {
        items: result.items.map(formatPayment),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    },
    customerPayments: async (
      _p: unknown,
      args: { customerId: string; page?: number; limit?: number },
      ctx: GraphQLContext
    ) => {
      const { id, role } = requireAuth(ctx);
      const targetId = role === 'ADMIN' ? args.customerId : id;
      if (role !== 'ADMIN' && targetId !== id) {
        throw new Error('Not allowed to view another customer payments');
      }
      const result = await listCustomerPayments(targetId, { page: args.page, limit: args.limit });
      return {
        items: result.items.map(formatPayment),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    },
    payment: async (_p: unknown, { id }: { id: string }, ctx: GraphQLContext) => {
      const { id: requesterId, role } = requireAuth(ctx);
      const p = await getPaymentById(id, requesterId, role);
      return formatPayment(p);
    },
  },
  Mutation: {
    createPayment: async (_p: unknown, { input }: { input: any }, ctx: GraphQLContext) => {
      const { id, role } = requireAuth(ctx);
      const p = await createPayment(input, id, role);
      return formatPayment(p);
    },
    updatePayment: async (_p: unknown, { id, input }: { id: string; input: any }, ctx: GraphQLContext) => {
      const { role } = requireAdmin(ctx);
      const p = await updatePaymentStatus(id, input, role);
      return formatPayment(p);
    },
  },
};
