import { useState, useRef, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { User, Shield, CheckCircle2, XCircle, Trash2 } from 'lucide-react';

import useAuth from '../../hooks/useAuth';
import useOrg from '../../hooks/useOrg';
import RoleBadge from '../../components/common/RoleBadge';
import {
  updateProfile,
  uploadAvatar,
  removeAvatar,
  changePassword,
} from '../../store/slices/authSlice';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(80, 'Maximum 80 characters'),
  timezone: z.string().trim().min(1, 'Timezone is required'),
  language: z.enum(['en', 'es', 'fr', 'de', 'ja', 'zh']),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(/[A-Z]/, 'Must include uppercase')
      .regex(/[a-z]/, 'Must include lowercase')
      .regex(/[0-9]/, 'Must include a number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: 'New password must differ from current',
    path: ['newPassword'],
  });

function FormField({ label, id, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {error && <p className="error-msg">{error}</p>}
    </div>
  );
}

function OrgRoleCard({ role, orgName }) {
  const roleKey = String(role || '').toLowerCase();
  const descriptionMap = {
    owner: 'You have full administrative control over this organization.',
    manager: 'You can manage projects and organization members.',
    teamlead: 'You coordinate projects, sprints and team tasks.',
    developer: 'You can work on assigned projects, tasks and report bugs.',
    tester: 'You can verify bugs and help maintain software quality.',
  };
  const description = descriptionMap[roleKey] || 'Your role in this organization could not be determined.';

  return (
    <div className="card mt-6">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-surface-400">
          Organization Role
        </p>
        {orgName && (
          <span
            className="text-xs text-surface-400 truncate max-w-[180px] bg-surface-800 px-2.5 py-1 rounded-lg border border-surface-600"
            title={orgName}
          >
            {orgName}
          </span>
        )}
      </div>
      <div className="mb-2.5">
        <RoleBadge role={role} className="text-xs" />
      </div>
      <p className="text-surface-300 text-sm leading-relaxed">{description}</p>
    </div>
  );
}

