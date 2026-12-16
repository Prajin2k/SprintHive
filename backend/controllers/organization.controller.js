/**
 * Organization Controller — Sprint Hive
 * 8 operations: create, list, get, invite, remove-member, update-role, delete, accept-invite
 */

const { Organization } = require('../models/Organization.model');
const { OrganizationMember } = require('../models/OrganizationMember.model');
const User = require('../models/User.model');
const { Project } = require('../models/Project.model');
const { Notification } = require('../models/Notification.model');
const { Activity } = require('../models/Activity.model');
const { Invite, INVITE_ROLES } = require('../models/Invite.model');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { generateRandomToken, hashToken, tokenExpiry } = require('../utils/tokenUtils');
const emailService = require('../services/email.service');
const { createAndEmitNotification } = require('../services/notification.service');

// ── Helpers ────────────────────────────────────────────────────

/** Sanitize org output — strip sensitive fields */
const sanitizeOrg = (org, userRole = null) => ({
  _id: org._id,
  name: org.name,
  slug: org.slug,
  description: org.description,
  avatar: org.avatar,
  owner: org.owner,
  members: org.members,
  subscription: org.subscription,
  isActive: org.isActive,
  createdAt: org.createdAt,
  ...(userRole && { userRole }),
});

/** Get the requesting user's role in an org document */
const getUserRole = (org, userId) => {
  const m = org.members.find((m) => m.user.toString() === userId.toString());
  return m?.role || null;
};

const syncOrganizationMemberRecord = async ({ organizationId, userId, role, invitedBy = null, status = 'active' }) => {
  if (!organizationId || !userId) return;

  await OrganizationMember.findOneAndUpdate(
    { organization: organizationId, user: userId },
    {
      organization: organizationId,
      user: userId,
      role,
      invitedBy,
      status,
      joinedAt: new Date(),
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    }
  );
};

const setOrganizationMemberInactive = async ({ organizationId, userId }) => {
  if (!organizationId || !userId) return;

  await OrganizationMember.findOneAndUpdate(
    { organization: organizationId, user: userId },
    { status: 'removed' },
    { new: true }
  );
};

const syncOrganizationRoleInMemberList = async (org, userId, role, invitedBy = null) => {
  if (!org) return;

  const memberExists = org.members.some((m) => m.user.toString() === userId.toString());
  if (memberExists) {
    org.members = org.members.map((m) =>
      m.user.toString() === userId.toString()
        ? { ...m, role, invitedBy: invitedBy || m.invitedBy || null, joinedAt: m.joinedAt || new Date() }
        : m
    );
    return;
  }

  org.members.push({ user: userId, role, invitedBy: invitedBy || null, joinedAt: new Date() });
};

const ensureOrganizationMembership = async ({ organizationId, userId, role, invitedBy = null, status = 'active' }) => {
  if (!organizationId || !userId) return false;

  const org = await Organization.findById(organizationId);
  if (!org) return false;

  await syncOrganizationRoleInMemberList(org, userId, role, invitedBy);
  await org.save();
  await syncOrganizationMemberRecord({ organizationId, userId, role, invitedBy, status });

  return true;
};

// ─────────────────────────────────────────────────────────────────
// 1. CREATE ORGANIZATION
// ─────────────────────────────────────────────────────────────────
exports.createOrganization = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  const userId = req.user.id;

  const org = await Organization.create({
    name: name.trim(),
    description: description?.trim() || '',
    owner: userId,
    // Creator is automatically owner in members[] (legacy compatibility)
    members: [{ user: userId, role: 'owner', joinedAt: new Date() }],
  });

  // Persist membership in OrganizationMember collection for scalable RBAC
  try {
    await syncOrganizationMemberRecord({
      organizationId: org._id,
      userId,
      role: 'owner',
      invitedBy: userId,
      status: 'active',
    });
  } catch (err) {
    console.error('Failed to create OrganizationMember record:', err.message);
  }

  // Log activity
  await Activity.create({
    organization: org._id,
    user: userId,
    action: 'project.created', // closest match — org creation
    description: `Created organization "${org.name}"`,
    entity: { type: 'Project', id: org._id, title: org.name },
  }).catch(() => {}); // non-blocking

  res.status(201).json({
    success: true,
    message: `Organization "${org.name}" created successfully.`,
    organization: sanitizeOrg(org, 'owner'),
  });
});

