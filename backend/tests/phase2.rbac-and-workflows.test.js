const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_phase2';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_phase2';
process.env.CLIENT_URL = 'http://localhost:5173';

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/sprint-hive-phase2-test';

const { app, server } = require('../server');
const User = require('../models/User.model');
const { Organization } = require('../models/Organization.model');
const { OrganizationMember } = require('../models/OrganizationMember.model');
const { Project } = require('../models/Project.model');
const { Task } = require('../models/Task.model');

let baseUrl = '';

const reqJson = async (urlPath, { method = 'GET', token, cookie, body } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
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
  return { status: res.status, headers: res.headers, json };
};

const extractCookie = (resHeaders, name) => {
  const setCookies = resHeaders.getSetCookie ? resHeaders.getSetCookie() : [];
  for (const c of setCookies) {
    if (c.startsWith(`${name}=`)) return c.split(';')[0];
  }
  return null;
};

describe('Phase 2 RBAC, Bug Workflow, Profile & Dashboard Regression Suite', () => {
  const users = {};
  const tokens = {};
  const cookies = {};
  let orgA, orgB;
  let projMember, projRestricted, projOtherOrg;
  let taskInMemberProj, taskInRestrictedProj;

  before(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.db.dropDatabase();

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    const roleDefs = ['owner', 'manager', 'teamlead', 'developer', 'dev2', 'tester', 'outsider'];
    for (const r of roleDefs) {
      users[r] = await User.create({
        name: `User ${r}`,
        email: `${r}@phase2.test`,
        password: 'Password123',
        isVerified: true,
      });
      const loginRes = await reqJson('/api/auth/login', {
        method: 'POST',
        body: { email: `${r}@phase2.test`, password: 'Password123' },
      });
      assert.equal(loginRes.status, 200);
      tokens[r] = loginRes.json.accessToken;
      cookies[r] = extractCookie(loginRes.headers, 'refreshToken');
    }

    // Create Org A owned by 'owner'
    const orgARes = await reqJson('/api/organizations', {
      method: 'POST',
      token: tokens.owner,
      body: { name: 'Phase 2 Org A' },
    });
    orgA = orgARes.json.organization;

    // Add manager, teamlead, developer, dev2, tester to Org A
    const orgDoc = await Organization.findById(orgA._id);
    for (const [key, role] of [
      ['manager', 'manager'],
      ['teamlead', 'teamlead'],
      ['developer', 'developer'],
      ['dev2', 'developer'],
      ['tester', 'tester'],
    ]) {
      orgDoc.members.push({ user: users[key]._id, role });
      await OrganizationMember.create({
        organization: orgA._id,
        user: users[key]._id,
        role,
        status: 'active',
      });
    }
    await orgDoc.save();

    // Create Org B owned by 'outsider'
    const orgBRes = await reqJson('/api/organizations', {
      method: 'POST',
      token: tokens.outsider,
      body: { name: 'Phase 2 Org B' },
    });
    orgB = orgBRes.json.organization;

    // Create projMember (includes all 5 roles) and projRestricted (only owner)
    projMember = await Project.create({
      name: 'Member Project',
      organization: orgA._id,
      manager: users.owner._id,
      members: [
        users.owner._id,
        users.manager._id,
        users.teamlead._id,
        users.developer._id,
        users.dev2._id,
        users.tester._id,
      ],
    });
    projRestricted = await Project.create({
      name: 'Restricted Project',
      organization: orgA._id,
      manager: users.owner._id,
      members: [users.owner._id],
    });
    projOtherOrg = await Project.create({
      name: 'Other Org Project',
      organization: orgB._id,
      manager: users.outsider._id,
      members: [users.outsider._id],
    });

    taskInMemberProj = await Task.create({
      title: 'Valid Project Task',
      project: projMember._id,
      createdBy: users.owner._id,
    });
    taskInRestrictedProj = await Task.create({
      title: 'Other Project Task',
      project: projRestricted._id,
      createdBy: users.owner._id,
    });
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('enforces consistent project listing and detail authorization across all roles', async () => {
    // Owner & Manager see both projMember and projRestricted
    for (const r of ['owner', 'manager']) {
      const listRes = await reqJson(`/api/projects?orgId=${orgA._id}`, { token: tokens[r] });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.json.data.length, 2);

      const detailRes = await reqJson(`/api/projects/${projRestricted._id}`, { token: tokens[r] });
      assert.equal(detailRes.status, 200);
    }

    // Teamlead, Developer, Tester only see projMember and get 403 on projRestricted
    for (const r of ['teamlead', 'developer', 'tester']) {
      const listRes = await reqJson(`/api/projects?orgId=${orgA._id}`, { token: tokens[r] });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.json.data.length, 1);
      assert.equal(listRes.json.data[0]._id, String(projMember._id));

      const detailRestricted = await reqJson(`/api/projects/${projRestricted._id}`, { token: tokens[r] });
      assert.equal(detailRestricted.status, 403);

      const detailMember = await reqJson(`/api/projects/${projMember._id}`, { token: tokens[r] });
      assert.equal(detailMember.status, 200);
    }

    // Cross-tenant outsider gets 403
    const crossList = await reqJson(`/api/projects?orgId=${orgA._id}`, { token: tokens.outsider });
    assert.equal(crossList.status, 403);
  });

  it('enforces bug tracking RBAC and relationship validation across all roles', async () => {
    // Tester reports a bug
    const createRes = await reqJson(`/api/projects/${projMember._id}/bugs`, {
      method: 'POST',
      token: tokens.tester,
      body: {
        title: 'Login button misaligned on mobile',
        description: 'The login button overflows on 375px screens.',
        priority: 'high',
        task: taskInMemberProj._id,
      },
    });
    assert.equal(createRes.status, 201);
    const bugId = createRes.json.data._id;

    // Tester can edit their own bug's details
    const testerEdit = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.tester,
      body: { stepsToReproduce: '1. Open /login at 375px width' },
    });
    assert.equal(testerEdit.status, 200);

    // Invalid task from another project is rejected (400)
    const badTaskRes = await reqJson(`/api/projects/${projMember._id}/bugs`, {
      method: 'POST',
      token: tokens.manager,
      body: {
        title: 'Cross project task bug',
        description: 'Should fail validation because task is in another project.',
        task: taskInRestrictedProj._id,
      },
    });
    assert.equal(badTaskRes.status, 400);

    // Assigning to non-project member is rejected (400)
    const badAssigneeRes = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.manager,
      body: { assignedTo: users.outsider._id },
    });
    assert.equal(badAssigneeRes.status, 400);

    // Invalid MongoID returns 422
    const invalidIdRes = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.manager,
      body: { assignedTo: 'not-a-valid-id' },
    });
    assert.equal(invalidIdRes.status, 422);

    // Manager assigns bug to developer
    const assignRes = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.manager,
      body: { assignedTo: users.developer._id },
    });
    assert.equal(assignRes.status, 200);

    // Unrelated developer (dev2) CANNOT update this bug (403)
    const unrelatedDev = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.dev2,
      body: { status: 'in-progress' },
    });
    assert.equal(unrelatedDev.status, 403);

    // Assigned developer CAN transition open -> in-progress -> fixed
    const devStart = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.developer,
      body: { status: 'in-progress' },
    });
    assert.equal(devStart.status, 200);
    assert.equal(devStart.json.data.status, 'in-progress');

    // Assigned developer CANNOT escalate by modifying reportedBy or assignedTo
    const escalateRes = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.developer,
      body: { reportedBy: users.developer._id },
    });
    assert.equal(escalateRes.status, 403);

    const devFix = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.developer,
      body: { status: 'fixed' },
    });
    assert.equal(devFix.status, 200);

    // Teamlead CANNOT verify or close
    const leadVerify = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.teamlead,
      body: { status: 'verified' },
    });
    assert.equal(leadVerify.status, 403);

    // Tester CAN verify fixed -> verified
    const testerVerify = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.tester,
      body: { status: 'verified' },
    });
    assert.equal(testerVerify.status, 200);
    assert.equal(testerVerify.json.data.status, 'verified');

    // Manager CANNOT close (owner only)
    const managerClose = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.manager,
      body: { status: 'closed' },
    });
    assert.equal(managerClose.status, 403);

    // Owner CAN close
    const ownerClose = await reqJson(`/api/projects/${projMember._id}/bugs/${bugId}`, {
      method: 'PATCH',
      token: tokens.owner,
      body: { status: 'closed' },
    });
    assert.equal(ownerClose.status, 200);
    assert.equal(ownerClose.json.data.status, 'closed');
  });

  it('computes accurate /my-tasks summary counts for users with >10 tasks and timezone bounds', async () => {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const todayNoon = new Date(dayEnd.getTime() - 60 * 1000);
    const yesterday = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const tasksToCreate = [
      // 3 due today (1 completed, 2 todo)
      { title: 'Today Task 1', status: 'todo', deadline: todayNoon },
      { title: 'Today Task 2', status: 'in-progress', deadline: todayNoon },
      { title: 'Today Task 3', status: 'completed', deadline: todayNoon },
      // 2 overdue
      { title: 'Overdue Task 1', status: 'todo', deadline: yesterday },
      { title: 'Overdue Task 2', status: 'in-progress', deadline: yesterday },
      // 1 completed in past
      { title: 'Past Completed', status: 'completed', deadline: yesterday },
      // 6 future tasks (total = 12)
      ...Array.from({ length: 6 }, (_, i) => ({
        title: `Future Task ${i + 1}`,
        status: 'backlog',
        deadline: nextWeek,
      })),
    ];

    let taskSeq = 100;
    for (const t of tasksToCreate) {
      await Task.create({
        ...t,
        taskNumber: taskSeq++,
        project: projMember._id,
        assignedTo: users.developer._id,
        createdBy: users.owner._id,
      });
    }

    const res = await reqJson(
      `/api/my-tasks?orgId=${orgA._id}&limit=10&dayStart=${encodeURIComponent(dayStart.toISOString())}&dayEnd=${encodeURIComponent(dayEnd.toISOString())}`,
      { token: tokens.developer }
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.length, 10);
    assert.deepEqual(res.json.summary, {
      total: 12,
      dueToday: 3,
      overdue: 2,
      completed: 2,
    });

    // Empty state for dev2 (0 assigned tasks)
    const emptyRes = await reqJson(`/api/my-tasks?orgId=${orgA._id}&limit=10`, {
      token: tokens.dev2,
    });
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.json.summary, {
      total: 0,
      dueToday: 0,
      overdue: 0,
      completed: 0,
    });
  });

  it('updates profile, removes avatar, and revokes all refresh tokens on password change', async () => {
    const updateRes = await reqJson('/api/auth/me', {
      method: 'PATCH',
      token: tokens.dev2,
      body: { name: 'Dev Two Updated', timezone: 'America/New_York', language: 'es' },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.user.name, 'Dev Two Updated');
    assert.equal(updateRes.json.user.timezone, 'America/New_York');

    const removeAvatarRes = await reqJson('/api/auth/profile-picture', {
      method: 'DELETE',
      token: tokens.dev2,
    });
    assert.equal(removeAvatarRes.status, 200);
    assert.equal(removeAvatarRes.json.user.avatar, '');

    const pwRes = await reqJson('/api/auth/change-password', {
      method: 'POST',
      token: tokens.dev2,
      body: { currentPassword: 'Password123', newPassword: 'NewPassword456' },
    });
    assert.equal(pwRes.status, 200);

    // Old refresh token cookie must be invalidated
    const refreshAfter = await reqJson('/api/auth/refresh', {
      method: 'POST',
      cookie: cookies.dev2,
    });
    assert.equal(refreshAfter.status, 401);

    // Can log in with new password
    const newLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: { email: 'dev2@phase2.test', password: 'NewPassword456' },
    });
    assert.equal(newLogin.status, 200);
  });
});
