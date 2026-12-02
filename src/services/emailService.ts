import { Resend } from "resend";
import { env } from "../config/env";

const resend = new Resend(env.resendApiKey);

export async function sendPasswordResetOtp(
  email: string,
  otp: string,
): Promise<void> {
  if (!env.resendApiKey) {
    throw new Error("RESEND_API_KEY is missing.");
  }

  if (!env.resendFromEmail) {
    throw new Error("RESEND_FROM_EMAIL is missing.");
  }

  try {
    const { data, error } = await resend.emails.send({
      from: env.resendFromEmail,
      to: [email],
      subject: "Your Meridian Cargo password reset code",
      html: `
        <div style="font-family:Arial,sans-serif;padding:30px;background:#f4f5f7;">
          <div style="max-width:520px;margin:auto;background:white;padding:35px;border-radius:12px;">
            <h2 style="color:#101c32;">Meridian Cargo</h2>
            <h3>Password reset verification</h3>
            <p>Use this verification code to reset your password:</p>
            <div style="background:#101c32;color:#e7c77a;padding:22px;text-align:center;border-radius:8px;font-size:32px;font-weight:bold;letter-spacing:9px;">
              ${otp}
            </div>
            <p>This code expires in 10 minutes.</p>
            <p>If you did not request this, ignore this email.</p>
          </div>
        </div>
      `,
      text: `Your Meridian Cargo password reset code is ${otp}. It expires in 10 minutes.`,
    });

    if (error) {
      console.error("[PASSWORD RESET] Resend rejected email:", error);
      throw new Error(error.message || "Resend rejected the email.");
    }

    console.log("[PASSWORD RESET] Email accepted by Resend:", {
      email,
      messageId: data?.id,
    });
  } catch (error) {
    console.error("[PASSWORD RESET] Email delivery error:", error);
    throw error;
  }
}
