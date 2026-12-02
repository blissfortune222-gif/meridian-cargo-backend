import { Setting, SettingDocument } from '../models/Setting';
import { NotFoundError, validateNonEmpty } from '../utils/validators';

const DEFAULTS = {
  companyName: 'Meridian Cargo',
  companyEmail: 'info@meridiancargo.com',
  companyPhone: '+1 000 000 0000',
  companyAddress: '1 Harbor Way, Port City',
  supportEmail: 'support@meridiancargo.com',
  currency: 'USD',
};

export async function getSettings(): Promise<SettingDocument> {
  let settings = await Setting.findOne();
  if (!settings) {
    settings = await Setting.create(DEFAULTS);
  }
  return settings;
}

export interface UpdateSettingsInput {
  companyName?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyAddress?: string;
  supportEmail?: string;
  currency?: string;
}

export async function updateSettings(input: UpdateSettingsInput): Promise<SettingDocument> {
  const settings = await getSettings();

  if (input.companyName !== undefined) {
    validateNonEmpty(input.companyName, 'Company name');
    settings.companyName = input.companyName;
  }
  if (input.companyEmail !== undefined) settings.companyEmail = input.companyEmail;
  if (input.companyPhone !== undefined) settings.companyPhone = input.companyPhone;
  if (input.companyAddress !== undefined) settings.companyAddress = input.companyAddress;
  if (input.supportEmail !== undefined) settings.supportEmail = input.supportEmail;
  if (input.currency !== undefined) settings.currency = input.currency;

  await settings.save();
  return settings;
}
