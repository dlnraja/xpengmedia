import React, { useState } from 'react';
import { useLocale } from '../context/LocaleContext';

const KEY = 'xm_safe_notice_dismissed';

/** Informational reminder: video is for passengers or when parked. Dismissed per session. */
export const SafeDrivingNotice: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { t } = useLocale();
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  return (
    <div role="note" className={`flex items-center gap-3 bg-amber-400 text-amber-950 ${compact ? 'px-3 py-1.5 text-sm' : 'rounded-2xl px-4 py-3 text-base'}`}>
      <span aria-hidden className="text-xl">
        {'\u26A0'}
      </span>
      <span className="flex-1 font-medium">{t('safeDrivingNotice')}</span>
      <button
        className="min-h-[44px] rounded-xl bg-amber-950/10 px-4 font-semibold"
        onClick={() => {
          setHidden(true);
          try {
            sessionStorage.setItem(KEY, '1');
          } catch {
            /* ignore */
          }
        }}
      >
        {t('gotIt')}
      </button>
    </div>
  );
};
