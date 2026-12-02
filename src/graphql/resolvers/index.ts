import { authResolvers } from './auth';
import { userResolvers } from './user';
import { packageResolvers } from './package';
import { messageResolvers } from './message';
import { paymentResolvers } from './payment';
import { settingResolvers } from './setting';
import { dashboardResolvers } from './dashboard';

export const resolvers = {
  Query: {
    ...authResolvers.Query,
    ...userResolvers.Query,
    ...packageResolvers.Query,
    ...messageResolvers.Query,
    ...paymentResolvers.Query,
    ...settingResolvers.Query,
    ...dashboardResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...userResolvers.Mutation,
    ...packageResolvers.Mutation,
    ...messageResolvers.Mutation,
    ...paymentResolvers.Mutation,
    ...settingResolvers.Mutation,
  },
};
