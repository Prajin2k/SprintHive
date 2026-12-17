const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_key_for_phase1';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_key_for_phase1';
process.env.CLIENT_URL = 'http://localhost:5173';

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/sprint-hive-phase1-test';

const { app, server } = require('../server');
const User = require('../models/User.model');
const { Organization } = require('../models/Organization.model');
const { Project } = require('../models/Project.model');
const { Task } = require('../models/Task.model');
const Comment = require('../models/Comment.model');
const { File: FileModel } = require('../models/File.model');
const { io: ioClient } = require('../../client/node_modules/socket.io-client');

let baseUrl = '';

const request = async (urlPath, { method = 'GET', headers = {}, body } = {}) => {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {}
  return { status: res.status, headers: res.headers, text, json };
};

const extractCookie = (resHeaders, name) => {
  const setCookies = resHeaders.getSetCookie ? resHeaders.getSetCookie() : [];
  for (const c of setCookies) {
    if (c.startsWith(`${name}=`)) {
      return c.split(';')[0];
    }
  }
  return null;
};

describe('Phase 1 Security & Functionality Regression Suite', () => {
  let userA, userB;
  let tokenA, tokenB;
  let refreshCookieA;
  let orgA, orgB;
  let projectA, projectB;
  let taskA, taskB;
  let commentA, fileA;

  before(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.db.dropDatabase();

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    // Create two verified users
    userA = await User.create({
      name: 'Alice Owner',
      email: 'alice@example.com',
      password: 'Password123',
      isVerified: true,
    });
    userB = await User.create({
      name: 'Bob Outsider',
      email: 'bob@example.com',
      password: 'Password123',
      isVerified: true,
    });

    // Login both
    const loginA = await request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'Password123' }),
    });
    assert.equal(loginA.status, 200);
    tokenA = loginA.json.accessToken;
    refreshCookieA = extractCookie(loginA.headers, 'refreshToken');
    assert.ok(refreshCookieA, 'Expected httpOnly refreshToken cookie on login');

    const loginB = await request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bob@example.com', password: 'Password123' }),
    });
    assert.equal(loginB.status, 200);
    tokenB = loginB.json.accessToken;

    // Create Org A & Project A & Task A for Alice
    const orgARes = await request('/api/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: 'Org Alpha' }),
    });
    assert.equal(orgARes.status, 201);
    orgA = orgARes.json.organization;

    const projARes = await request('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: 'Project "Alpha"\r\nTest', organizationId: orgA._id }),
    });
    assert.equal(projARes.status, 201);
    projectA = projARes.json.data;

    const taskARes = await request(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Task Alpha' }),
    });
    assert.equal(taskARes.status, 201);
    taskA = taskARes.json.data;

    // Create Org B & Project B & Task B for Bob
    const orgBRes = await request('/api/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ name: 'Org Beta' }),
    });
    orgB = orgBRes.json.organization;

    const projBRes = await request('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ name: 'Project Beta', organizationId: orgB._id }),
    });
    projectB = projBRes.json.data;

    const taskBRes = await request(`/api/projects/${projectB._id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ title: 'Task Beta' }),
    });
    taskB = taskBRes.json.data;
  });

  after(async () => {
    if (fileA?.filename) {
      const p = path.resolve(__dirname, '..', 'uploads', path.basename(fileA.filename));
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('allows valid CORS origin and blocks unauthorized CORS origin', async () => {
    const okRes = await request('/api/health', {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const badRes = await request('/api/health', {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(badRes.status, 403);
  });

  it('prevents cross-task and cross-tenant comment IDOR', async () => {
    const cRes = await request(`/api/tasks/${taskA._id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ content: 'Secret comment in Org A' }),
    });
    assert.equal(cRes.status, 201);
    commentA = cRes.json.data;

    // Bob tries to read Alice's task comments
    const readCross = await request(`/api/tasks/${taskA._id}/comments`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(readCross.status, 403);

    // Bob tries to delete Alice's comment via Bob's own taskId (IDOR)
    const idorDelete = await request(`/api/tasks/${taskB._id}/comments/${commentA._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorDelete.status, 404);

    // Verify comment still exists
    const stillExists = await Comment.findById(commentA._id);
    assert.equal(stillExists.isDeleted, false);

    // Alice can delete her own comment
    const okDelete = await request(`/api/tasks/${taskA._id}/comments/${commentA._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(okDelete.status, 200);
  });

  it('secures file uploads, blocks unauthenticated /uploads access, prevents file IDOR, and allows authorized download', async () => {
    const form = new FormData();
    form.append('file', new Blob(['hello sprint hive'], { type: 'text/plain' }), 'secret-spec.txt');

    const upRes = await fetch(`${baseUrl}/api/tasks/${taskA._id}/files`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    fileA = upJson.data;
    assert.ok(fileA.url.includes(`/api/tasks/${taskA._id}/files/${fileA._id}/download`));

    // Direct unauthenticated access to /uploads/<filename> must be blocked
    const staticRes = await request(`/uploads/${path.basename(fileA.filename)}`);
    assert.equal(staticRes.status, 403);

    // Bob cannot download Alice's file
    const crossDl = await request(`/api/tasks/${taskA._id}/files/${fileA._id}/download`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(crossDl.status, 403);

    // Bob cannot delete Alice's file via Bob's taskId (IDOR)
    const idorDel = await request(`/api/tasks/${taskB._id}/files/${fileA._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorDel.status, 404);

    // Alice can download her file with safe headers
    const okDl = await request(`/api/tasks/${taskA._id}/files/${fileA._id}/download`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(okDl.status, 200);
    assert.equal(okDl.text, 'hello sprint hive');
    assert.equal(okDl.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(okDl.headers.get('content-disposition')?.includes('attachment;'));

    // Invalid MongoID returns 422
    const invalidIdRes = await request(`/api/tasks/${taskA._id}/files/not-an-id/download`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(invalidIdRes.status, 422);

    // Oversized upload (>10 MB) returns 413 Payload Too Large
    const bigForm = new FormData();
    bigForm.append('file', new Blob([Buffer.alloc(10 * 1024 * 1024 + 512, 65)], { type: 'text/plain' }), 'too-big.txt');
    const bigRes = await fetch(`${baseUrl}/api/tasks/${taskA._id}/files`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: bigForm,
    });
    assert.equal(bigRes.status, 413);
  });

  it('exports valid PDF binary with sanitized Content-Disposition and blocks unauthorized users', async () => {
    const crossPdf = await request(`/api/projects/${projectA._id}/report?format=pdf`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(crossPdf.status, 403);

    const pdfRes = await fetch(`${baseUrl}/api/projects/${projectA._id}/report?format=pdf`, {
      headers: { Authorization: `Bearer ${tokenA}`, Accept: 'application/pdf' },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const disp = pdfRes.headers.get('content-disposition');
    assert.ok(disp && !disp.includes('\r') && !disp.includes('\n'));
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
  });

  it('enforces Socket.io JWT issuer validation and room authorization', async () => {
    const connectSocket = (auth) =>
      new Promise((resolve, reject) => {
        const s = ioClient(baseUrl, { auth, transports: ['websocket'], reconnection: false });
        s.on('connect', () => resolve(s));
        s.on('connect_error', (err) => {
          s.close();
          reject(err);
        });
      });

    // Missing token
    await assert.rejects(() => connectSocket({}), /Authentication error/);

    // Wrong issuer token
    const badIssuerToken = jwt.sign(
      { id: userA._id, email: userA.email },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '5m', issuer: 'wrong-issuer' }
    );
    await assert.rejects(() => connectSocket({ token: badIssuerToken }), /Authentication error/);

    // Expired token
    const expiredToken = jwt.sign(
      { id: userA._id, email: userA.email },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '-10s', issuer: 'sprint-hive' }
    );
    await assert.rejects(() => connectSocket({ token: expiredToken }), /Authentication error/);

    // Valid token for Bob — cannot join Alice's org/project/task rooms
    const sockB = await connectSocket({ token: tokenB, orgId: orgA._id });
    sockB.emit('join_workspace', orgA._id);
    sockB.emit('join_project', projectA._id);
    sockB.emit('join:task', taskA._id);
    await new Promise((r) => setTimeout(r, 100));

    const io = app.get('io');
    const serverSocketB = io.sockets.sockets.get(sockB.id);
    assert.ok(!serverSocketB.rooms.has(`org:${orgA._id}`));
    assert.ok(!serverSocketB.rooms.has(`workspace:${orgA._id}`));
    assert.ok(!serverSocketB.rooms.has(`project:${projectA._id}`));
    assert.ok(!serverSocketB.rooms.has(`task:${taskA._id}`));
    sockB.close();
  });

  it('rotates refresh tokens and detects token reuse', async () => {
    const firstRefresh = await request('/api/auth/refresh', {
      method: 'POST',
      headers: { Cookie: refreshCookieA },
    });
    assert.equal(firstRefresh.status, 200);
    const rotatedCookie = extractCookie(firstRefresh.headers, 'refreshToken');
    assert.ok(rotatedCookie && rotatedCookie !== refreshCookieA);

    // Reusing the old cookie must trigger reuse detection (401)
    const reuseRes = await request('/api/auth/refresh', {
      method: 'POST',
      headers: { Cookie: refreshCookieA },
    });
    assert.equal(reuseRes.status, 401);

    // After reuse detection, even the rotated cookie is invalidated
    const afterReuse = await request('/api/auth/refresh', {
      method: 'POST',
      headers: { Cookie: rotatedCookie },
    });
    assert.equal(afterReuse.status, 401);
  });
});
