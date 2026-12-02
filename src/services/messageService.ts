import { Message, MessageDocument, buildConversationId } from '../models/Message';
import { User } from '../models/User';
import { NotFoundError, ForbiddenError, ValidationError, validateNonEmpty } from '../utils/validators';

export interface SendMessageInput {
  recipientId?: string;
  content: string;
  conversationId?: string;
}

export async function sendMessage(
  senderId: string,
  senderRole: string,
  input: SendMessageInput
): Promise<MessageDocument> {
  validateNonEmpty(input.content, 'Content');

  let recipientId = input.recipientId;
  let conversationId = input.conversationId;

  if (conversationId && !recipientId) {
    const existing = await Message.findOne({ conversationId }).sort({ createdAt: 1 });
    if (existing) {
      recipientId =
        existing.senderId.toString() === senderId
          ? existing.recipientId.toString()
          : existing.senderId.toString();
    }
  }

  if (!recipientId) throw new ValidationError('Recipient is required');

  const recipient = await User.findById(recipientId);
  if (!recipient) throw new NotFoundError('Recipient not found');

  if (senderRole === 'CUSTOMER' && recipient.role !== 'ADMIN') {
    throw new ForbiddenError('Customers may only message administrators');
  }

  if (!conversationId) {
    conversationId = buildConversationId(senderId, recipientId);
  }

  // Ownership: if customer supplies conversationId, ensure they are a participant.
  if (senderRole === 'CUSTOMER' && input.conversationId) {
    const isParticipant = await Message.exists({
      conversationId: input.conversationId,
      $or: [{ senderId }, { recipientId: senderId }],
    });
    if (!isParticipant) throw new ForbiddenError('Not a participant in this conversation');
  }

  return Message.create({
    conversationId,
    senderId,
    recipientId,
    content: input.content.trim(),
    isRead: false,
  });
}

export async function listConversations(userId: string, role: string) {
  const filter = role === 'ADMIN' ? {} : { $or: [{ senderId: userId }, { recipientId: userId }] };
  const messages = await Message.find(filter).sort({ createdAt: -1 });

  const map = new Map<string, { conversationId: string; lastMessage: MessageDocument; unread: number }>();
  for (const m of messages) {
    const existing = map.get(m.conversationId);
    if (!existing) {
      map.set(m.conversationId, { conversationId: m.conversationId, lastMessage: m, unread: 0 });
    }
    if (m.recipientId.toString() === userId && !m.isRead) {
      map.get(m.conversationId)!.unread += 1;
    }
  }

  return Array.from(map.values()).sort((a, b) => b.lastMessage.createdAt.getTime() - a.lastMessage.createdAt.getTime());
}

export async function getConversationMessages(
  conversationId: string,
  requesterId: string,
  role: string
): Promise<MessageDocument[]> {
  if (role === 'CUSTOMER') {
    const isParticipant = await Message.exists({
      conversationId,
      $or: [{ senderId: requesterId }, { recipientId: requesterId }],
    });
    if (!isParticipant) throw new ForbiddenError('Not a participant in this conversation');
  }
  return Message.find({ conversationId }).sort({ createdAt: 1 });
}

export async function markConversationRead(conversationId: string, recipientId: string): Promise<boolean> {
  const result = await Message.updateMany(
    { conversationId, recipientId, isRead: false },
    { $set: { isRead: true } }
  );
  return result.modifiedCount > 0;
}

export async function adminInbox(adminId: string) {
  // All conversations that include at least one message sent to admin.
  const messages = await Message.find({ recipientId: adminId }).sort({ createdAt: -1 });
  const map = new Map<string, { conversationId: string; lastMessage: MessageDocument; unread: number }>();
  for (const m of messages) {
    const existing = map.get(m.conversationId);
    if (!existing) {
      map.set(m.conversationId, { conversationId: m.conversationId, lastMessage: m, unread: 0 });
    }
    if (!m.isRead) map.get(m.conversationId)!.unread += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.lastMessage.createdAt.getTime() - a.lastMessage.createdAt.getTime());
}
