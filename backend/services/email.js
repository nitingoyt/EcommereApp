import nodemailer from "nodemailer";

export function emailConfigured() {
  return Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);
}

export async function sendEmail(to, subject, text) {
  if (!emailConfigured()) return;
  const transport = nodemailer.createTransport(process.env.SMTP_URL, {
    connectionTimeout: 5000,
    socketTimeout: 10000,
  });
  await transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}
