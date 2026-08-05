import {
  createSmtpTransport,
  type SmtpConnectionSettings,
} from "./smtp.transport";

export async function verifySmtpConnection(
  settings: SmtpConnectionSettings
): Promise<void> {
  const transporter = createSmtpTransport(settings);

  try {
    await transporter.verify();
  } finally {
    transporter.close();
  }
}
