'use client';

import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Globe,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { LanguageCode, ThemePreference, UserAccount } from '../../types/qatra';
import { PWAInstallButton, UserAvatar } from '../ui/CommonUI';

interface SettingsViewProps {
  currentUser: UserAccount;
  language: LanguageCode;
  theme: ThemePreference;
  onLanguageChange: (lang: LanguageCode) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onUpdateProfile: (name: string, phone: string, avatarUrl?: string) => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  language,
  theme,
  onLanguageChange,
  onThemeChange,
  onUpdateProfile,
  onLogout,
}) => {
  const [name, setName] = useState(currentUser.name);
  const [phone, setPhone] = useState(currentUser.phone);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl || '');
  const [savedNotice, setSavedNotice] = useState('');

  const [notifyAssignments, setNotifyAssignments] = useState(true);
  const [notifyFollowUps, setNotifyFollowUps] = useState(true);
  const [notifyMessages, setNotifyMessages] = useState(true);
  const [notifySync, setNotifySync] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [securityNotice, setSecurityNotice] = useState('');

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onUpdateProfile(name.trim(), phone.trim(), avatarUrl);
    setSavedNotice('Profile details updated in active session.');
    window.setTimeout(() => setSavedNotice(''), 3000);
  };

  const handlePasswordSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setSecurityNotice('New password must be at least 6 characters.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setSecurityNotice('Password preference validated (backend update available once Supabase Auth is wired).');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Settings &amp; Preferences
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage profile details, language, theme, alerts, and account security
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Profile Settings */}
      <form
        onSubmit={handleProfileSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <User className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Profile Settings
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative group cursor-pointer">
            <div className="w-16 h-16 rounded-full border-2 border-blue-200 dark:border-slate-700 overflow-hidden shadow-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Profile Avatar" className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <label
              htmlFor="settings-avatar-upload"
              className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </label>
          </div>
          <input
            id="settings-avatar-upload"
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="hidden"
          />
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">{name || currentUser.name}</p>
            <p className="text-xs text-slate-500">
              {currentUser.role.toUpperCase()} · {currentUser.assignedArea}
            </p>
            <p className="text-xs font-mono text-slate-400">{currentUser.email}</p>
            <label
              htmlFor="settings-avatar-upload"
              className="mt-1 inline-block text-[11px] font-semibold text-[#1D70F1] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Change Photo
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Phone Number
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
          </div>
        </div>

        {savedNotice && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-[#0F2744] hover:bg-blue-900 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            Save Profile
          </button>
        </div>
      </form>

      {/* Language & Theme Preferences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Language Selection
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Switch interface language and reading direction between English and Urdu.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`rounded-xl border py-2.5 px-3 text-xs font-semibold min-h-[44px] ${
                language === 'en'
                  ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-[#0F2744] dark:text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              English (LTR)
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('ur')}
              className={`rounded-xl border py-2.5 px-3 text-xs font-semibold min-h-[44px] ${
                language === 'ur'
                  ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-[#0F2744] dark:text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              اردو (RTL)
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sun className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Theme Preferences
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Select crisp daylight mode for field tablets or dark mode for evening reporting.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
                { key: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
                { key: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onThemeChange(opt.key)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-2 text-xs font-semibold min-h-[44px] ${
                  theme === opt.key
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-[#0F2744] dark:text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
          Notification Preferences
        </h2>
        {[
          {
            label: 'New Household Assignments',
            checked: notifyAssignments,
            toggle: () => setNotifyAssignments((p) => !p),
          },
          {
            label: 'Due & Overdue Follow-up Reminders',
            checked: notifyFollowUps,
            toggle: () => setNotifyFollowUps((p) => !p),
          },
          {
            label: 'Supervisor Direct Messages',
            checked: notifyMessages,
            toggle: () => setNotifyMessages((p) => !p),
          },
          {
            label: 'Offline Queue & Sync Warnings',
            checked: notifySync,
            toggle: () => setNotifySync((p) => !p),
          },
        ].map((item) => (
          <label
            key={item.label}
            className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
          >
            <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              {item.label}
            </span>
            <input
              type="checkbox"
              checked={item.checked}
              onChange={item.toggle}
              className="w-4 h-4 rounded border-slate-300 text-blue-700"
            />
          </label>
        ))}
      </div>

      {/* Account Security & Logout */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Account Security
          </h2>
        </div>

        <form onSubmit={handlePasswordSave} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold mb-1">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 6 characters"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            Update Password
          </button>
        </form>

        {securityNotice && (
          <p className="text-xs text-blue-700 dark:text-blue-400">{securityNotice}</p>
        )}

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <p className="text-xs text-slate-500">End current workspace session</p>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
};
