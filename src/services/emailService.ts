import { Resend } from "resend";
import { env } from "../config/env";

const resend = new Resend(env.resendApiKey);

export async function sendPasswordResetOtp(
  email: string,
  otp: string,
): Promise<void> {
  const { error } = await resend.emails.send({
    from: env.resendFromEmail,
    to: email,
    subject: "Your Meridian Cargo password reset code",
    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:30px;background:#f4f5f7;font-family:Arial,sans-serif;">
          <div style="max-width:520px;margin:auto;background:#ffffff;padding:35px;border-radius:12px;">
            <h2 style="color:#101c32;margin-top:0;">Meridian Cargo</h2>
            <h3 style="color:#17243b;">Password reset verification</h3>
            <p style="color:#555;line-height:1.6;">
              We received a request to reset your Meridian Cargo password.
              Enter the verification code below to continue.
            </p>
            <div style="background:#101c32;color:#e7c77a;padding:22px;text-align:center;border-radius:8px;font-size:32px;font-weight:bold;letter-spacing:9px;">
              ${otp}
            </div>
            <p style="color:#555;line-height:1.6;">
              This code expires in <strong>10 minutes</strong>.
            </p>
            <p style="color:#777;font-size:13px;">
              If you did not request a password reset, you can safely ignore this email.
            </p>
            <hr style="border:0;border-top:1px solid #eee;margin:25px 0;" />
            <p style="color:#999;font-size:12px;">Meridian Cargo · Moving Your World, One Shipment at a Time.</p>
          </div>
        </body>
      </html>
    `,
    text: `Your Meridian Cargo password reset code is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
  });

  if (error) {
    console.error("Resend email error:", error);
    throw new Error("Unable to send the verification email.");
  }
}
