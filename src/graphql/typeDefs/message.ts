export const messageTypeDefs = `
  type Message {
    id: ID!
    conversationId: String!
    senderId: ID!
    recipientId: ID!
    content: String!
    isRead: Boolean!
    createdAt: String!
    updatedAt: String!
  }

  type Conversation {
    conversationId: String!
    lastMessage: Message!
    unread: Int!
  }

  input SendMessageInput {
    recipientId: ID
    conversationId: String
    content: String!
  }

  extend type Query {
    conversations: [Conversation!]!
    conversationMessages(conversationId: String!): [Message!]!
    adminInbox: [Conversation!]!
  }

  extend type Mutation {
    sendMessage(input: SendMessageInput!): Message!
    markConversationRead(conversationId: String!): Boolean!
  }
`;
