export const authTypeDefs = `
  enum UserRole {
    ADMIN
    CUSTOMER
  }

  type User {
    id: ID!
    name: String!
    email: String!
    company: String
    phone: String
    country: String
    role: UserRole!
    isActive: Boolean!
    createdAt: String!
    updatedAt: String!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  input RegisterInput {
    name: String!
    email: String!
    password: String!
    company: String
    phone: String
    country: String
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input UpdateProfileInput {
    name: String
    company: String
    phone: String
    country: String
  }

  input ChangePasswordInput {
    currentPassword: String!
    newPassword: String!
  }

  type Query {
    me: User
  }

  type Mutation {
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    logout: Boolean!

    updateProfile(input: UpdateProfileInput!): User!
    changePassword(input: ChangePasswordInput!): Boolean!

    # Request a 6-digit password reset OTP by email
    forgotPassword(email: String!): Boolean!

    # Verify the OTP and set a new password
    resetPasswordWithOtp(
      email: String!
      otp: String!
      newPassword: String!
    ): Boolean!
  }
`;
