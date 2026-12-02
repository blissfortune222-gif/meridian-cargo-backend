import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ISetting {
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;
  supportEmail: string;
  currency: string;
  updatedAt: Date;
}

export interface SettingDocument extends ISetting, Document {}

const settingSchema = new Schema<SettingDocument>(
  {
    companyName: { type: String, required: true, trim: true },
    companyEmail: { type: String, required: true, trim: true },
    companyPhone: { type: String, required: true, trim: true },
    companyAddress: { type: String, required: true, trim: true },
    supportEmail: { type: String, required: true, trim: true },
    currency: { type: String, required: true, default: 'USD' },
  },
  { timestamps: true }
);

settingSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const r = ret as unknown as Record<string, unknown>;
    delete r.__v;
    return r;
  },
});

export const Setting: Model<SettingDocument> = mongoose.model<SettingDocument>('Setting', settingSchema);
