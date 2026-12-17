const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Notification } = require('../models/Notification.model');
const { Invite } = require('../models/Invite.model');
const User = require('../models/User.model');

const syncPendingInvitesForUser = async (user) => {
  const recipientId = user?._id || user?.id;
  if (!recipientId || !user.email) return;

  const pendingInvites = await Invite.find({
    email: user.email.toLowerCase().trim(),
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).populate('organization', 'name logo description');

  for (const invite of pendingInvites) {
    if (!invite.organization) continue;
    const existingNotif = await Notification.findOne({
      recipient: recipientId,
      'meta.invite': invite._id,
    });

    if (!existingNotif) {
      const inviter = await User.findById(invite.invitedBy).select('name avatar initials');
      await Notification.create({
        recipient: recipientId,
        actor: invite.invitedBy,
        type: 'member_invited',
        message: `${inviter?.name || 'Someone'} invited you to join "${invite.organization.name}" as ${invite.role}`,
        link: '/app',
        meta: {
          organization: invite.organization._id,
          invite: invite._id,
          role: invite.role,
        },
      });
    }
  }
};

const getNotifications = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;

  // Auto-sync any pending email invites into in-app notifications
  await syncPendingInvitesForUser(req.user);

  const notifications = await Notification.find({ recipient: req.user.id })
    .sort({ isRead: 1, createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('actor', 'name avatar initials')
    .populate('meta.organization', 'name logo description')
    .populate('meta.invite', 'role status expiresAt token');

  res.status(200).json({ success: true, data: notifications });
});

const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user.id },
    { isRead: true, readAt: new Date() },
    { new: true }
  );

  if (!notification) throw new AppError('Notification not found', 404);

  res.status(200).json({ success: true, data: notification });
});

const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user.id, isRead: false },
    { isRead: true, readAt: new Date() }
  );

  res.status(200).json({ success: true, data: {} });
});

const getUnreadCount = asyncHandler(async (req, res) => {
  await syncPendingInvitesForUser(req.user);

  const count = await Notification.countDocuments({ recipient: req.user.id, isRead: false });
  res.status(200).json({ success: true, data: { count } });
});

const deleteNotification = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndDelete({
    _id: req.params.id,
    recipient: req.user.id,
  });

  if (!notification) throw new AppError('Notification not found', 404);

  res.status(200).json({ success: true, data: {} });
});

module.exports = { getNotifications, markRead, markAllRead, getUnreadCount, deleteNotification };
