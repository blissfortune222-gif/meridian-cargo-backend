import { Payment, PaymentDocument, PaymentStatus } from '../models/Payment';
import { Package } from '../models/Package';
import { NotFoundError, ForbiddenError, ValidationError, validateNonEmpty } from '../utils/validators';
import crypto from 'crypto';

export interface CreatePaymentInput {
  customerId?: string;
  packageId: string;
  amount: number;
  currency?: string;
  paymentMethod?: string;
}

export interface UpdatePaymentInput {
  status: PaymentStatus;
  paymentMethod?: string;
}

export function generatePaymentReference(): string {
  return `PAY-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

export function isValidReference(ref: string): boolean {
  return /^PAY-[A-F0-9]{16}$/i.test(ref);
}

export async function createPayment(
  input: CreatePaymentInput,
  requesterId: string,
  requesterRole: string
): Promise<PaymentDocument> {
  if (typeof input.amount !== 'number' || input.amount <= 0) {
    throw new ValidationError('Amount must be positive');
  }
  const pkg = await Package.findById(input.packageId);
  if (!pkg) throw new NotFoundError('Package not found');

  const customerId = requesterRole === 'ADMIN' && input.customerId ? input.customerId : pkg.customerId.toString();

  if (requesterRole !== 'ADMIN' && pkg.customerId.toString() !== requesterId) {
    throw new ForbiddenError('Not allowed to create payment for this package');
  }

  return Payment.create({
    customerId,
    packageId: input.packageId,
    amount: input.amount,
    currency: input.currency || 'USD',
    status: 'PENDING',
    paymentReference: generatePaymentReference(),
    paymentMethod: input.paymentMethod,
  });
}

export async function getPaymentById(id: string, requesterId: string, requesterRole: string): Promise<PaymentDocument> {
  const payment = await Payment.findById(id);
  if (!payment) throw new NotFoundError('Payment not found');
  if (requesterRole !== 'ADMIN' && payment.customerId.toString() !== requesterId) {
    throw new ForbiddenError('Not allowed to view this payment');
  }
  return payment;
}

export async function listCustomerPayments(customerId: string, options: { page?: number; limit?: number } = {}) {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(100, Math.max(1, options.limit || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Payment.find({ customerId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payment.countDocuments({ customerId }),
  ]);
  return { items, total, page, limit };
}

export async function listAllPayments(options: { page?: number; limit?: number; status?: PaymentStatus } = {}) {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(100, Math.max(1, options.limit || 20));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (options.status) filter.status = options.status;

  const [items, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function updatePaymentStatus(
  id: string,
  input: UpdatePaymentInput,
  requesterRole: string
): Promise<PaymentDocument> {
  if (requesterRole !== 'ADMIN') throw new ForbiddenError('Only admins can update payment status');
  validateNonEmpty(input.status, 'Status');

  const payment = await Payment.findById(id);
  if (!payment) throw new NotFoundError('Payment not found');

  payment.status = input.status;
  if (input.paymentMethod !== undefined) payment.paymentMethod = input.paymentMethod;
  if (input.status === 'PAID' && !payment.paidAt) payment.paidAt = new Date();
  if (input.status !== 'PAID') payment.paidAt = undefined;

  await payment.save();
  return payment;
}

// Placeholder for future Paystack integration. Do not store card numbers or CVVs.
export interface PaystackInitResult {
  authorizationUrl?: string;
  reference: string;
}

export async function initiatePaystackPayment(_paymentId: string): Promise<PaystackInitResult> {
  throw new ValidationError('Paystack integration is not yet configured. Payment records are managed manually.');
}
