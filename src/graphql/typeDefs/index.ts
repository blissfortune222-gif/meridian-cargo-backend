import { authTypeDefs } from './auth';
import { userTypeDefs } from './user';
import { packageTypeDefs } from './package';
import { messageTypeDefs } from './message';
import { paymentTypeDefs } from './payment';
import { settingTypeDefs } from './setting';
import { dashboardTypeDefs } from './dashboard';

export const typeDefs = [
  authTypeDefs,
  userTypeDefs,
  packageTypeDefs,
  messageTypeDefs,
  paymentTypeDefs,
  settingTypeDefs,
  dashboardTypeDefs,
];
