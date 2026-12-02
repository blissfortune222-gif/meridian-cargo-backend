import { GraphQLContext } from '../context';
import { requireAdmin, requireAuth } from '../guards';
import { Package } from '../../models/Package';
import { User } from '../../models/User';
import { Payment } from '../../models/Payment';

export const dashboardResolvers = {
  Query: {
    adminDashboard: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireAdmin(ctx);

      const [totalPackages, totalCustomers, inTransit, delivered, pending] = await Promise.all([
        Package.countDocuments({}),
        User.countDocuments({ role: 'CUSTOMER' }),
        Package.countDocuments({ status: 'In Transit' }),
        Package.countDocuments({ status: 'Delivered' }),
        Package.countDocuments({ status: 'Pending' }),
      ]);

      const payments = await Payment.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' },
            paid: { $sum: { $cond: [{ $eq: ['$status', 'PAID'] }, '$amount', 0] } },
          },
        },
      ]);
      const totalPayments = payments[0]?.total || 0;
      const paidPayments = payments[0]?.paid || 0;

      return {
        totalPackages,
        totalCustomers,
        inTransitPackages: inTransit,
        deliveredPackages: delivered,
        pendingPackages: pending,
        totalPayments,
        paidPayments,
        outstandingPayments: totalPayments - paidPayments,
      };
    },
    customerDashboard: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const { id } = requireAuth(ctx);
      // Customers only see their own dashboard.
      const customerId = ctx.user?.role === 'ADMIN' ? id : id;

      const [totalPackages, active, delivered, pending] = await Promise.all([
        Package.countDocuments({ customerId }),
        Package.countDocuments({
          customerId,
          status: { $in: ['Pending', 'Confirmed', 'Processing', 'In Transit', 'Arrived'] },
        }),
        Package.countDocuments({ customerId, status: 'Delivered' }),
        Package.countDocuments({ customerId, status: 'Pending' }),
      ]);

      const payments = await Payment.aggregate([
        { $match: { customerId: ctx.user!.sub as any } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const totalPayments = payments[0]?.total || 0;

      return {
        totalPackages,
        activePackages: active,
        deliveredPackages: delivered,
        pendingPackages: pending,
        totalPayments,
      };
    },
  },
};
