const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_phase3';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_phase3';
process.env.CLIENT_URL = 'http://localhost:5173';

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/sprint-hive-phase3-test';

const { server } = require('../server');
const User = require('../models/User.model');
const { Organization } = require('../models/Organization.model');
const { OrganizationMember } = require('../models/OrganizationMember.model');
const { Task } = require('../models/Task.model');
const { io: ioClient } = require('../../client/node_modules/socket.io-client');

let baseUrl = '';

const reqJson = async (urlPath, { method = 'GET', token, body } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {}
  return { status: res.status, json };
};

describe('Phase 3 Core Features Regression Suite', () => {
  const users = {};
  const tokens = {};
  let orgA, orgB;
  let projectA, projectB;

  before(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.db.dropDatabase();

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    for (const r of ['owner', 'dev', 'tester', 'outsider']) {
      users[r] = await User.create({
        name: `P3 ${r}`,
        email: `${r}@phase3.test`,
        password: 'Password123',
        isVerified: true,
      });
      const login = await reqJson('/api/auth/login', {
        method: 'POST',
        body: { email: `${r}@phase3.test`, password: 'Password123' },
      });
      assert.equal(login.status, 200);
      tokens[r] = login.json.accessToken;
    }

    const orgARes = await reqJson('/api/organizations', {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'Phase3 Org A' },
    });
    orgA = orgARes.json.organization;

    const orgDoc = await Organization.findById(orgA._id);
    for (const [k, role] of [['dev', 'developer'], ['tester', 'tester']]) {
      orgDoc.members.push({ user: users[k]._id, role });
      await OrganizationMember.create({
        organization: orgA._id,
        user: users[k]._id,
        role,
        status: 'active',
      });
    }
    await orgDoc.save();

    const orgBRes = await reqJson('/api/organizations', {
      method: 'POST',
      token: tokens.outsider,
      body: { name: 'Phase3 Org B' },
    });
    orgB = orgBRes.json.organization;

    const pARes = await reqJson('/api/projects', {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'Alpha Lifecycle Project', organizationId: orgA._id },
    });
    projectA = pARes.json.data;

    const pBRes = await reqJson('/api/projects', {
      method: 'POST',
      token: tokens.outsider,
      body: { name: 'Beta Secret Project', organizationId: orgB._id },
    });
    projectB = pBRes.json.data;
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('supports project details update, date validation, archive, filter, and restore', async () => {
    const badDates = await reqJson(`/api/projects/${projectA._id}`, {
      method: 'PATCH',
      token: tokens.owner,
      body: { startDate: '2026-12-20', deadline: '2026-12-10' },
    });
    assert.equal(badDates.status, 400);

    const upd = await reqJson(`/api/projects/${projectA._id}`, {
      method: 'PATCH',
      token: tokens.owner,
      body: { name: 'Alpha Updated', description: 'Updated desc', status: 'active' },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.data.name, 'Alpha Updated');

    // Archive project
    const arch = await reqJson(`/api/projects/${projectA._id}/archive`, {
      method: 'PATCH',
      token: tokens.owner,
    });
    assert.equal(arch.status, 200);
    assert.equal(arch.json.data.isArchived, true);

    // Archived project blocks new tasks (403)
    const blockedTask = await reqJson(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { title: 'Should fail on archived' },
    });
    assert.equal(blockedTask.status, 403);

    // Filter archived vs active
    const archList = await reqJson(`/api/projects?orgId=${orgA._id}&archived=true`, { token: tokens.owner });
    assert.equal(archList.json.data.length, 1);

    // Restore project
    const rest = await reqJson(`/api/projects/${projectA._id}/restore`, {
      method: 'PATCH',
      token: tokens.owner,
    });
    assert.equal(rest.status, 200);
    assert.equal(rest.json.data.isArchived, false);
  });

  it('manages project members, handles active assignments on removal, and revokes access', async () => {
    // Cross-org add blocked
    const crossAdd = await reqJson(`/api/projects/${projectA._id}/members`, {
      method: 'POST',
      token: tokens.owner,
      body: { userId: users.outsider._id },
    });
    assert.equal(crossAdd.status, 400);

    // Add dev & tester
    const addDev = await reqJson(`/api/projects/${projectA._id}/members`, {
      method: 'POST',
      token: tokens.owner,
      body: { userId: users.dev._id },
    });
    assert.equal(addDev.status, 200);

    // Duplicate add -> 409
    const dupAdd = await reqJson(`/api/projects/${projectA._id}/members`, {
      method: 'POST',
      token: tokens.owner,
      body: { userId: users.dev._id },
    });
    assert.equal(dupAdd.status, 409);

    // Assign a task to dev
    const tRes = await reqJson(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { title: 'Assigned Dev Task', assignedTo: users.dev._id },
    });
    assert.equal(tRes.status, 201);

    // Removing dev without reassign/unassign returns 409 ACTIVE_ASSIGNMENTS
    const rmConflict = await reqJson(`/api/projects/${projectA._id}/members/${users.dev._id}`, {
      method: 'DELETE',
      token: tokens.owner,
    });
    assert.equal(rmConflict.status, 409);
    assert.equal(rmConflict.json.errorCode, 'ACTIVE_ASSIGNMENTS');

    // Reassign to owner and remove dev
    const rmReassign = await reqJson(`/api/projects/${projectA._id}/members/${users.dev._id}`, {
      method: 'DELETE',
      token: tokens.owner,
      body: { reassignTo: users.owner._id },
    });
    assert.equal(rmReassign.status, 200);

    // Verify task was reassigned to owner
    const updatedTask = await Task.findById(tRes.json.data._id);
    assert.equal(String(updatedTask.assignedTo), String(users.owner._id));

    // Removed dev immediately gets 403 on project detail
    const revokedDetail = await reqJson(`/api/projects/${projectA._id}`, { token: tokens.dev });
    assert.equal(revokedDetail.status, 403);
  });

  it('implements organization labels CRUD, task-label assignment, filtering, and safe deletion', async () => {
    const cLabel = await reqJson(`/api/organizations/${orgA._id}/labels`, {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'Urgent', color: '#ef4444', description: 'Needs immediate attention' },
    });
    assert.equal(cLabel.status, 201);
    const labelId = cLabel.json.data._id;

    // Duplicate name blocked
    const dupLabel = await reqJson(`/api/organizations/${orgA._id}/labels`, {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'urgent', color: '#3b82f6' },
    });
    assert.equal(dupLabel.status, 409);

    // Cross-org label on task blocked
    const otherLabel = await reqJson(`/api/organizations/${orgB._id}/labels`, {
      method: 'POST',
      token: tokens.outsider,
      body: { name: 'SecretLabel', color: '#22c55e' },
    });
    const crossTaskLabel = await reqJson(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { title: 'Bad Label Task', labels: [otherLabel.json.data._id] },
    });
    assert.equal(crossTaskLabel.status, 400);

    // Assign valid label to task
    const labeledTask = await reqJson(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { title: 'Labeled Task', labels: [labelId] },
    });
    assert.equal(labeledTask.status, 201);
    assert.equal(labeledTask.json.data.labels[0]._id, labelId);

    // Filter tasks by label
    const filteredTasks = await reqJson(`/api/projects/${projectA._id}/tasks?label=${labelId}`, {
      token: tokens.owner,
    });
    assert.equal(filteredTasks.status, 200);
    assert.equal(filteredTasks.json.data.length, 1);

    // Delete label — task remains, label ref is removed
    const delLabel = await reqJson(`/api/organizations/${orgA._id}/labels/${labelId}`, {
      method: 'DELETE',
      token: tokens.owner,
    });
    assert.equal(delLabel.status, 200);

    const taskAfter = await Task.findById(labeledTask.json.data._id);
    assert.ok(taskAfter);
    assert.equal(taskAfter.labels.length, 0);
  });

  it('handles sprint lifecycle, blocks deleting active sprints, and moves unfinished tasks on completion', async () => {
    const s1 = await reqJson(`/api/projects/${projectA._id}/sprints`, {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'Sprint 1', startDate: '2026-12-01', endDate: '2026-12-14' },
    });
    assert.equal(s1.status, 201);

    const s2 = await reqJson(`/api/projects/${projectA._id}/sprints`, {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'Sprint 2', startDate: '2026-12-15', endDate: '2026-12-28' },
    });
    assert.equal(s2.status, 201);

    const t1 = await reqJson(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { title: 'Sprint Unfinished Task' },
    });
    await reqJson(`/api/projects/${projectA._id}/sprints/${s1.json.data._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { taskId: t1.json.data._id },
    });

    // Start Sprint 1
    const start1 = await reqJson(`/api/projects/${projectA._id}/sprints/${s1.json.data._id}`, {
      method: 'PATCH',
      token: tokens.owner,
      body: { status: 'active' },
    });
    assert.equal(start1.status, 200);

    // Cannot delete active sprint
    const delActive = await reqJson(`/api/projects/${projectA._id}/sprints/${s1.json.data._id}`, {
      method: 'DELETE',
      token: tokens.owner,
    });
    assert.equal(delActive.status, 400);

    // Complete Sprint 1 and move unfinished tasks to Sprint 2
    const comp1 = await reqJson(`/api/projects/${projectA._id}/sprints/${s1.json.data._id}`, {
      method: 'PATCH',
      token: tokens.owner,
      body: { status: 'completed', unfinishedAction: 'move', targetSprintId: s2.json.data._id },
    });
    assert.equal(comp1.status, 200);

    const movedTask = await Task.findById(t1.json.data._id);
    assert.equal(String(movedTask.sprint), String(s2.json.data._id));
  });

  it('delivers real-time Socket.io notifications and enforces search/analytics/activity scoping', async () => {
    // Re-add dev to projectA so we can assign a task and verify real-time notification
    await reqJson(`/api/projects/${projectA._id}/members`, {
      method: 'POST',
      token: tokens.owner,
      body: { userId: users.dev._id },
    });

    const sockDev = await new Promise((resolve, reject) => {
      const s = ioClient(baseUrl, { auth: { token: tokens.dev }, transports: ['websocket'], reconnection: false });
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });

    const notifPromise = new Promise((resolve) => {
      sockDev.once('notification', resolve);
    });

    await reqJson(`/api/projects/${projectA._id}/tasks`, {
      method: 'POST',
      token: tokens.owner,
      body: { title: 'Realtime Notify Task', assignedTo: users.dev._id },
    });

    const receivedNotif = await notifPromise;
    assert.equal(receivedNotif.type, 'task_assigned');
    sockDev.close();

    // Global search returns Org A project for owner, excludes Org B
    const searchRes = await reqJson(`/api/search?orgId=${orgA._id}&q=Alpha`, { token: tokens.owner });
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.json.data.projects.length, 1);

    // Analytics & Activity return valid scoped data
    const analyticsRes = await reqJson(`/api/analytics?orgId=${orgA._id}`, { token: tokens.owner });
    assert.equal(analyticsRes.status, 200);
    assert.ok(analyticsRes.json.data.totalTasks >= 3);

    const actRes = await reqJson(`/api/activities?orgId=${orgA._id}`, { token: tokens.owner });
    assert.equal(actRes.status, 200);
    assert.ok(actRes.json.data.length >= 1);
  });
});