function PermissionsCard({ role }) {
  const { allowed, restricted, label } = useOrg().getRolePermissionSummary?.(role) || {
    allowed: [],
    restricted: [],
    label: 'Unknown',
  };

  return (
    <div className="card mt-4">
      <div className="flex items-center gap-2 mb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-surface-400">
          Role &amp; Permissions
        </p>
        {label && label !== 'Unknown' && (
          <span className="text-xs text-surface-500">· {label}</span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300 mb-3">
            Allowed Actions
          </p>
          {allowed.length === 0 ? (
            <p className="text-sm text-surface-400">None</p>
          ) : (
            allowed.map((perm) => (
              <div key={perm} className="flex items-center gap-2.5 py-2 border-b border-surface-700/50 last:border-0">
                <CheckCircle2 size={15} className="flex-shrink-0 text-emerald-400" strokeWidth={2.2} />
                <span className="text-sm text-white/90 font-medium">{perm}</span>
              </div>
            ))
          )}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-red-300 mb-3">
            Restricted Actions
          </p>
          {restricted.length === 0 ? (
            <p className="text-sm text-surface-400">None</p>
          ) : (
            restricted.map((perm) => (
              <div key={perm} className="flex items-center gap-2.5 py-2 border-b border-surface-700/40 last:border-0 opacity-80">
                <XCircle size={15} className="flex-shrink-0 text-red-400" strokeWidth={2} />
                <span className="text-sm text-surface-300">{perm}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function AvatarSection({ user, onUpload, onRemove }) {
  const fileRef = useRef();
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5 MB');
      return;
    }
    setPreview(URL.createObjectURL(file));
    const fd = new FormData();
    fd.append('avatar', file);
    setUploading(true);
    try {
      await onUpload(fd);
      toast.success('Avatar updated!');
      setPreview(null);
    } catch {
      toast.error('Upload failed. Try again.');
      setPreview(null);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setUploading(true);
    try {
      await onRemove();
      setPreview(null);
      toast.success('Avatar removed.');
    } catch {
      toast.error('Failed to remove avatar.');
    } finally {
      setUploading(false);
    }
  };

  const avatarSrc = preview || user?.avatar;

  return (
    <div className="flex items-center gap-6 mb-8 pb-8 border-b border-surface-600">
      <div className="relative flex-shrink-0">
        <div className="w-20 h-20 rounded-2xl overflow-hidden bg-brand-500/15 border-2 border-brand-500/30 flex items-center justify-center">
          {avatarSrc ? (
            <img src={avatarSrc} alt="Avatar" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-brand-300">
              {user?.initials || '?'}
            </div>
          )}
        </div>
        {uploading && (
          <div className="absolute inset-0 rounded-2xl bg-black/60 flex items-center justify-center">
            <div className="spinner-sm" />
          </div>
        )}
      </div>

      <div>
        <h3 className="text-white font-bold text-lg mb-0.5">{user?.name}</h3>
        <p className="text-surface-400 text-xs mb-3">{user?.email}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="btn-secondary btn-sm"
          >
            {uploading ? 'Uploading…' : 'Change Photo'}
          </button>
          {user?.avatar && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
              className="btn-ghost btn-sm text-red-400 hover:text-red-300 flex items-center gap-1"
            >
              <Trash2 size={13} />
              Remove
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleFile}
          id="avatar-upload"
        />
        <p className="text-xs text-surface-400 mt-2">JPG, PNG, WebP or GIF · Max 5 MB</p>
      </div>
    </div>
  );
}

function ProfileTab({ user }) {
  const dispatch = useDispatch();
  const { isLoading } = useAuth();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      timezone: user?.timezone || 'UTC',
      language: user?.language || 'en',
    },
  });

  useEffect(() => {
    if (user) {
      reset({
        name: user.name || '',
        timezone: user.timezone || 'UTC',
        language: user.language || 'en',
      });
    }
  }, [user, reset]);

  const onSubmit = async (data) => {
    const result = await dispatch(updateProfile(data));
    if (updateProfile.fulfilled.match(result)) {
      toast.success('Profile updated!');
    } else {
      toast.error(result.payload?.message || 'Update failed.');
    }
  };

  const handleUpload = async (formData) => {
    const result = await dispatch(uploadAvatar(formData));
    if (!uploadAvatar.fulfilled.match(result)) {
      throw new Error('Upload failed');
    }
  };

  const handleRemoveAvatar = async () => {
    const result = await dispatch(removeAvatar());
    if (!removeAvatar.fulfilled.match(result)) {
      throw new Error('Remove failed');
    }
  };

  return (
    <div>
      <AvatarSection user={user} onUpload={handleUpload} onRemove={handleRemoveAvatar} />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <FormField label="Full name" id="profile-name" error={errors.name?.message}>
          <input
            id="profile-name"
            type="text"
            className={`input ${errors.name ? 'input-error' : ''}`}
            {...register('name')}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Language" id="profile-lang" error={errors.language?.message}>
            <select id="profile-lang" className="input" {...register('language')}>
              <option value="en">English</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
              <option value="de">German</option>
              <option value="ja">Japanese</option>
              <option value="zh">Chinese</option>
            </select>
          </FormField>

          <FormField label="Timezone" id="profile-tz" error={errors.timezone?.message}>
            <input
              id="profile-tz"
              type="text"
              placeholder="UTC"
              className={`input ${errors.timezone ? 'input-error' : ''}`}
              {...register('timezone')}
            />
          </FormField>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            id="profile-save"
            disabled={isLoading || !isDirty}
            className="btn-primary"
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <span className="spinner-sm" />
                Saving…
              </span>
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

function SecurityTab() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(passwordSchema) });

  const onSubmit = async (data) => {
    setIsLoading(true);
    const result = await dispatch(
      changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      })
    );
    setIsLoading(false);

    if (changePassword.fulfilled.match(result)) {
      toast.success('Password changed. Please log in again.');
      reset();
      navigate('/login', { replace: true });
    } else {
      toast.error(result.payload?.message || 'Failed to change password.');
    }
  };

  return (
    <div className="max-w-md">
      <div className="mb-6 p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 text-xs text-amber-300/90 leading-relaxed">
        Changing your password will sign you out of <strong>all devices</strong>. You&apos;ll need to log in again.
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <FormField label="Current password" id="pw-current" error={errors.currentPassword?.message}>
          <div className="relative">
            <input
              id="pw-current"
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              className={`input pr-14 ${errors.currentPassword ? 'input-error' : ''}`}
              {...register('currentPassword')}
            />
            <button
              type="button"
              onClick={() => setShowCurrent(!showCurrent)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 hover:text-white text-xs"
            >
              {showCurrent ? 'Hide' : 'Show'}
            </button>
          </div>
        </FormField>

        <FormField label="New password" id="pw-new" error={errors.newPassword?.message}>
          <div className="relative">
            <input
              id="pw-new"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Min. 8 chars, uppercase, number"
              className={`input pr-14 ${errors.newPassword ? 'input-error' : ''}`}
              {...register('newPassword')}
            />
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 hover:text-white text-xs"
            >
              {showNew ? 'Hide' : 'Show'}
            </button>
          </div>
        </FormField>

        <FormField label="Confirm new password" id="pw-confirm" error={errors.confirmPassword?.message}>
          <input
            id="pw-confirm"
            type={showNew ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            className={`input ${errors.confirmPassword ? 'input-error' : ''}`}
            {...register('confirmPassword')}
          />
        </FormField>

        <button
          type="submit"
          id="change-password-submit"
          disabled={isLoading}
          className="btn-danger"
        >
          {isLoading ? (
            <span className="flex items-center gap-2">
              <span className="spinner-sm" />
              Updating…
            </span>
          ) : (
            'Change Password'
          )}
        </button>
      </form>
    </div>
  );
}

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'security', label: 'Security', icon: Shield },
];

const SettingsPage = () => {
  const { user } = useAuth();
  const { userOrgRole, activeOrg } = useOrg();
  const [activeTab, setActiveTab] = useState('profile');

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white tracking-tight">Account Settings</h1>
        <p className="text-surface-400 text-sm mt-1">Manage your profile and security preferences</p>
      </div>

      <div className="flex gap-6 border-b border-surface-600 mb-8">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`pb-3 px-1 text-sm font-semibold capitalize transition-colors relative flex items-center gap-2 ${
              activeTab === id ? 'text-brand-400' : 'text-surface-400 hover:text-surface-200'
            }`}
          >
            <Icon size={16} />
            {label}
            {activeTab === id && <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-brand-500 rounded-full" />}
          </button>
        ))}
      </div>

      <div className="card">
        {activeTab === 'profile' && <ProfileTab user={user} />}
        {activeTab === 'security' && <SecurityTab />}
      </div>

      {activeTab === 'profile' && (
        <>
          <OrgRoleCard role={userOrgRole} orgName={activeOrg?.name} />
          <PermissionsCard role={userOrgRole} />
        </>
      )}
    </div>
  );
};

export default SettingsPage;
