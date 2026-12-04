'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCheck,
  ClipboardList,
  Flag,
  MessageSquare,
} from 'lucide-react';
import { AppNavView, NotificationCategory, NotificationItem } from '../../types/qatra';
import { EmptyState } from '../ui/CommonUI';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigate: (view: AppNavView) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
}) => {
  const [category, setCategory] = useState<'all' | NotificationCategory>('all');

  const filtered = useMemo(() => {
    if (category === 'all') return notifications;
    return notifications.filter((n) => n.category === category);
  }, [notifications, category]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const getIcon = (cat: NotificationCategory) => {
    switch (cat) {
      case 'assignment':
        return <ClipboardList className="w-4 h-4 text-blue-700 dark:text-blue-400" />;
      case 'followup':
        return <CalendarClock className="w-4 h-4 text-amber-700 dark:text-amber-400" />;
      case 'campaign':
        return <Flag className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />;
      case 'sync':
        return <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400" />;
      case 'message':
        return <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />;
    }
  };

  const catLabels: Array<{ key: 'all' | NotificationCategory; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'assignment', label: 'New Assignments' },
    { key: 'followup', label: 'Pending Follow-ups' },
    { key: 'campaign', label: 'Campaign Updates' },
    { key: 'sync', label: 'Sync Alerts' },
    { key: 'message', label: 'Supervisor Messages' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2744] dark:text-white">
            Notifications Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {unreadCount} unread alerts across assignments, follow-ups, sync, and supervisor messages
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap shrink-0"
          >
            <CheckCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Mark All Read</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit max-w-full overflow-x-auto">
        {catLabels.map((c) => {
          const active = category === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                active
                  ? 'bg-white dark:bg-slate-800 text-[#0F2744] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" />}
          title="No records found"
          description={
            notifications.length === 0
              ? 'No notifications at this time.'
              : 'No notifications in this category.'
          }
          actionLabel={notifications.length === 0 ? undefined : 'View All'}
          onAction={notifications.length === 0 ? undefined : () => setCategory('all')}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                item.read
                  ? 'bg-white dark:bg-slate-900'
                  : 'bg-blue-50/40 dark:bg-blue-950/20'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                  {getIcon(item.category)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </p>
                    {!item.read && (
                      <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.message}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {item.sender ? `${item.sender} · ` : ''}
                    {item.timestamp}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(item.id)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
                  >
                    Mark Read
                  </button>
                )}
                {item.actionView && (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(item.id);
                      onNavigate(item.actionView as AppNavView);
                    }}
                    className="rounded-lg bg-[#0F2744] hover:bg-blue-900 text-white px-3 py-1.5 text-xs font-semibold min-h-[36px]"
                  >
                    Open
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
