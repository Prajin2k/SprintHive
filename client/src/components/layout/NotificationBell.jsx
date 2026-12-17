import { useEffect, useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { Bell, X } from 'lucide-react';
import toast from 'react-hot-toast';

import {
  fetchNotifications,
  fetchUnreadCount,
  markRead,
  markAllRead,
  addNotification,
  deleteNotification,
} from '../../store/slices/notificationSlice';
import { fetchMyOrgs } from '../../store/slices/orgSlice';
import { fetchProjects } from '../../store/slices/projectSlice';
import orgService from '../../services/orgService';
import { socket } from '../../services/socket';
import useAuth from '../../hooks/useAuth';
import BrandLogo from '../common/BrandLogo';

function InvitationCard({ notif, onAccept, onDecline, isProcessing }) {
  const orgName = notif.meta?.organization?.name || 'Organization';
  const role = notif.meta?.role || notif.meta?.invite?.role || 'Member';
  const actorName = notif.actor?.name || 'Organization Admin';

  return (
    <div className="p-4 border-b border-surface-700/60 bg-gradient-to-br from-brand-500/10 via-surface-800 to-surface-800">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-extrabold uppercase tracking-widest text-brand-400 bg-brand-500/15 px-2 py-0.5 rounded-full border border-brand-500/20">
          Organization Invitation
        </span>
        <span className="text-[10px] text-surface-400">
          {formatDistanceToNow(new Date(notif.createdAt))} ago
        </span>
      </div>

      <h4 className="text-base font-bold text-white mb-1 tracking-tight">
        {orgName}
      </h4>

      <p className="text-xs text-surface-300 mb-2 leading-relaxed">
        You have been invited to join as{' '}
        <span className="font-semibold text-brand-300 capitalize">{role}</span>.
      </p>

      <div className="text-[11px] text-surface-400 mb-3.5">
        <span className="text-surface-400">Invited by: </span>
        <span className="text-surface-200 font-semibold">{actorName}</span>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={(e) => { e.stopPropagation(); onAccept(notif); }}
          disabled={isProcessing}
          className="btn-primary text-xs px-3.5 py-1.5 font-bold rounded-lg flex items-center justify-center min-w-[72px]"
        >
          {isProcessing ? <span className="spinner-sm" /> : 'Accept'}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDecline(notif); }}
          disabled={isProcessing}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-surface-700 hover:bg-red-500/20 text-surface-300 hover:text-red-300 border border-surface-600 hover:border-red-500/30 transition-all"
        >
          Decline
        </button>
      </div>
    </div>
  );
}

