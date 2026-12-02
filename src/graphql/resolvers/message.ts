import type { MessageDocument } from "../../models/Message";
import { GraphQLContext } from "../context";
import { requireAuth, requireAdmin } from "../guards";
import {
  sendMessage,
  listConversations,
  getConversationMessages,
  markConversationRead,
  adminInbox,
} from "../../services/messageService";

function formatMessage(m: MessageDocument) {
  const obj = m.toObject();
  return {
    id: obj._id.toString(),
    conversationId: obj.conversationId,
    senderId: obj.senderId.toString(),
    recipientId: obj.recipientId.toString(),
    content: obj.content,
    isRead: obj.isRead,
    createdAt: obj.createdAt.toISOString(),
    updatedAt: obj.updatedAt.toISOString(),
  };
}

export const messageResolvers = {
  Query: {
    conversations: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const { id, role } = requireAuth(ctx);
      const items = await listConversations(id, role);
      return items.map((c) => ({
        conversationId: c.conversationId,
        lastMessage: formatMessage(c.lastMessage),
        unread: c.unread,
      }));
    },
    conversationMessages: async (
      _p: unknown,
      { conversationId }: { conversationId: string },
      ctx: GraphQLContext,
    ) => {
      const { id, role } = requireAuth(ctx);
      const items = await getConversationMessages(conversationId, id, role);
      return items.map(formatMessage);
    },
    adminInbox: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const { id } = requireAdmin(ctx);
      const items = await adminInbox(id);
      return items.map((c) => ({
        conversationId: c.conversationId,
        lastMessage: formatMessage(c.lastMessage),
        unread: c.unread,
      }));
    },
  },
  Mutation: {
    sendMessage: async (
      _p: unknown,
      { input }: { input: any },
      ctx: GraphQLContext,
    ) => {
      const { id, role } = requireAuth(ctx);
      const m = await sendMessage(id, role, input);
      return formatMessage(m);
    },
    markConversationRead: async (
      _p: unknown,
      { conversationId }: { conversationId: string },
      ctx: GraphQLContext,
    ) => {
      const { id } = requireAuth(ctx);
      return markConversationRead(conversationId, id);
    },
  },
};
