import { LanguageCode } from '../types/qatra';

export interface TranslationBundle {
  tagline: string;
  welcomeBack: string;
  signInTitle: string;
  signInSubtitle: string;
  emailLabel: string;
  passwordLabel: string;
  rememberMe: string;
  forgotPassword: string;
  loginButton: string;
  nav: {
    home: string;
    dashboard: string;
    households: string;
    visits: string;
    children: string;
    followups: string;
    team: string;
    campaigns: string;
    analytics: string;
    reports: string;
    notifications: string;
    sync: string;
    settings: string;
    more: string;
    logout: string;
    users: string;
    roles: string;
    areas: string;
    logs: string;
  };
  workerStats: {
    todaysVisits: string;
    completedVisits: string;
    pendingVisits: string;
    revisitRequired: string;
  };
  actions: {
    recordNewVisit: string;
    addChildRecord: string;
    scheduleFollowUp: string;
    viewMyReports: string;
    addHousehold: string;
    syncNow: string;
    exportPdf: string;
    printReport: string;
  };
  status: {
    online: string;
    offline: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  en: {
    tagline: 'Smart Campaign. Organized Field Work.',
    welcomeBack: 'Field Operations Portal',
    signInTitle: 'Sign in to QatraTrack AI',
    signInSubtitle: 'Access digital household registers, campaign progress, and supervisory analytics.',
    emailLabel: 'Work Email',
    passwordLabel: 'Password',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    loginButton: 'Sign In',
    nav: {
      home: 'Home',
      dashboard: 'Dashboard',
      households: 'Households',
      visits: 'Field Visits',
      children: 'Child Records',
      followups: 'Follow-ups',
      team: 'Team Management',
      campaigns: 'Campaigns',
      analytics: 'Analytics',
      reports: 'Reports',
      notifications: 'Notifications',
      sync: 'Offline Sync',
      settings: 'Settings',
      more: 'More',
      logout: 'Logout',
      users: 'User Management',
      roles: 'Roles & Permissions',
      areas: 'Area Management',
      logs: 'System Activity Logs',
    },
    workerStats: {
      todaysVisits: "Today's Visits",
      completedVisits: 'Completed Visits',
      pendingVisits: 'Pending Visits',
      revisitRequired: 'Revisit Required',
    },
    actions: {
      recordNewVisit: 'Record New Visit',
      addChildRecord: 'Add Authorized Child Record',
      scheduleFollowUp: 'Schedule Follow-up',
      viewMyReports: 'View My Reports',
      addHousehold: 'Add Household',
      syncNow: 'Sync Now',
      exportPdf: 'Export PDF',
      printReport: 'Print',
    },
    status: {
      online: 'Online',
      offline: 'Offline Mode',
    },
  },
  ur: {
    tagline: 'منظم مہم۔ بہتر فیلڈ ورک۔',
    welcomeBack: 'فیلڈ آپریشنز پورٹل',
    signInTitle: 'قطرہ ٹریک اے آئی میں لاگ ان کریں',
    signInSubtitle: 'ڈیجیٹل گھرانوں کے رجسٹر، مہم کی پیش رفت اور نگرانی تک رسائی حاصل کریں۔',
    emailLabel: 'دفتری ای میل',
    passwordLabel: 'پاس ورڈ',
    rememberMe: 'مجھے یاد رکھیں',
    forgotPassword: 'پاس ورڈ بھول گئے؟',
    loginButton: 'لاگ ان کریں',
    nav: {
      home: 'ہوم',
      dashboard: 'ڈیش بورڈ',
      households: 'گھرانے',
      visits: 'فیلڈ وزٹ',
      children: 'بچوں کا ریکارڈ',
      followups: 'فالو اپ',
      team: 'ٹیم مینجمنٹ',
      campaigns: 'مہمات',
      analytics: 'تجزیات',
      reports: 'رپورٹس',
      notifications: 'اطلاعات',
      sync: 'آف لائن سنک',
      settings: 'ترتیبات',
      more: 'مزید',
      logout: 'لاگ آؤٹ',
      users: 'صارفین کا انتظام',
      roles: 'اختیارات اور کردار',
      areas: 'علاقوں کا انتظام',
      logs: 'سسٹم سرگرمی لاگز',
    },
    workerStats: {
      todaysVisits: 'آج کے دورے',
      completedVisits: 'مکمل دورے',
      pendingVisits: 'باقی دورے',
      revisitRequired: 'دوبارہ وزٹ درکار',
    },
    actions: {
      recordNewVisit: 'نیا وزٹ درج کریں',
      addChildRecord: 'بچے کا ریکارڈ شامل کریں',
      scheduleFollowUp: 'فالو اپ مقرر کریں',
      viewMyReports: 'میری رپورٹس دیکھیں',
      addHousehold: 'گھرانہ شامل کریں',
      syncNow: 'ابھی سنک کریں',
      exportPdf: 'پی ڈی ایف محفوظ کریں',
      printReport: 'پرنٹ کریں',
    },
    status: {
      online: 'آن لائن',
      offline: 'آف لائن موڈ',
    },
  },
};
