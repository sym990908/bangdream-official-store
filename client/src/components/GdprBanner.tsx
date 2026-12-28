import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function GdprBanner() {
  const { bootstrap, user, t, notify } = useStore();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!bootstrap?.site?.gdprEnabled) {
      setVisible(false);
      return;
    }
    const saved = localStorage.getItem('aglaia_gdpr_consent');
    if (!saved) setVisible(true);
  }, [bootstrap?.site?.gdprEnabled]);

  if (!visible) return null;

  const saveConsent = async (analytics: boolean, marketing: boolean) => {
    const payload = { essential: true, analytics, marketing, updatedAt: new Date().toISOString() };
    localStorage.setItem('aglaia_gdpr_consent', JSON.stringify(payload));
    setVisible(false);
    if (user) {
      try {
        await apiRequest('/api/auth/gdpr', { method: 'PUT', body: payload });
      } catch {}
    }
    notify('Privacy & Cookie preferences saved.', 'info');
  };

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 right-4 md:left-6 md:right-auto md:max-w-xl z-50 rounded-2xl bg-obsidian-900/95 backdrop-blur-md text-white p-4 shadow-2xl border border-slate-700">
      <div className="flex items-start gap-3">
        <Cookie className="w-6 h-6 text-sky-400 shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="text-sm font-bold flex items-center gap-1.5">
            {t('compliance.gdprTitle')}
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">{t('compliance.gdprDesc')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => saveConsent(true, true)}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white"
            >
              {t('compliance.acceptAll')}
            </button>
            <button
              type="button"
              onClick={() => saveConsent(false, false)}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200"
            >
              {t('compliance.essentialOnly')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
