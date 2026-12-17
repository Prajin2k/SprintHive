/**
 * Email Service
 * Supports:
 *  - brevo: Brevo HTTPS Transactional Email API (POST https://api.brevo.com/v3/smtp/email)
 *  - smtp:  Nodemailer SMTP transport
 *  - dev fallback (non-production only when no provider is configured)
 */

const nodemailer = require('nodemailer');
const templates = require('../utils/emailTemplates');
const AppError = require('../utils/AppError');

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const DEFAULT_TIMEOUT_MS = 10000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let _transporter = null;

const isSmtpConfigured = () => !!(process.env.EMAIL_USER && process.env.EMAIL_PASS);
const isBrevoConfigured = () => !!process.env.BREVO_API_KEY?.trim();

const resolveProvider = () => {
  const configured = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (configured) {
    if (configured !== 'brevo' && configured !== 'smtp') {
      throw new AppError('Unsupported EMAIL_PROVIDER configuration.', 500);
    }
    return configured;
  }
  if (isBrevoConfigured()) return 'brevo';
  if (isSmtpConfigured()) return 'smtp';
  return 'none';
};

/**
 * Parse EMAIL_FROM / EMAIL_FROM_NAME into { name, email }.
 * Supports both `SprintHive <noreply@example.com>` and `noreply@example.com`.
 */
const resolveSender = () => {
  const rawFrom = (process.env.EMAIL_FROM || '').trim();
  const explicitName = (process.env.EMAIL_FROM_NAME || '').trim();

  let email = rawFrom;
  let parsedName = '';

  const angleMatch = rawFrom.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (angleMatch) {
    parsedName = (angleMatch[1] || '').trim();
    email = (angleMatch[2] || '').trim();
  }

  const name = explicitName || parsedName || 'SprintHive';
  if (!email || !EMAIL_REGEX.test(email)) {
    throw new AppError('Email sender (EMAIL_FROM) is missing or invalid.', 500);
  }

  return { name, email };
};

const getTransporter = () => {
  if (_transporter) return _transporter;

  _transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT, 10) || 587,
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  return _transporter;
};

const sendViaBrevo = async ({ to, subject, html, text }) => {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  if (!apiKey) {
    throw new AppError('Brevo API key is not configured on this server.', 503);
  }

  if (!to || !EMAIL_REGEX.test(String(to).trim())) {
    throw new AppError('Recipient email address is invalid.', 400);
  }

  const sender = resolveSender();
  const timeoutMs = Math.max(1000, Number(process.env.EMAIL_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);

  const payload = {
    sender: { name: sender.name, email: sender.email },
    to: [{ email: String(to).trim() }],
    subject,
    ...(html ? { htmlContent: html } : {}),
    ...(text ? { textContent: text } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // Do not blind-retry POST /v3/smtp/email on timeouts or 5xx to avoid duplicate emails.
  let response;
  try {
    response = await globalThis.fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      console.error('❌ Brevo email error: request timed out');
      throw new AppError('Email provider request timed out.', 504);
    }
    console.error('❌ Brevo email network error:', err?.code || err?.message || 'unknown');
    throw new AppError('Unable to reach email provider.', 502);
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    const rawText = await response.text();
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const safeCode = data?.code ? ` (${data.code})` : '';
    console.error(`❌ Brevo email error: HTTP ${response.status}${safeCode}`);

    if (response.status === 400) {
      throw new AppError('Email request was rejected due to invalid parameters or sender configuration.', 400);
    }
    if (response.status === 401 || response.status === 403) {
      throw new AppError('Email provider authentication or sender authorization failed.', 502);
    }
    if (response.status === 429) {
      throw new AppError('Email rate limit exceeded. Please try again shortly.', 429);
    }
    throw new AppError('Email provider is temporarily unavailable.', 502);
  }

  console.log(`✅ Email sent via Brevo (messageId: ${data?.messageId || 'accepted'})`);
  return {
    provider: 'brevo',
    status: response.status,
    messageId: data?.messageId || null,
  };
};

const sendViaSmtp = async ({ to, subject, html, text }) => {
  if (!isSmtpConfigured()) {
    throw new AppError('SMTP credentials are not configured on this server.', 503);
  }

  const transporter = getTransporter();
  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      text,
      html,
    });

    console.log(`✅ Email sent via SMTP (messageId: ${info?.messageId || 'accepted'})`);
    return info;
  } catch (err) {
    console.error('❌ SMTP email sending failed:', err.message);
    throw err;
  }
};

/**
 * Core send function
 */
const send = async ({ to, subject, html, text }) => {
  const provider = resolveProvider();

  if (provider === 'none') {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError('Email service is not configured on this server.', 503);
    }
    console.log('\n================ DEV EMAIL ================');
    console.log('To:', to);
    console.log('Subject:', subject);
    console.log('Text:\n', text);
    console.log('===========================================\n');

    return {
      messageId: 'dev-mode',
      devMode: true,
    };
  }

  if (provider === 'brevo') {
    return sendViaBrevo({ to, subject, html, text });
  }

  return sendViaSmtp({ to, subject, html, text });
};

// ── Public helpers ─────────────────────────────────────────────

const sendVerificationEmail = async (user, token) => {
  const url = `${process.env.CLIENT_URL}/verify-email/${token}`;
  const { subject, html, text } = templates.verificationEmail(user.name, url);
  return send({ to: user.email, subject, html, text });
};

const sendPasswordResetEmail = async (user, token) => {
  const url = `${process.env.CLIENT_URL}/reset-password/${token}`;
  const { subject, html, text } = templates.passwordResetEmail(user.name, url);
  return send({ to: user.email, subject, html, text });
};

const sendWelcomeEmail = async (user) => {
  const { subject, html, text } = templates.welcomeEmail(user.name);
  return send({ to: user.email, subject, html, text });
};

const sendPasswordChangedEmail = async (user) => {
  const { subject, html, text } = templates.passwordChangedEmail(user.name);
  return send({ to: user.email, subject, html, text });
};

const sendOrgInviteEmail = async ({ to, orgName, role, inviterName, token }) => {
  const acceptUrl = `${process.env.CLIENT_URL}/accept-invite/${token}`;
  const { subject, html, text } = templates.orgInviteEmail(inviterName, orgName, role, acceptUrl);
  return send({ to, subject, html, text });
};

module.exports = {
  send,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendPasswordChangedEmail,
  sendOrgInviteEmail,
  resolveProvider,
  resolveSender,
};