// ─────────────────────────────────────────────────────────────────
// 2. LIST MY ORGANIZATIONS
// ─────────────────────────────────────────────────────────────────
exports.getMyOrganizations = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  const memberOrgIds = await OrganizationMember.find({
    user: userId,
    status: { $ne: 'removed' },
  }).distinct('organization');

  const orgs = await Organization.find({
    $or: [
      { 'members.user': userId },
      { _id: { $in: memberOrgIds } },
    ],
    isActive: true,
  })
    .populate('owner', 'name email avatar')
    .sort({ createdAt: -1 });

  const result = orgs.map((org) => sanitizeOrg(org, getUserRole(org, userId)));

  res.status(200).json({
    success: true,
    count: result.length,
    organizations: result,
  });
});

// ─────────────────────────────────────────────────────────────────
// 3. GET SINGLE ORGANIZATION
// ─────────────────────────────────────────────────────────────────
exports.getOrganization = asyncHandler(async (req, res) => {
  // Org + role already verified and attached by requireOrgRole middleware
  const orgId = req.params.orgId;

  const org = await Organization.findById(orgId)
    .populate('owner', 'name email avatar initials')
    .populate('members.user', 'name email avatar initials isActive');

  if (!org) throw new AppError('Organization not found.', 404);

  res.status(200).json({
    success: true,
    organization: sanitizeOrg(org, req.userOrgRole),
  });
});

