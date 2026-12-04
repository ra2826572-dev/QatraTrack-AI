'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronRight,
  CloudDownload,
  Eye,
  EyeOff,
  Globe,
  HeartPulse,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  TrendingUp,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { ASSET_PATHS } from '../data/mockData';
import {
  LanguageCode,
  ThemePreference,
  UserAccount,
  UserRole,
} from '../types/qatra';
import { TRANSLATIONS } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { ModalShell, PWAInstallButton } from './ui/CommonUI';
import { createDataRepository, isSupabaseConfigured } from '../services/dataService';

const authRepository = createDataRepository();

const POLIO_WORKER_HERO_IMG = '/images/polio_worker_hero_1796212306511.jpg';

interface LoginPageProps {
  existingUsers: UserAccount[];
  language: LanguageCode;
  theme: ThemePreference;
  onLanguageChange: (lang: LanguageCode) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onLogin: (
    role: UserRole,
    email: string,
    options?: { skipProfileStep?: boolean; user?: UserAccount }
  ) => void;
  onRegisterUser: (user: UserAccount) => void;
}

type AuthTab = 'signin' | 'signup' | 'done';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

const BUILTIN_ACCOUNTS: Record<string, { password: string; role: UserRole }> = {
  'worker@gmail.com': { password: 'game5911', role: 'worker' },
  'supervisor@gmail.com': { password: '5911game', role: 'supervisor' },
  'admin@gmail.com': { password: '59115911', role: 'admin' },
};

function scorePassword(password: string): number {
  let s = 0;
  if (password.length >= 8) s++;
  if (/[A-Z]/.test(password)) s++;
  if (/[0-9]/.test(password)) s++;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) s++;
  return s;
}

