const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

const emailService = require('../services/email.service');

const ENV_KEYS = [
  'NODE_ENV',
  'EMAIL_PROVIDER',
  'BREVO_API_KEY',
  'EMAIL_FROM_NAME',
  'EMAIL_FROM',
  'EMAIL_TIMEOUT_MS',
  'EMAIL_HOST',
  'EMAIL_PORT',
  'EMAIL_USER',
  'EMAIL_PASS',
  'EMAIL_SECURE',
  'CLIENT_URL',
];

describe('Email Service (Brevo HTTPS API & SMTP Compatibility)', () => {
  let savedEnv = {};
  let originalFetch;
  let originalCreateTransport;
  let originalLog;
  let originalError;

  beforeEach(() => {
    savedEnv = {};
    for (const k of ENV_KEYS) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    originalFetch = globalThis.fetch;
    originalCreateTransport = nodemailer.createTransport;
    originalLog = console.log;
    originalError = console.error;

    process.env.CLIENT_URL = 'https://app.sprinthive.test';
    process.env.EMAIL_PROVIDER = 'brevo';
    process.env.BREVO_API_KEY = 'xkeysib-test-secret-key-do-not-leak';
    process.env.EMAIL_FROM_NAME = 'SprintHive';
    process.env.EMAIL_FROM = 'noreply@sprinthive.test';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    nodemailer.createTransport = originalCreateTransport;
    console.log = originalLog;
    console.error = originalError;
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it('sends transactional email via Brevo HTTPS API with exact headers and payload', async () => {
    let capturedUrl = null;
    let capturedInit = null;

    globalThis.fetch = async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return new Response(JSON.stringify({ messageId: '<msg-123@brevo.test>' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await emailService.send({
      to: 'user@example.com',
      subject: 'Verify Account',
      html: '<p>Hello</p>',
      text: 'Hello',
    });

    assert.equal(res.provider, 'brevo');
    assert.equal(res.status, 201);
    assert.equal(res.messageId, '<msg-123@brevo.test>');
    assert.equal(capturedUrl, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(capturedInit.method, 'POST');
    assert.equal(capturedInit.headers['api-key'], 'xkeysib-test-secret-key-do-not-leak');
    assert.equal(capturedInit.headers['Content-Type'], 'application/json');
    assert.equal(capturedInit.headers.Accept, 'application/json');

    const body = JSON.parse(capturedInit.body);
    assert.deepEqual(body, {
      sender: { name: 'SprintHive', email: 'noreply@sprinthive.test' },
      to: [{ email: 'user@example.com' }],
      subject: 'Verify Account',
      htmlContent: '<p>Hello</p>',
      textContent: 'Hello',
    });
  });

  it('throws 503 when BREVO_API_KEY is missing without falling back to console or SMTP', async () => {
    delete process.env.BREVO_API_KEY;
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 201 });
    };

    await assert.rejects(
      () => emailService.send({ to: 'user@example.com', subject: 'Test', html: '<p>Hi</p>' }),
      (err) => err.statusCode === 503 && /Brevo API key/i.test(err.message)
    );
    assert.equal(fetchCalled, false);
  });

  it('throws 500 when EMAIL_FROM is missing or invalid', async () => {
    process.env.EMAIL_FROM = 'not-an-email';
    await assert.rejects(
      () => emailService.send({ to: 'user@example.com', subject: 'Test', html: '<p>Hi</p>' }),
      (err) => err.statusCode === 500 && /EMAIL_FROM/i.test(err.message)
    );
  });

  it('handles HTTP 400, 401, 403, 429, and 5xx safely without retrying', async () => {
    for (const [status, expectedStatus] of [
      [400, 400],
      [401, 502],
      [403, 502],
      [429, 429],
      [500, 502],
    ]) {
      let calls = 0;
      globalThis.fetch = async () => {
        calls += 1;
        return new Response(JSON.stringify({ code: 'err_code', message: 'internal detail' }), {
          status,
        });
      };

      await assert.rejects(
        () => emailService.send({ to: 'user@example.com', subject: 'Test', html: '<p>Hi</p>' }),
        (err) => err.statusCode === expectedStatus
      );
      assert.equal(calls, 1, `HTTP ${status} must not be retried to avoid duplicate emails`);
    }
  });

  it('handles network failures and request timeouts without retrying', async () => {
    let networkCalls = 0;
    globalThis.fetch = async () => {
      networkCalls += 1;
      throw new Error('ECONNRESET');
    };
    await assert.rejects(
      () => emailService.send({ to: 'user@example.com', subject: 'Test', html: '<p>Hi</p>' }),
      (err) => err.statusCode === 502
    );
    assert.equal(networkCalls, 1);

    let timeoutCalls = 0;
    globalThis.fetch = async (_url, init) => {
      timeoutCalls += 1;
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          const abortErr = new Error('The operation was aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    };
    process.env.EMAIL_TIMEOUT_MS = '1000';
    // Fast-forward by throwing AbortError directly on next tick via signal check isn't needed if 1s is quick,
    // or verify real 1000ms AbortController timeout cleanly:
    await assert.rejects(
      () => emailService.send({ to: 'user@example.com', subject: 'Test', html: '<p>Hi</p>' }),
      (err) => err.statusCode === 504
    );
    assert.equal(timeoutCalls, 1);
  });

  it('fails in production when no email provider is configured instead of logging to console', async () => {
    delete process.env.EMAIL_PROVIDER;
    delete process.env.BREVO_API_KEY;
    process.env.NODE_ENV = 'production';

    await assert.rejects(
      () => emailService.send({ to: 'user@example.com', subject: 'Test', html: '<p>Hi</p>' }),
      (err) => err.statusCode === 503
    );
  });

  it('preserves SMTP backward compatibility when EMAIL_PROVIDER=smtp', async () => {
    process.env.EMAIL_PROVIDER = 'smtp';
    delete process.env.BREVO_API_KEY;
    process.env.EMAIL_USER = 'smtp-user';
    process.env.EMAIL_PASS = 'smtp-pass';

    let sentMail = null;
    // Reset cached transporter by testing via mocked createTransport on fresh module or verifying provider
    assert.equal(emailService.resolveProvider(), 'smtp');
    nodemailer.createTransport = () => ({
      sendMail: async (mail) => {
        sentMail = mail;
        return { messageId: 'smtp-id-1' };
      },
    });
    const freshEmailService = require('../services/email.service');
    const info = await freshEmailService.send({
      to: 'user@example.com',
      subject: 'SMTP Test',
      text: 'Hello SMTP',
      html: '<p>Hello SMTP</p>',
    });
    assert.equal(info.messageId, 'smtp-id-1');
    assert.equal(sentMail.to, 'user@example.com');
  });

  it('never leaks API keys, verification tokens, reset URLs, or invite tokens in logs and uses CLIENT_URL', async () => {
    const logs = [];
    console.log = (...args) => logs.push(args.map(String).join(' '));
    console.error = (...args) => logs.push(args.map(String).join(' '));

    const capturedBodies = [];
    globalThis.fetch = async (_url, init) => {
      capturedBodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ messageId: '<msg-sec-1>' }), { status: 201 });
    };

    const secretVerifyToken = 'verify-secret-token-xyz';
    const secretResetToken = 'reset-secret-token-xyz';
    const secretInviteToken = 'invite-secret-token-xyz';

    await emailService.sendVerificationEmail({ name: 'Prajin M', email: 'u@example.com' }, secretVerifyToken);
    await emailService.sendPasswordResetEmail({ name: 'Prajin M', email: 'u@example.com' }, secretResetToken);
    await emailService.sendOrgInviteEmail({
      to: 'u@example.com',
      orgName: 'SprintHive',
      role: 'developer',
      inviterName: 'Prajin M',
      token: secretInviteToken,
    });

    assert.ok(capturedBodies[0].htmlContent.includes(`https://app.sprinthive.test/verify-email/${secretVerifyToken}`));
    assert.ok(capturedBodies[1].htmlContent.includes(`https://app.sprinthive.test/reset-password/${secretResetToken}`));
    assert.ok(capturedBodies[2].htmlContent.includes(`https://app.sprinthive.test/accept-invite/${secretInviteToken}`));

    for (const body of capturedBodies) {
      assert.equal(body.htmlContent.includes('localhost'), false);
    }

    const combinedLogs = logs.join('\n');
    assert.equal(combinedLogs.includes('xkeysib-test-secret-key-do-not-leak'), false);
    assert.equal(combinedLogs.includes(secretVerifyToken), false);
    assert.equal(combinedLogs.includes(secretResetToken), false);
    assert.equal(combinedLogs.includes(secretInviteToken), false);
  });
});
