export const settingTypeDefs = `
  type Setting {
    id: ID!
    companyName: String!
    companyEmail: String!
    companyPhone: String!
    companyAddress: String!
    supportEmail: String!
    currency: String!
    updatedAt: String!
  }

  input UpdateSettingInput {
    companyName: String
    companyEmail: String
    companyPhone: String
    companyAddress: String
    supportEmail: String
    currency: String
  }

  extend type Query {
    settings: Setting!
  }

  extend type Mutation {
    updateSettings(input: UpdateSettingInput!): Setting!
  }
`;
