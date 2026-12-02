export const paymentTypeDefs = `
  enum PaymentStatus {
    PENDING
    PAID
    FAILED
    REFUNDED
  }

  type Payment {
    id: ID!
    customerId: ID!
    packageId: ID!
    amount: Float!
    currency: String!
    status: PaymentStatus!
    paymentReference: String!
    paymentMethod: String
    paidAt: String
    createdAt: String!
    updatedAt: String!
  }

  type PaymentPage {
    items: [Payment!]!
    total: Int!
    page: Int!
    limit: Int!
  }

  input CreatePaymentInput {
    customerId: ID
    packageId: ID!
    amount: Float!
    currency: String
    paymentMethod: String
  }

  input UpdatePaymentInput {
    status: PaymentStatus!
    paymentMethod: String
  }

  extend type Query {
    payments(page: Int = 1, limit: Int = 20, status: PaymentStatus): PaymentPage!
    customerPayments(customerId: ID!, page: Int = 1, limit: Int = 20): PaymentPage!
    payment(id: ID!): Payment
  }

  extend type Mutation {
    createPayment(input: CreatePaymentInput!): Payment!
    updatePayment(id: ID!, input: UpdatePaymentInput!): Payment!
  }
`;