// ─────────────────────────────────────────────────────────────────
// 4. INVITE MEMBER
// ─────────────────────────────────────────────────────────────────
exports.inviteMember = asyncHandler(async (req, res) => {
  const { email, role } = req.body;
  const org = req.organization; // attached by requireOrgRole
  const inviterId = req.user.id;

  // Validate role — owners cannot be added via invite
  if (!INVITE_ROLES.includes(role)) {
    throw new AppError(
      `Invalid role. Must be one of: ${INVITE_ROLES.join(', ')}. Ownership must be transferred separately.`,
      400
    );
  }

  const normalizedEmail = email.toLowerCase().trim();

  // 1. Check if user is ALREADY a member of this organization
  const existingUser = await User.findOne({ email: normalizedEmail, isActive: true });
  if (existingUser) {
    const existingMemberDoc = await OrganizationMember.findOne({
      organization: org._id,
      user: existingUser._id,
      status: { $ne: 'removed' },
    });

    if (existingMemberDoc || org.members.some((m) => m.user.toString() === existingUser._id.toString())) {
      throw new AppError('This user is already a member of this organization.', 409);
    }
  }

  // 2. Prevent duplicate pending invites
  const existingInvite = await Invite.findOne({
    email: normalizedEmail,
    organization: org._id,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  });

  if (existingInvite) {
    throw new AppError(
      'An invitation has already been sent to this email address. It expires in 7 days.',
      409
    );
  }

  const rawToken = generateRandomToken();
  const hashedToken = hashToken(rawToken);

  const invite = await Invite.create({
    email: normalizedEmail,
    organization: org._id,
    role,
    invitedBy: inviterId,
    token: hashedToken,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  const inviter = await User.findById(inviterId).select('name');

  // If user already has an account, create an in-app notification immediately
  if (existingUser) {
    const io = req.app.get('io');
    await createAndEmitNotification(io, {
      recipient: existingUser._id,
      actor: inviterId,
      type: 'member_invited',
      message: `${inviter?.name || 'Someone'} invited you to join "${org.name}" as ${role}`,
      link: '/app',
      meta: {
        organization: org._id,
        invite: invite._id,
        role,
        token: rawToken,
      },
    });
  } else {
    // Send invite email to new user
    try {
      await emailService.sendOrgInviteEmail({
        to: normalizedEmail,
        orgName: org.name,
        role,
        inviterName: inviter?.name || 'A team member',
        token: rawToken,
      });
    } catch (emailErr) {
      console.error('⚠️ Invite email failed:', emailErr.message);
    }
  }

  // Log activity
  await Activity.create({
    organization: org._id,
    user: inviterId,
    action: 'member.invited',
    description: `Sent invite to ${normalizedEmail} as ${role}`,
    entity: { type: 'Member', id: invite._id, title: normalizedEmail },
  }).catch(() => {});

  res.status(200).json({
    success: true,
    message: `Invitation sent to ${normalizedEmail}. It expires in 7 days.`,
    invite: {
      _id: invite._id,
      email: normalizedEmail,
      role,
      status: 'pending',
    },
  });
});

// ─────────────────────────────────────────────────────────────────
// 5. ACCEPT INVITE (called when user accepts in UI or via token)
// ─────────────────────────────────────────────────────────────────
exports.acceptInvite = asyncHandler(async (req, res) => {
  const targetIdentifier = req.params.inviteId || req.params.token;
  const userId = req.user.id;

  const user = await User.findById(userId).select('email name');
  if (!user) throw new AppError('User not found.', 404);

  const mongoose = require('mongoose');
  let invite;
  if (mongoose.Types.ObjectId.isValid(targetIdentifier)) {
    invite = await Invite.findOne({
      _id: targetIdentifier,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    }).populate('organization', 'name members isActive');
  }

  if (!invite && targetIdentifier) {
    const hashedToken = hashToken(targetIdentifier);
    invite = await Invite.findOne({
      token: hashedToken,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    }).populate('organization', 'name members isActive');
  }

  if (!invite) {
    throw new AppError('Invite link is invalid or has expired.', 400);
  }

  if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new AppError(
      `This invite was sent to ${invite.email}. Please log in with that email to accept.`,
      403
    );
  }

  const org = invite.organization;
  if (!org || !org.isActive) {
    throw new AppError('The organization no longer exists or has been deactivated.', 404);
  }

  const orgDocument = await Organization.findById(org._id);
  if (!orgDocument) {
    throw new AppError('The organization no longer exists.', 404);
  }

  // Synchronize Organization.members and OrganizationMember
  await syncOrganizationRoleInMemberList(orgDocument, userId, invite.role, invite.invitedBy);
  await orgDocument.save();
  await syncOrganizationMemberRecord({
    organizationId: org._id,
    userId,
    role: invite.role,
    invitedBy: invite.invitedBy,
    status: 'active',
  });

  // Update Invite status = accepted
  invite.status = 'accepted';
  invite.acceptedAt = new Date();
  await invite.save();

  // Remove the invitation notification
  await Notification.deleteMany({
    recipient: userId,
    'meta.invite': invite._id,
  }).catch(() => {});

  // Create welcome notification
  const io = req.app.get('io');
  await createAndEmitNotification(io, {
    recipient: userId,
    actor: invite.invitedBy,
    type: 'member_joined',
    message: `You joined "${org.name}" as ${invite.role}`,
    link: `/app`,
    meta: { organization: org._id },
  });

  res.status(200).json({
    success: true,
    message: `Welcome to ${org.name}! You joined as ${invite.role}.`,
    organization: { _id: org._id, name: org.name, role: invite.role },
  });
});

// ─────────────────────────────────────────────────────────────────
// 5B. DECLINE INVITE
// ─────────────────────────────────────────────────────────────────
exports.declineInvite = asyncHandler(async (req, res) => {
  const targetIdentifier = req.params.inviteId || req.params.token;
  const userId = req.user.id;

  const user = await User.findById(userId).select('email');
  if (!user) throw new AppError('User not found.', 404);

  const mongoose = require('mongoose');
  let invite;
  if (mongoose.Types.ObjectId.isValid(targetIdentifier)) {
    invite = await Invite.findOne({
      _id: targetIdentifier,
      status: 'pending',
    });
  }

  if (!invite && targetIdentifier) {
    const hashedToken = hashToken(targetIdentifier);
    invite = await Invite.findOne({
      token: hashedToken,
      status: 'pending',
    });
  }

  if (!invite) {
    throw new AppError('Invite not found or already processed.', 404);
  }

  if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new AppError('You can only decline invitations sent to your email address.', 403);
  }

  invite.status = 'declined';
  await invite.save();

  // Remove the in-app notification
  await Notification.deleteMany({
    recipient: userId,
    'meta.invite': invite._id,
  }).catch(() => {});

  res.status(200).json({
    success: true,
    message: 'Invitation declined.',
  });
});

