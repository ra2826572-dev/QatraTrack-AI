'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Globe,
  HeartPulse,
  Loader2,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { LanguageCode, ThemePreference, UserRole } from '../types/qatra';
import { TRANSLATIONS } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';

interface PostSignInProfilePageProps {
  email: string;
  role: UserRole;
  initialName?: string;
  initialPhone?: string;
  initialAvatar?: string;
  language: LanguageCode;
  theme: ThemePreference;
  onLanguageChange: (lang: LanguageCode) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onComplete: (username: string, phone: string, avatarUrl?: string) => void;
  onBackToSignIn: () => void;
}

const ROLE_LABELS: Record<UserRole, { en: string; ur: string }> = {
  worker: { en: 'Field Worker', ur: 'فیلڈ ورکر' },
  supervisor: { en: 'Area Supervisor', ur: 'ایریا سپروائزر' },
  admin: { en: 'Program Administrator', ur: 'پروگرام ایڈمنسٹریٹر' },
};

function defaultAvatarForRole(role: UserRole): string {
  if (role === 'admin') return '/images/avatar_admin_1796207952607.jpg';
  if (role === 'supervisor') return '/images/avatar_supervisor_1796207952070.jpg';
  return '/images/avatar_field_worker_1796207951547.jpg';
}

export const PostSignInProfilePage: React.FC<PostSignInProfilePageProps> = ({
  email,
  role,
  initialName = '',
  initialPhone = '',
  initialAvatar = '',
  language,
  theme,
  onLanguageChange,
  onThemeChange,
  onComplete,
  onBackToSignIn,
}) => {
  const t = TRANSLATIONS[language];
  const isUr = language === 'ur';
  const isDark = theme === 'dark';

  const [username, setUsername] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatar || defaultAvatarForRole(role));
  const [imgError, setImgError] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; phone?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
        setImgError(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = username.trim();
    const cleanPhone = phone.trim();
    const digitsOnly = cleanPhone.replace(/\D/g, '');
    const nextErrors: { username?: string; phone?: string } = {};

    if (cleanName.length < 2) {
      nextErrors.username = isUr
        ? 'کم از کم 2 حروف کا یوزر نام درج کریں۔'
        : 'Enter a valid username (at least 2 characters).';
    }

    if (digitsOnly.length < 7 || !/^[+\d\s()-]{7,20}$/.test(cleanPhone)) {
      nextErrors.phone = isUr
        ? 'درست فون نمبر درج کریں (کم از کم 7 ہندسے)۔'
        : 'Enter a valid phone number (at least 7 digits).';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    window.setTimeout(() => {
      setIsSubmitting(false);
      onComplete(cleanName, cleanPhone, avatarUrl);
    }, 250);
  };

  return (
    <div
      dir={isUr ? 'rtl' : 'ltr'}
      className="min-h-screen w-full bg-gradient-to-br from-[#EDF5FF] via-[#DCEBFF] to-[#C8E1FF] dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col justify-between p-3 sm:p-6 lg:p-8 text-slate-900 dark:text-slate-100"
    >
      {/* Top Bar Utilities */}
      <div className="w-full max-w-[1080px] mx-auto flex items-center justify-between gap-2 pb-3">
        <BrandLogo size="sm" />

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-blue-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-1 py-0.5 shadow-xs">
            <Globe className="w-3.5 h-3.5 text-[#1D70F1] ml-2 mr-1" />
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-2 py-1 text-xs font-semibold rounded-full transition-colors ${
                language === 'en'
                  ? 'bg-[#1D70F1] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('ur')}
              className={`px-2 py-1 text-xs font-semibold rounded-full transition-colors ${
                language === 'ur'
                  ? 'bg-[#1D70F1] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              اردو
            </button>
          </div>

          <button
            type="button"
            onClick={() => onThemeChange(isDark ? 'light' : 'dark')}
            aria-label="Switch colour theme"
            className="w-9 h-9 rounded-full border border-blue-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 text-[#082B59] dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 flex items-center justify-center shadow-xs transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Centered Profile Completion Frame */}
      <div className="w-full max-w-[1080px] mx-auto my-auto relative rounded-[28px] overflow-hidden shadow-[0_24px_60px_-15px_rgba(14,78,181,0.22)] border border-white/80 dark:border-slate-800 bg-gradient-to-br from-[#F4F9FF] via-[#E8F2FF] to-[#D4E6FF] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        {/* Decorative Blue Waves */}
        <svg
          className="pointer-events-none absolute top-0 right-0 w-[420px] h-[160px] opacity-80 dark:opacity-25"
          viewBox="0 0 480 180"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M120 0H480V140C370 110 260 65 120 0Z" fill="url(#profile-top-wave)" />
          <defs>
            <linearGradient
              id="profile-top-wave"
              x1="120"
              y1="0"
              x2="480"
              y2="140"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#1D70F1" stopOpacity="0.85" />
            </linearGradient>
          </defs>
        </svg>

        <svg
          className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-[120px]"
          viewBox="0 0 1080 140"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 42C210 -8 430 78 690 54C880 36 990 12 1080 28V140H0V42Z"
            fill="#2563EB"
            fillOpacity="0.24"
          />
          <path
            d="M0 64C230 16 460 98 760 68C930 51 1015 34 1080 46V140H0V64Z"
            fill="url(#profile-bottom-wave)"
          />
          <defs>
            <linearGradient
              id="profile-bottom-wave"
              x1="0"
              y1="70"
              x2="1080"
              y2="140"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#083680" />
              <stop offset="55%" stopColor="#0E4EB5" />
              <stop offset="100%" stopColor="#1D70F1" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-6 p-5 sm:p-10 lg:p-12">
          {/* Left Account Verification Info */}
          <section className="lg:col-span-5 space-y-5 text-center lg:text-start">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{isUr ? 'سائن ان کامیاب ہو گیا' : 'Sign In Verified'}</span>
            </div>

            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#082B59] dark:text-white leading-tight">
                {isUr ? 'اپنا پروفائل مکمل کریں' : 'Complete Your Profile'}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isUr
                  ? 'ڈیش بورڈ کھولنے سے پہلے براہ کرم اپنا یوزر نام اور موبائل فون نمبر درج کریں۔'
                  : 'Add your official username and contact phone number before opening the campaign dashboard.'}
              </p>
            </div>

            <div className="rounded-2xl bg-white/85 dark:bg-slate-900/85 border border-blue-100 dark:border-slate-800 p-4 space-y-2.5 text-start shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1D70F1]/12 text-[#0E4EB5] dark:text-sky-300 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isUr ? 'تصدیق شدہ اکاؤنٹ' : 'Authenticated Account'}
                  </p>
                  <p className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                    {email}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  {isUr ? 'کردار' : 'Assigned Role'}
                </span>
                <span className="font-semibold text-[#0E4EB5] dark:text-sky-400">
                  {isUr ? ROLE_LABELS[role].ur : ROLE_LABELS[role].en}
                </span>
              </div>
            </div>
          </section>

          {/* Right Username & Phone Card */}
          <section className="lg:col-span-7 flex justify-center">
            <div className="w-full max-w-[460px] rounded-[24px] bg-white dark:bg-slate-900 border border-blue-100/90 dark:border-slate-800 shadow-[0_18px_45px_-12px_rgba(15,39,68,0.18)] p-6 sm:p-8">
              <div className="text-center">
                <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#082B59] dark:text-white">
                  {isUr ? 'یوزر نام اور فون نمبر درج کریں' : 'Enter Username & Phone'}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {isUr
                    ? 'تفصیلات محفوظ کر کے ڈیش بورڈ پر جائیں'
                    : 'Save your details to open your QatraTrack AI dashboard'}
                </p>
              </div>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <HeartPulse className="w-5 h-5 text-[#1D70F1] shrink-0" />
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* Profile Image / Avatar Upload */}
                <div className="flex flex-col items-center justify-center pb-2">
                  <div className="relative group cursor-pointer">
                    <div className="w-20 h-20 rounded-full border-2 border-blue-200 dark:border-slate-700 overflow-hidden shadow-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      {avatarUrl && !imgError ? (
                        <img
                          src={avatarUrl}
                          alt="Profile Avatar"
                          onError={() => setImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-8 h-8 text-slate-400" />
                      )}
                    </div>
                    <label
                      htmlFor="profile-avatar-upload"
                      className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white cursor-pointer"
                    >
                      <Camera className="w-5 h-5 mb-0.5" />
                      <span className="text-[10px] font-semibold">{isUr ? 'تصویر' : 'Upload'}</span>
                    </label>
                  </div>
                  <input
                    id="profile-avatar-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                  <label
                    htmlFor="profile-avatar-upload"
                    className="mt-2 text-xs font-medium text-[#1D70F1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {isUr ? 'پروفائل تصویر اپ لوڈ کریں' : 'Upload Profile Picture'}
                  </label>
                </div>

                {/* Username */}
                <div>
                  <label
                    htmlFor="post-signin-username"
                    className="block text-xs font-semibold text-[#082B59] dark:text-slate-200 mb-1.5"
                  >
                    {isUr ? 'یوزر نام (پورا نام)' : 'Username'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="post-signin-username"
                      type="text"
                      autoFocus
                      autoComplete="name"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (errors.username) setErrors((p) => ({ ...p, username: undefined }));
                      }}
                      placeholder={isUr ? 'اپنا یوزر نام لکھیں' : 'Enter your username'}
                      aria-invalid={!!errors.username}
                      className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1D70F1] min-h-[48px] ${
                        errors.username
                          ? 'border-rose-600'
                          : 'border-blue-100 dark:border-slate-700'
                      }`}
                    />
                  </div>
                  {errors.username && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {errors.username}
                    </p>
                  )}
                </div>

                {/* Phone Number */}
                <div>
                  <label
                    htmlFor="post-signin-phone"
                    className="block text-xs font-semibold text-[#082B59] dark:text-slate-200 mb-1.5"
                  >
                    {isUr ? 'فون نمبر' : 'Phone Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="post-signin-phone"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
                      }}
                      placeholder={isUr ? 'مثال: 03001234567' : 'e.g. +92 300 1234567'}
                      aria-invalid={!!errors.phone}
                      className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1D70F1] min-h-[48px] ${
                        errors.phone
                          ? 'border-rose-600'
                          : 'border-blue-100 dark:border-slate-700'
                      }`}
                    />
                  </div>
                  {errors.phone && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {errors.phone}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-gradient-to-r from-[#1D70F1] to-[#0E56C9] hover:from-[#1662D9] hover:to-[#0A47AC] disabled:opacity-65 text-white py-3.5 px-4 text-sm font-semibold flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all min-h-[48px] cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isUr ? 'ڈیش بورڈ کھل رہا ہے…' : 'Opening Dashboard…'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isUr ? 'ڈیش بورڈ کھولیں' : 'Continue to Dashboard'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onBackToSignIn}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 py-2.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors min-h-[42px] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isUr ? 'سائن ان پر واپس جائیں' : 'Back to Sign In'}</span>
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>

      {/* Footer Note */}
      <p className="w-full max-w-[1080px] mx-auto pt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
        QatraTrack AI · {t.tagline}
      </p>
    </div>
  );
};
