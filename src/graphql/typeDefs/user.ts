export const userTypeDefs = `
  type CustomerStats {
    total: Int!
    active: Int!
    completed: Int!
  }

  type CustomerSummary {
    id: ID!
    name: String!
    email: String!
    company: String
    phone: String
    country: String
    isActive: Boolean!
    createdAt: String!
    updatedAt: String!
    packageCount: Int!
    stats: CustomerStats!
  }

  type CustomerPage {
    items: [User!]!
    total: Int!
    page: Int!
    limit: Int!
  }

  extend type Query {
    customers(page: Int = 1, limit: Int = 20, search: String): CustomerPage!
    customer(id: ID!): User
    searchCustomers(term: String!): [User!]!
    customerShipmentHistory(customerId: ID!): [Package!]!
    customerStats(customerId: ID!): CustomerStats!
  }

  extend type Mutation {
    setCustomerActive(customerId: ID!, isActive: Boolean!): User!
  }
`;