// ─────────────────────────────────────────────────────────────────
// 6. GET INVITE INFO (public — to show details before accepting)
// ─────────────────────────────────────────────────────────────────
exports.getInviteInfo = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const hashedToken = hashToken(token);

  const invite = await Invite.findOne({
    token: hashedToken,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  })
    .populate('organization', 'name description avatar')
    .populate('invitedBy', 'name avatar');

  if (!invite) {
    throw new AppError('This invite link is invalid or has expired.', 404);
  }

  // Return safe subset — no email, no token hash
  res.status(200).json({
    success: true,
    invite: {
      role: invite.role,
      expiresAt: invite.expiresAt,
      organization: invite.organization,
      invitedBy: invite.invitedBy,
    },
  });
});

// ─────────────────────────────────────────────────────────────────
// 7. REMOVE MEMBER
// ─────────────────────────────────────────────────────────────────
exports.removeMember = asyncHandler(async (req, res) => {
  const { orgId, userId } = req.params;
  const org = req.organization;
  const requesterId = req.user.id;

  // Owner cannot remove themselves
  if (userId === org.owner.toString()) {
    throw new AppError(
      'The organization owner cannot be removed. Transfer ownership first, or delete the organization.',
      400
    );
  }

  const memberIndex = org.members.findIndex((m) => m.user.toString() === userId);
  if (memberIndex === -1) {
    throw new AppError('User is not a member of this organization.', 404);
  }

  org.members.splice(memberIndex, 1);
  await org.save();
  await setOrganizationMemberInactive({ organizationId: org._id, userId });

  // Notify the removed user
  const io = req.app.get('io');
  await createAndEmitNotification(io, {
    recipient: userId,
    actor: requesterId,
    type: 'member_removed',
    message: `You were removed from "${org.name}"`,
    link: '',
    meta: { organization: org._id },
  });

  // Evict the removed user's sockets from org, workspace, and project rooms
  if (io) {
    try {
      const orgProjects = await Project.find({ organization: org._id }).select('_id');
      const roomsToLeave = [
        `org:${org._id}`,
        `workspace:${org._id}`,
        ...orgProjects.map((p) => `project:${p._id}`),
      ];
      io.in(`user:${userId}`).socketsLeave(roomsToLeave);
    } catch (_) {}
  }

  await Activity.create({
    organization: org._id,
    user: requesterId,
    action: 'member.removed',
    description: `Removed member (ID: ${userId}) from org`,
    entity: { type: 'Member', id: userId },
  }).catch(() => {});

  res.status(200).json({
    success: true,
    message: 'Member removed from organization.',
  });
});