const NotificationBell = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isAuthenticated, accessToken } = useAuth();
  const { notifications, unreadCount } = useSelector((state) => state.notification);
  const [isOpen, setIsOpen] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) return;

    dispatch(fetchUnreadCount());

    const handleNotification = (notif) => {
      dispatch(addNotification(notif));
    };
    socket.on('notification', handleNotification);

    return () => socket.off('notification', handleNotification);
  }, [dispatch, isAuthenticated, accessToken]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDropdown = () => {
    if (!isOpen) {
      dispatch(fetchNotifications());
      dispatch(fetchUnreadCount());
    }
    setIsOpen(!isOpen);
  };

  const handleAccept = async (notif) => {
    const inviteIdentifier = notif.meta?.invite?._id || notif.meta?.invite || notif.meta?.token;
    if (!inviteIdentifier) return;

    setProcessingId(notif._id);
    try {
      const res = await orgService.acceptInvite(inviteIdentifier);
      toast.success(res.message || 'Joined organization!');

      // Mark notification read and remove it
      dispatch(deleteNotification(notif._id)).catch(() => {});
      dispatch(fetchNotifications());
      dispatch(fetchUnreadCount());

      // Refresh orgs and switch to the joined org
      await dispatch(fetchMyOrgs(res.organization?._id)).unwrap();
      if (res.organization?._id) {
        // fetchMyOrgs with preferredOrgId will auto-activate it
        dispatch(fetchProjects(res.organization._id));
      }
      setIsOpen(false);
      navigate('/app');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to accept invitation');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDecline = async (notif) => {
    const inviteIdentifier = notif.meta?.invite?._id || notif.meta?.invite || notif.meta?.token;
    if (!inviteIdentifier) return;

    setProcessingId(notif._id);
    try {
      const res = await orgService.declineInvite(inviteIdentifier);
      toast.success(res.message || 'Invitation declined');
      dispatch(deleteNotification(notif._id)).catch(() => {});
      dispatch(fetchNotifications());
      dispatch(fetchUnreadCount());
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to decline invitation');
    } finally {
      setProcessingId(null);
    }
  };

  const handleNotifClick = (notif) => {
    if (!notif.isRead) {
      dispatch(markRead(notif._id));
    }
    if (notif.link) {
      navigate(notif.link);
      setIsOpen(false);
    }
  };

  const handleDeleteNotif = (e, notif) => {
    e.stopPropagation();
    dispatch(deleteNotification(notif._id));
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={toggleDropdown}
        className="relative w-9 h-9 rounded-xl flex items-center justify-center text-surface-400 hover:text-white hover:bg-surface-800 border border-transparent hover:border-surface-600 transition-all duration-150"
        title="Notifications"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-brand-500 rounded-full text-[9px] font-bold text-white flex items-center justify-center border-2 border-surface-900">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-84 sm:w-96 bg-surface-800 rounded-2xl shadow-2xl border border-surface-600 z-50 overflow-hidden flex flex-col max-h-[460px] animate-slide-down">
          <div
            className="px-4 py-3 border-b border-surface-700 flex justify-between items-center flex-shrink-0"
            style={{ background: 'rgba(15,23,42,0.6)' }}
          >
            <div className="flex items-center gap-2">
              <Bell size={14} className="text-brand-400" />
              <h3 className="font-bold text-white text-sm">Notifications</h3>
              {unreadCount > 0 && (
                <span className="badge badge-primary text-[10px] px-1.5 py-0.5">{unreadCount}</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={() => dispatch(markAllRead())}
                className="text-xs text-brand-400 hover:text-brand-300 font-semibold transition-colors"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar">
            {notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell size={32} className="text-surface-600 mx-auto mb-3" />
                <p className="text-surface-400 text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notif) => {
                const isInvitation =
                  notif.type === 'member_invited' || Boolean(notif.meta?.invite);

                if (isInvitation) {
                  return (
                    <InvitationCard
                      key={notif._id}
                      notif={notif}
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                      isProcessing={processingId === notif._id}
                    />
                  );
                }

                return (
                  <div
                    key={notif._id}
                    onClick={() => handleNotifClick(notif)}
                    className={`p-3.5 border-b border-surface-700/50 flex gap-3 hover:bg-surface-700/50 transition-colors cursor-pointer group ${
                      notif.isRead ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-brand-500/15 border border-brand-500/20 flex items-center justify-center shrink-0 overflow-hidden">
                      {notif.actor?.avatar ? (
                        <img
                          src={notif.actor.avatar}
                          className="w-full h-full object-cover rounded-full"
                          alt=""
                        />
                      ) : (
                        <BrandLogo variant="symbol" size="xs" animated={false} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-surface-100 leading-snug">{notif.message}</p>
                      <p className="text-[10px] text-surface-500 mt-1">
                        {formatDistanceToNow(new Date(notif.createdAt))} ago
                      </p>
                    </div>
                    <div className="flex flex-col items-center gap-1 shrink-0 mt-0.5">
                      {!notif.isRead && (
                        <div className="w-2 h-2 rounded-full bg-brand-500" />
                      )}
                      <button
                        onClick={(e) => handleDeleteNotif(e, notif)}
                        className="opacity-0 group-hover:opacity-100 hover:text-red-400 text-surface-500 transition-opacity p-0.5 rounded hover:bg-surface-700"
                        title="Dismiss"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
