import { connectDatabase, disconnectDatabase } from '../config/database';
import { User } from '../models/User';
import { hashPassword } from '../utils/password';
import { env } from '../config/env';

async function seedAdmin(): Promise<void> {
  await connectDatabase();

  const email = env.adminEmail.toLowerCase();
  const password = env.adminPassword;

  if (!password) {
    console.error('[seed] ADMIN_PASSWORD is not set in the environment. Aborting.');
    process.exitCode = 1;
    await disconnectDatabase();
    return;
  }

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'ADMIN') {
      existing.role = 'ADMIN';
      existing.passwordHash = await hashPassword(password);
      existing.isActive = true;
      await existing.save();
      console.log(`[seed] Existing user ${email} upgraded to ADMIN and password updated.`);
    } else {
      existing.passwordHash = await hashPassword(password);
      existing.isActive = true;
      await existing.save();
      console.log(`[seed] Admin ${email} password updated.`);
    }
  } else {
    await User.create({
      name: 'Administrator',
      email,
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
      isActive: true,
    });
    console.log(`[seed] Admin ${email} created.`);
  }

  await disconnectDatabase();
}

seedAdmin().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
