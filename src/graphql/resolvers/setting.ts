import { GraphQLContext } from '../context';
import { requireAdmin, requireAuth } from '../guards';
import { getSettings, updateSettings } from '../../services/settingService';

export const settingResolvers = {
  Query: {
    settings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireAuth(ctx);
      const settings = await getSettings();
      const obj = settings.toObject();
      return {
        id: obj._id.toString(),
        companyName: obj.companyName,
        companyEmail: obj.companyEmail,
        companyPhone: obj.companyPhone,
        companyAddress: obj.companyAddress,
        supportEmail: obj.supportEmail,
        currency: obj.currency,
        updatedAt: obj.updatedAt.toISOString(),
      };
    },
  },
  Mutation: {
    updateSettings: async (_p: unknown, { input }: { input: any }, ctx: GraphQLContext) => {
      requireAdmin(ctx);
      const settings = await updateSettings(input);
      const obj = settings.toObject();
      return {
        id: obj._id.toString(),
        companyName: obj.companyName,
        companyEmail: obj.companyEmail,
        companyPhone: obj.companyPhone,
        companyAddress: obj.companyAddress,
        supportEmail: obj.supportEmail,
        currency: obj.currency,
        updatedAt: obj.updatedAt.toISOString(),
      };
    },
  },
};