const TaglineSwoosh: React.FC = () => (
  <svg
    viewBox="0 0 240 12"
    className="w-48 h-2.5 mt-1 text-[#1D70F1]"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M4 8C56 2 142 2 236 7"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

export const LoginPage: React.FC<LoginPageProps> = ({
  existingUsers,
  language,
  theme,
  onLanguageChange,
  onThemeChange,
  onLogin,
  onRegisterUser,
}) => {
  const t = TRANSLATIONS[language];
  const [authTab, setAuthTab] = useState<AuthTab>('signin');

  // Sign in state (starts blank so email & password remain hidden)
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPass, setShowSignInPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [signInErrors, setSignInErrors] = useState<{ email?: string; password?: string }>({});
  const [isSignInBusy, setIsSignInBusy] = useState(false);

  // Sign up state
  const [fullName, setFullName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [signUpRole, setSignUpRole] = useState<UserRole>('worker');
  const [signUpArea, setSignUpArea] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignUpPass, setShowSignUpPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [signUpErrors, setSignUpErrors] = useState<{
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
    confirm?: string;
    terms?: string;
  }>({});
  const [isSignUpBusy, setIsSignUpBusy] = useState(false);
  const [createdAccount, setCreatedAccount] = useState<UserAccount | null>(null);

  // Local password registry for accounts created during this preview session
  const [sessionPasswords, setSessionPasswords] = useState<Record<string, string>>({});

  // Modals
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);
  const [showGoogleModal, setShowGoogleModal] = useState(false);

  const pwScore = useMemo(() => scorePassword(signUpPassword), [signUpPassword]);
  const strengthColors = ['bg-rose-600', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-600'];
  const strengthText = useMemo(() => {
    if (!signUpPassword) return '';
    const label = ['Too weak', 'Weak', 'Good', 'Strong'][Math.max(pwScore - 1, 0)];
    return pwScore < 3
      ? `${label} — add a number, capital letter, or symbol.`
      : `${label}.`;
  }, [signUpPassword, pwScore]);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = signInEmail.trim().toLowerCase();
    const errs: { email?: string; password?: string } = {};

    if (!EMAIL_RE.test(em)) {
      errs.email = 'Enter a valid email address.';
    }
    if (!signInPassword) {
      errs.password = 'Enter your password.';
    }
    setSignInErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setIsSignInBusy(true);
    try {
      let matchedRole: UserRole | null = null;

      if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
        const remoteResult = await authRepository.verifyAuthorizedSignIn(em, signInPassword);
        if (remoteResult !== null) {
          if (remoteResult.allowed && remoteResult.role) {
            matchedRole = remoteResult.role;
          } else {
            setIsSignInBusy(false);
            setSignInErrors({
              email: 'Not allowed: Unrecognized email or password.',
              password: 'Not allowed: Incorrect password for this account.',
            });
            return;
          }
        }
      }

      if (!matchedRole) {
        const builtinAccount = BUILTIN_ACCOUNTS[em];
        if (builtinAccount && builtinAccount.password === signInPassword) {
          matchedRole = builtinAccount.role;
        }
      }

      if (!matchedRole) {
        setIsSignInBusy(false);
        setSignInErrors({
          email: 'Not allowed: Unrecognized email or password.',
          password: 'Not allowed: Incorrect password for this account.',
        });
        return;
      }

      setIsSignInBusy(false);
      onLogin(matchedRole, em);
    } catch {
      setIsSignInBusy(false);
      setSignInErrors({
        email: 'Unable to verify credentials right now.',
      });
    }
  };

  const handleSignUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nameTrim = fullName.trim();
    const emailTrim = signUpEmail.trim().toLowerCase();
    const phoneTrim = phoneNumber.trim();
    const errs: typeof signUpErrors = {};

    if (nameTrim.length < 2) {
      errs.name = 'Enter your full name.';
    }
    if (!EMAIL_RE.test(emailTrim)) {
      errs.email = 'Enter a valid email address.';
    } else {
      // Check if email and password match strictly authorized accounts
      const expectedAccount = BUILTIN_ACCOUNTS[emailTrim];
      if (!expectedAccount || expectedAccount.password !== signUpPassword) {
        errs.email = 'Not allowed: Email or password is not authorized for registration.';
        errs.password = 'Not allowed: Unauthorized credentials.';
      }
    }
    if (phoneTrim.length < 7) {
      errs.phone = 'Enter a valid phone number.';
    }
    if (
      signUpPassword.length < 6 ||
      !BUILTIN_ACCOUNTS[emailTrim] ||
      BUILTIN_ACCOUNTS[emailTrim].password !== signUpPassword
    ) {
      errs.password = 'Not allowed: Invalid authorized password.';
    }
    if (!confirmPassword || confirmPassword !== signUpPassword) {
      errs.confirm = 'Passwords do not match.';
    }
    if (!acceptedTerms) {
      errs.terms = 'Accept the Terms & Conditions to continue.';
    }

    setSignUpErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setIsSignUpBusy(true);
    const expectedAccount = BUILTIN_ACCOUNTS[emailTrim];
    const assignedRole = expectedAccount ? expectedAccount.role : signUpRole;
    const assignedAreaVal = signUpArea.trim() || 'Unassigned';

    let createdUser: UserAccount = {
      id: `usr-${Date.now()}`,
      name: nameTrim,
      email: emailTrim,
      role: assignedRole,
      assignedArea: assignedAreaVal,
      phone: phoneTrim,
      avatarUrl:
        assignedRole === 'admin'
          ? ASSET_PATHS.avatarAdmin
          : assignedRole === 'supervisor'
          ? ASSET_PATHS.avatarSupervisor
          : ASSET_PATHS.avatarWorker,
      status: 'Active',
      lastActive: 'Just registered',
    };

    void (async () => {
      if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          createdUser = await authRepository.createUser(createdUser);
        } catch {
          // Keep local account if remote SQL functions aren't applied yet
        }
      }
      onRegisterUser(createdUser);
      setSessionPasswords((prev) => ({ ...prev, [emailTrim]: signUpPassword }));
      setIsSignUpBusy(false);
      onLogin(assignedRole, emailTrim, { skipProfileStep: true, user: createdUser });
    })();
  };

  const isDark = theme === 'dark';

  return (
    <div
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      className="min-h-screen w-full bg-gradient-to-br from-[#EDF5FF] via-[#DCEBFF] to-[#C8E1FF] dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col justify-between p-3 sm:p-6 lg:p-8 text-slate-900 dark:text-slate-100"
    >
      {/* Top Bar Utilities */}
      <div className="w-full max-w-[1080px] mx-auto flex items-center justify-between gap-2 pb-3">
        <div className="sm:hidden">
          <BrandLogo size="sm" />
        </div>
        <div className="hidden sm:block" />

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

          <div className="hidden sm:block">
            <PWAInstallButton compact />
          </div>
        </div>
      </div>

      {/* Main Centered Healthcare Wave Auth Frame */}
      <div className="w-full max-w-[1080px] mx-auto my-auto relative rounded-[28px] overflow-hidden shadow-[0_24px_60px_-15px_rgba(14,78,181,0.22)] border border-white/80 dark:border-slate-800 bg-gradient-to-br from-[#F4F9FF] via-[#E8F2FF] to-[#D4E6FF] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        {/* Decorative Top-Right & Bottom Blue Curves */}
        <svg
          className="pointer-events-none absolute top-0 right-0 w-[480px] h-[180px] opacity-80 dark:opacity-25"
          viewBox="0 0 480 180"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M120 0H480V140C370 110 260 65 120 0Z"
            fill="url(#top-wave-grad)"
          />
          <defs>
            <linearGradient id="top-wave-grad" x1="120" y1="0" x2="480" y2="140" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#1D70F1" stopOpacity="0.85" />
            </linearGradient>
          </defs>
        </svg>

        <svg
          className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-[140px]"
          viewBox="0 0 1080 140"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 42C210 -8 430 78 690 54C880 36 990 12 1080 28V140H0V42Z"
            fill="#2563EB"
            fillOpacity="0.28"
          />
          <path
            d="M0 64C230 16 460 98 760 68C930 51 1015 34 1080 46V140H0V64Z"
            fill="url(#bottom-wave-grad)"
          />
          <defs>
            <linearGradient id="bottom-wave-grad" x1="0" y1="70" x2="1080" y2="140" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#083680" />
              <stop offset="55%" stopColor="#0E4EB5" />
              <stop offset="100%" stopColor="#1D70F1" />
            </linearGradient>
          </defs>
        </svg>

        {/* SIGN IN SCREEN */}
        {authTab === 'signin' && (
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Side Seamless Editorial Hero Panel */}
            <section className="lg:col-span-6 relative min-h-[440px] sm:min-h-[520px] lg:min-h-[640px] overflow-hidden flex flex-col justify-between bg-[#DCEBFF]">
              <img
                src={POLIO_WORKER_HERO_IMG}
                alt="QatraTrack AI - Polio Free Pakistan field worker vaccinating a child"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-[center_32%] block select-none"
              />

              {/* Subtle Top Scrim for Crisp Typography Over Sky */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#F4F9FF]/95 via-[#EBF3FF]/80 to-transparent dark:from-slate-950/90 dark:via-slate-900/75 dark:to-transparent"
                aria-hidden="true"
              />

              {/* Top Brand & Campaign Headline */}
              <div className="relative z-10 px-6 pt-6 sm:px-8 sm:pt-8">
                <BrandLogo
                  size="lg"
                  showTagline
                  tagline={t.tagline}
                />
                <TaglineSwoosh />

                <div className="mt-4 sm:mt-5">
                  <h2 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#082B59] dark:text-white leading-tight">
                    Polio Free Pakistan
                  </h2>
                  <p className="mt-0.5 text-sm sm:text-[15px] italic font-medium text-[#0E4EB5] dark:text-sky-300">
                    Together for a Healthier Tomorrow
                  </p>
                  <div className="mt-1.5 h-[3px] w-28 rounded-full bg-gradient-to-r from-[#1D70F1] to-[#60A5FA]" />
                </div>
              </div>

              {/* Bottom Curved Navy Trust Bar */}
              <div className="relative z-10 mt-auto pt-12">
                <svg
                  className="pointer-events-none block w-full h-8 -mb-px"
                  viewBox="0 0 600 32"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M0 18C145 0 385 28 600 8V32H0V18Z"
                    fill="#083270"
                  />
                  <path
                    d="M0 18C145 0 385 28 600 8"
                    stroke="#38BDF8"
                    strokeWidth="2"
                  />
                </svg>

                <div className="bg-gradient-to-r from-[#06295E] via-[#083270] to-[#0C469C] px-4 sm:px-6 pb-5 pt-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-white">
                    <div className="flex flex-col items-center gap-1.5 px-1">
                      <div className="w-8 h-8 rounded-full bg-white/12 border border-white/15 flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4 text-sky-300" />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight text-blue-50">
                        Safe &amp; Secure Data
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 px-1">
                      <div className="w-8 h-8 rounded-full bg-white/12 border border-white/15 flex items-center justify-center">
                        <BarChart3 className="w-4 h-4 text-sky-300" />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight text-blue-50">
                        Real-Time Reports
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 px-1">
                      <div className="w-8 h-8 rounded-full bg-white/12 border border-white/15 flex items-center justify-center">
                        <CloudDownload className="w-4 h-4 text-sky-300" />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight text-blue-50">
                        Offline Support
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 px-1">
                      <div className="w-8 h-8 rounded-full bg-white/12 border border-white/15 flex items-center justify-center">
                        <Users className="w-4 h-4 text-sky-300" />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight text-blue-50">
                        Better Health for All
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Floating White Sign-In Card */}
            <section className="lg:col-span-6 p-4 sm:p-8 lg:p-10 flex items-center justify-center">
              <div className="w-full max-w-[440px] rounded-[24px] bg-white dark:bg-slate-900 border border-blue-100/90 dark:border-slate-800 shadow-[0_18px_45px_-12px_rgba(15,39,68,0.16)] p-6 sm:p-8">
                <div className="text-center">
                  <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#082B59] dark:text-white">
                    Welcome Back!
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Sign in to your QatraTrack AI account
                  </p>
                </div>

                {/* Heartbeat Divider */}
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <HeartPulse className="w-5 h-5 text-[#1D70F1] shrink-0" />
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <form onSubmit={handleSignInSubmit} noValidate className="space-y-4">
                  {/* Email Input */}
                  <div>
                    <label htmlFor="i-email" className="sr-only">
                      {t.emailLabel}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="i-email"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        value={signInEmail}
                        onChange={(e) => {
                          setSignInEmail(e.target.value);
                          if (signInErrors.email) setSignInErrors((p) => ({ ...p, email: undefined }));
                        }}
                        placeholder="Email Address"
                        aria-invalid={!!signInErrors.email}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1D70F1] min-h-[48px] ${
                          signInErrors.email
                            ? 'border-rose-600'
                            : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                    </div>
                    {signInErrors.email && (
                      <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                        {signInErrors.email}
                      </p>
                    )}
                  </div>

                  {/* Password Input */}
                  <div>
                    <label htmlFor="i-pass" className="sr-only">
                      {t.passwordLabel}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="i-pass"
                        type={showSignInPass ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={signInPassword}
                        onChange={(e) => {
                          setSignInPassword(e.target.value);
                          if (signInErrors.password)
                            setSignInErrors((p) => ({ ...p, password: undefined }));
                        }}
                        placeholder="Password"
                        aria-invalid={!!signInErrors.password}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-11 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1D70F1] min-h-[48px] ${
                          signInErrors.password
                            ? 'border-rose-600'
                            : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignInPass((p) => !p)}
                        aria-label={showSignInPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#082B59] dark:hover:text-white rounded-lg"
                      >
                        {showSignInPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {signInErrors.password && (
                      <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                        {signInErrors.password}
                      </p>
                    )}
                  </div>

                  {/* Remember Me & Forgot Password */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 accent-[#1D70F1]"
                      />
                      <span>{t.rememberMe}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(signInEmail);
                        setResetSent(false);
                        setShowForgotModal(true);
                      }}
                      className="text-xs font-semibold text-[#1D70F1] dark:text-sky-400 hover:underline"
                    >
                      {t.forgotPassword}
                    </button>
                  </div>

                  {/* Sign In Button */}
                  <button
                    type="submit"
                    disabled={isSignInBusy}
                    className="w-full rounded-xl bg-gradient-to-r from-[#1D70F1] to-[#0E56C9] hover:from-[#1662D9] hover:to-[#0A47AC] disabled:opacity-65 text-white py-3.5 px-4 text-sm font-semibold flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all min-h-[48px] cursor-pointer"
                  >
                    {isSignInBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Please wait…</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>Sign In</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Or Divider */}
                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span className="text-xs font-medium text-slate-500">or</span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                {/* Continue with Google Button */}
                <button
                  type="button"
                  onClick={() => setShowGoogleModal(true)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 py-3 px-4 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors min-h-[46px] cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <p className="mt-5 text-center text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setAuthTab('signup')}
                    className="inline-flex items-center font-semibold text-[#1D70F1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    <span>Sign Up</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </button>
                </p>
              </div>
            </section>
          </div>
        )}

        {/* SIGN UP SCREEN */}
        {authTab === 'signup' && (
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Benefits & Children Silhouette Hero */}
            <section className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
              <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
                <BrandLogo
                  size="lg"
                  showTagline
                  tagline={t.tagline}
                />
                <TaglineSwoosh />
              </div>

              {/* 3 Core Value Pillars */}
              <div className="my-auto grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-5 py-2">
                <div className="flex flex-col items-center lg:items-start text-center lg:text-left gap-1.5">
                  <div className="w-11 h-11 rounded-2xl bg-[#1D70F1]/12 dark:bg-sky-500/15 text-[#0E4EB5] dark:text-sky-300 flex items-center justify-center">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#082B59] dark:text-white leading-tight">
                    Secure Your Data
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-[26ch]">
                    Role-based household records and verified field logs.
                  </p>
                </div>

                <div className="flex flex-col items-center lg:items-start text-center lg:text-left gap-1.5">
                  <div className="w-11 h-11 rounded-2xl bg-[#1D70F1]/12 dark:bg-sky-500/15 text-[#0E4EB5] dark:text-sky-300 flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#082B59] dark:text-white leading-tight">
                    Collaborate as a Team
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-[26ch]">
                    Coordinate field workers, supervisors, and sector leads.
                  </p>
                </div>

                <div className="flex flex-col items-center lg:items-start text-center lg:text-left gap-1.5">
                  <div className="w-11 h-11 rounded-2xl bg-[#1D70F1]/12 dark:bg-sky-500/15 text-[#0E4EB5] dark:text-sky-300 flex items-center justify-center">
                    <TrendingUp className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#082B59] dark:text-white leading-tight">
                    Track Progress in Real-Time
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-[26ch]">
                    Monitor vaccination coverage and pending revisits daily.
                  </p>
                </div>
              </div>

              {/* Subtle Happy Children Silhouette Graphic */}
              <div className="hidden lg:block pt-2" aria-hidden="true">
                <svg viewBox="0 0 320 96" className="w-full max-w-[290px] h-20 text-[#3B82F6]/35 dark:text-sky-400/20" fill="currentColor">
                  <circle cx="52" cy="36" r="8" />
                  <path d="M40 52c0-6 5-10 12-10s12 4 12 10v32H40V52z" />
                  <path d="M36 30l8 16M68 30l-8 16" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                  <circle cx="116" cy="24" r="9.5" />
                  <path d="M101 44c0-7 6-12 15-12s15 5 15 12v40h-30V44z" />
                  <path d="M96 18l10 18M136 18l-10 18" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" />
                  <circle cx="182" cy="34" r="8" />
                  <path d="M170 50c0-6 5-10 12-10s12 4 12 10v34h-24V50z" />
                  <path d="M167 28l8 16M197 28l-8 16" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                  <circle cx="242" cy="40" r="7" />
                  <path d="M232 54c0-5 4-9 10-9s10 4 10 9v30h-20V54z" />
                </svg>
              </div>
            </section>

            {/* Right Floating White Sign-Up Card */}
            <section className="lg:col-span-7 p-4 sm:p-8 lg:p-10 flex items-center justify-center">
              <div className="w-full max-w-[490px] rounded-[24px] bg-white dark:bg-slate-900 border border-blue-100/90 dark:border-slate-800 shadow-[0_18px_45px_-12px_rgba(15,39,68,0.16)] p-6 sm:p-8">
                <div className="text-center mb-5">
                  <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#082B59] dark:text-white">
                    Create Your Account
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Join QatraTrack AI and be part of a healthier Pakistan
                  </p>
                </div>

                <form onSubmit={handleSignUpSubmit} noValidate className="space-y-3.5">
                  {/* Full Name */}
                  <div>
                    <label htmlFor="u-name" className="sr-only">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="u-name"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (signUpErrors.name) setSignUpErrors((p) => ({ ...p, name: undefined }));
                        }}
                        placeholder="Full Name"
                        aria-invalid={!!signUpErrors.name}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1] ${
                          signUpErrors.name ? 'border-rose-600' : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                    </div>
                    {signUpErrors.name && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {signUpErrors.name}
                      </p>
                    )}
                  </div>

                  {/* Email Address */}
                  <div>
                    <label htmlFor="u-email" className="sr-only">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="u-email"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        value={signUpEmail}
                        onChange={(e) => {
                          setSignUpEmail(e.target.value);
                          if (signUpErrors.email) setSignUpErrors((p) => ({ ...p, email: undefined }));
                        }}
                        placeholder="Email Address"
                        aria-invalid={!!signUpErrors.email}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1] ${
                          signUpErrors.email ? 'border-rose-600' : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                    </div>
                    {signUpErrors.email && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {signUpErrors.email}
                      </p>
                    )}
                  </div>

                  {/* Phone Number */}
                  <div>
                    <label htmlFor="u-phone" className="sr-only">
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="u-phone"
                        type="tel"
                        autoComplete="tel"
                        value={phoneNumber}
                        onChange={(e) => {
                          setPhoneNumber(e.target.value);
                          if (signUpErrors.phone) setSignUpErrors((p) => ({ ...p, phone: undefined }));
                        }}
                        placeholder="Phone Number"
                        aria-invalid={!!signUpErrors.phone}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1] ${
                          signUpErrors.phone ? 'border-rose-600' : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                    </div>
                    {signUpErrors.phone && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {signUpErrors.phone}
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  <div>
                    <label htmlFor="u-pass" className="sr-only">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="u-pass"
                        type={showSignUpPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={signUpPassword}
                        onChange={(e) => {
                          setSignUpPassword(e.target.value);
                          if (signUpErrors.password)
                            setSignUpErrors((p) => ({ ...p, password: undefined }));
                        }}
                        placeholder="Password"
                        aria-invalid={!!signUpErrors.password}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-11 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1] ${
                          signUpErrors.password
                            ? 'border-rose-600'
                            : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignUpPass((p) => !p)}
                        aria-label={showSignUpPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#082B59] dark:hover:text-white"
                      >
                        {showSignUpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {signUpPassword && (
                      <>
                        <div className="flex gap-1.5 mt-2" aria-hidden="true">
                          {[0, 1, 2, 3].map((idx) => (
                            <span
                              key={idx}
                              className={`flex-1 h-1.5 rounded-full transition-colors ${
                                idx < pwScore
                                  ? strengthColors[Math.max(pwScore - 1, 0)]
                                  : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {strengthText}
                        </p>
                      </>
                    )}
                    {signUpErrors.password && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {signUpErrors.password}
                      </p>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div>
                    <label htmlFor="u-conf" className="sr-only">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="u-conf"
                        type={showConfirmPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (signUpErrors.confirm)
                            setSignUpErrors((p) => ({ ...p, confirm: undefined }));
                        }}
                        placeholder="Confirm Password"
                        aria-invalid={!!signUpErrors.confirm}
                        className={`w-full rounded-xl border bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-11 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1] ${
                          signUpErrors.confirm
                            ? 'border-rose-600'
                            : 'border-blue-100 dark:border-slate-700'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPass((p) => !p)}
                        aria-label={showConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#082B59] dark:hover:text-white"
                      >
                        {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {signUpErrors.confirm && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {signUpErrors.confirm}
                      </p>
                    )}
                  </div>

                  {/* Select Role & Assigned Sector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <label htmlFor="u-role" className="sr-only">
                        Select Role
                      </label>
                      <Users className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id="u-role"
                        value={signUpRole}
                        onChange={(e) => setSignUpRole(e.target.value as UserRole)}
                        className="w-full rounded-xl border border-blue-100 dark:border-slate-700 bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-slate-900 dark:text-white min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1]"
                      >
                        <option value="worker">Field Worker</option>
                        <option value="supervisor">Area Supervisor</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </div>
                    <div className="relative">
                      <label htmlFor="u-area" className="sr-only">
                        Assigned Sector
                      </label>
                      <MapPin className="w-4 h-4 text-[#082B59]/70 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="u-area"
                        type="text"
                        value={signUpArea}
                        onChange={(e) => setSignUpArea(e.target.value)}
                        placeholder="Assigned Area (Optional)"
                        className="w-full rounded-xl border border-blue-100 dark:border-slate-700 bg-[#F4F8FF] dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 min-h-[45px] focus:outline-none focus:ring-2 focus:ring-[#1D70F1]"
                      />
                    </div>
                  </div>

                  {/* Terms Checkbox */}
                  <div>
                    <label className="inline-flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          if (signUpErrors.terms)
                            setSignUpErrors((p) => ({ ...p, terms: undefined }));
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#1D70F1]"
                      />
                      <span>
                        I agree to the{' '}
                        <button
                          type="button"
                          onClick={() => setLegalModal('terms')}
                          className="font-semibold text-[#1D70F1] dark:text-sky-400 hover:underline"
                        >
                          Terms &amp; Conditions
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={() => setLegalModal('privacy')}
                          className="font-semibold text-[#1D70F1] dark:text-sky-400 hover:underline"
                        >
                          Privacy Policy
                        </button>
                      </span>
                    </label>
                    {signUpErrors.terms && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {signUpErrors.terms}
                      </p>
                    )}
                  </div>

                  {/* Create Account Button */}
                  <button
                    type="submit"
                    disabled={isSignUpBusy}
                    className="w-full rounded-xl bg-gradient-to-r from-[#1D70F1] to-[#0E56C9] hover:from-[#1662D9] hover:to-[#0A47AC] disabled:opacity-65 text-white py-3.5 px-4 text-sm font-semibold flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all min-h-[48px] cursor-pointer"
                  >
                    {isSignUpBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Please wait…</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>Create Account</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Or Divider */}
                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span className="text-xs font-medium text-slate-500">or</span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <p className="text-center text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setAuthTab('signin')}
                    className="inline-flex items-center font-semibold text-[#1D70F1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    <span>Sign In</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </button>
                </p>
              </div>
            </section>
          </div>
        )}

        {/* ACCOUNT CREATED CONFIRMATION */}
        {authTab === 'done' && createdAccount && (
          <div className="relative z-10 p-6 sm:p-12 flex items-center justify-center">
            <section
              className="w-full max-w-[440px] rounded-[24px] bg-white dark:bg-slate-900 border border-blue-100 dark:border-slate-800 shadow-xl p-8 text-center space-y-4"
              aria-live="polite"
            >
              <div className="mx-auto w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-[#082B59] dark:text-white">
                  Account created
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Welcome, {createdAccount.name.split(' ')[0]}. Your {createdAccount.role} workspace for{' '}
                  <span className="font-semibold">{createdAccount.assignedArea}</span> is ready.
                </p>
              </div>
              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  onClick={() => onLogin(createdAccount.role, createdAccount.email)}
                  className="w-full rounded-xl bg-gradient-to-r from-[#1D70F1] to-[#0E56C9] hover:from-[#1662D9] hover:to-[#0A47AC] text-white py-3 px-4 text-sm font-semibold min-h-[46px] cursor-pointer"
                >
                  Enter Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('signin')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-3 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[46px] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Footer Note */}
      <p className="w-full max-w-[1080px] mx-auto pt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
        QatraTrack AI · Digital Polio Campaign &amp; Field Worker Management
      </p>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <ModalShell
          title="Reset Workspace Password"
          subtitle="Password recovery request"
          onClose={() => setShowForgotModal(false)}
          maxWidth="max-w-md"
        >
          {resetSent ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Recovery Notice Logged (Preview)</p>
                  <p className="mt-1 text-xs">
                    When backend authentication is connected, a password reset link will be sent to{' '}
                    <span className="font-mono">{resetEmail}</span>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="w-full rounded-xl bg-[#0E4EB5] text-white py-2.5 text-sm font-semibold"
              >
                Return to Sign In
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (EMAIL_RE.test(resetEmail.trim())) setResetSent(true);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold mb-1.5">Registered Email</label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0E4EB5] text-white px-4 py-2 text-xs font-semibold"
                >
                  Send Recovery Link
                </button>
              </div>
            </form>
          )}
        </ModalShell>
      )}

      {/* Google Sign-In Preview Notice Modal */}
      {showGoogleModal && (
        <ModalShell
          title="Google Sign-In"
          subtitle="Authentication integration notice"
          onClose={() => setShowGoogleModal(false)}
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              Google Sign-In is ready for OAuth configuration when connecting a live authentication provider. In this frontend preview, please sign in using your workspace email and password or create a new account.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="rounded-xl bg-[#0E4EB5] text-white px-4 py-2 text-xs font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Terms / Privacy Modal */}
      {legalModal && (
        <ModalShell
          title={legalModal === 'terms' ? 'Campaign Terms of Use' : 'Field Data Privacy Policy'}
          subtitle="QatraTrack AI Public Health Workspace"
          onClose={() => setLegalModal(null)}
          maxWidth="max-w-md"
        >
          <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {legalModal === 'terms' ? (
              <>
                <p>
                  Authorized field workers, supervisors, and program administrators agree to record accurate household immunization visits in accordance with district polio campaign guidelines.
                </p>
                <p>
                  Role-based permissions restrict access to assigned Union Council sectors and supervisory reports.
                </p>
              </>
            ) : (
              <>
                <p>
                  Household and child immunization entries are collected solely for public health vaccination coverage tracking and follow-up scheduling.
                </p>
                <p>
                  In this frontend preview build, entries remain in local browser memory only.
                </p>
              </>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-xl bg-[#0E4EB5] text-white px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
