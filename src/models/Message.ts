import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IMessage {
  conversationId: string;
  senderId: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  content: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDocument extends IMessage, Document {}

const messageSchema = new Schema<MessageDocument>(
  {
    conversationId: { type: String, required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    content: { type: String, required: true, trim: true },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const r = ret as unknown as Record<string, unknown>;
    delete r.__v;
    return r;
  },
});

export const Message: Model<MessageDocument> = mongoose.model<MessageDocument>('Message', messageSchema);

// Deterministic conversation id between two parties (sorted).
export function buildConversationId(a: string, b: string): string {
  return [a, b].sort().join('::');
}
