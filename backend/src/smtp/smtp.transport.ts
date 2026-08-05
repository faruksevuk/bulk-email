import nodemailer, { type Transporter } from "nodemailer";

export type SmtpConnectionSettings = {
  host: string;
  port: number;
  email: string;
  password: string;
};

export function createSmtpTransport(
  settings: SmtpConnectionSettings
): Transporter {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 465,
    auth: {
      user: settings.email,
      pass: settings.password,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}
