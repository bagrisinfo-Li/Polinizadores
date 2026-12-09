import nodemailer from "nodemailer";
import { SMTP, MAIL_FROM } from "./config.js";

export const bandeja = [];            // sin SMTP configurado (desarrollo/pruebas) los correos quedan aqui
const transporte = SMTP ? nodemailer.createTransport(SMTP) : null;

export async function enviar({ to, subject, text, replyTo }) {
  const msg = { from: MAIL_FROM, to, subject, text, replyTo };
  if (!transporte) { bandeja.push(msg); console.log(`[correo simulado] a ${to}: ${subject}`); return; }
  await transporte.sendMail(msg);
}