// ─────────────────────────────────────────────────────────────────
// 8. UPDATE MEMBER ROLE
// ─────────────────────────────────────────────────────────────────
exports.updateMemberRole = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  const org = req.organization;

  // Cannot change owner's role
  if (userId === org.owner.toString()) {
    throw new AppError(
      "The owner's role cannot be changed. Use an ownership transfer feature instead.",
      400
    );
  }

  if (!INVITE_ROLES.includes(role)) {
    throw new AppError(
      `Invalid role. Must be one of: ${INVITE_ROLES.join(', ')}`,
      400
    );
  }

  const member = org.members.find((m) => m.user.toString() === userId);
  if (!member) throw new AppError('User is not a member of this organization.', 404);

  const previousRole = member.role;
  member.role = role;
  await org.save();
  await OrganizationMember.findOneAndUpdate(
    { organization: org._id, user: userId },
    { role, status: 'active', joinedAt: member.joinedAt || new Date() },
    { new: true }
  );

  const io = req.app.get('io');
  await createAndEmitNotification(io, {
    recipient: userId,
    actor: req.user.id,
    type: 'member_role_changed',
    message: `Your role in "${org.name}" was changed to ${role}`,
    link: '',
    meta: { organization: org._id, role },
  });

  await Activity.create({
    organization: org._id,
    user: req.user.id,
    action: 'member.role_changed',
    description: `Changed member role from ${previousRole} to ${role}`,
    metadata: { from: previousRole, to: role },
    entity: { type: 'Member', id: userId },
  }).catch(() => {});

  res.status(200).json({
    success: true,
    message: `Member role updated to ${role}.`,
  });
});

// ─────────────────────────────────────────────────────────────────
// 9. DELETE ORGANIZATION (soft delete)
//
// Approach: SOFT DELETE via isActive = false
//   - Organization.isActive → false (all RBAC checks block further ops)
//   - All active projects → isArchived = true (data preserved)
//   - Notifications sent to all members
//
// Rationale:
//   - Hard delete would cascade-destroy Projects/Tasks/Bugs/Sprints/Files —
//     that's irreversible and dangerous without a "recycle bin"
//   - Soft delete preserves audit trail and enables a future "restore org" feature
//   - Projects being archived (not deleted) means their data is safe
// ─────────────────────────────────────────────────────────────────
exports.deleteOrganization = asyncHandler(async (req, res) => {
  const org = req.organization;
  const orgId = org._id;

  // Soft delete the org
  await Organization.findByIdAndUpdate(orgId, { isActive: false });
  await OrganizationMember.updateMany(
    { organization: orgId },
    { $set: { status: 'removed' } }
  ).catch(() => {});

  // Cascade: archive all projects under this org
  const { modifiedCount } = await Project.updateMany(
    { organization: orgId, isArchived: false },
    { isArchived: true, archivedAt: new Date() }
  );

  // Notify all (other) members
  const memberIds = org.members
    .filter((m) => m.user.toString() !== req.user.id)
    .map((m) => m.user);

  if (memberIds.length > 0) {
    const io = req.app.get('io');
    for (const uid of memberIds) {
      await createAndEmitNotification(io, {
        recipient: uid,
        actor: req.user.id,
        type: 'member_removed',
        message: `The organization "${org.name}" was deleted by its owner`,
        link: '',
        meta: { organization: orgId },
      });
    }
  }

  res.status(200).json({
    success: true,
    message: `Organization "${org.name}" has been deleted. ${modifiedCount} project(s) were archived.`,
  });
});

// ─────────────────────────────────────────────────────────────────
// 10. LIST PENDING INVITES FOR AN ORG
// ─────────────────────────────────────────────────────────────────
exports.getPendingInvites = asyncHandler(async (req, res) => {
  const { orgId } = req.params;

  const invites = await Invite.find({
    organization: orgId,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  })
    .populate('invitedBy', 'name email avatar')
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, count: invites.length, invites });
});

// ─────────────────────────────────────────────────────────────────
// 11. REVOKE PENDING INVITE
// ─────────────────────────────────────────────────────────────────
  exports.revokeInvite = asyncHandler(async (req, res) => {
    const { orgId, inviteId } = req.params;

    const invite = await Invite.findOne({ _id: inviteId, organization: orgId, status: 'pending' });
    if (!invite) throw new AppError('Invite not found or already processed.', 404);

    invite.status = 'revoked';
    await invite.save();

    // Clean up any pending invitation notifications for this invite
    await Notification.deleteMany({
      'meta.invite': invite._id,
      type: 'member_invited',
    }).catch(() => {});

    res.status(200).json({ success: true, message: 'Invite revoked.' });
  });
