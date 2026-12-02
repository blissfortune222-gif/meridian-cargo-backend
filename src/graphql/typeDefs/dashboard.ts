export const dashboardTypeDefs = `
  type AdminDashboard {
    totalPackages: Int!
    totalCustomers: Int!
    inTransitPackages: Int!
    deliveredPackages: Int!
    pendingPackages: Int!
    totalPayments: Float!
    paidPayments: Float!
    outstandingPayments: Float!
  }

  type CustomerDashboard {
    totalPackages: Int!
    activePackages: Int!
    deliveredPackages: Int!
    pendingPackages: Int!
    totalPayments: Float!
  }

  extend type Query {
    adminDashboard: AdminDashboard!
    customerDashboard: CustomerDashboard!
  }
`;
