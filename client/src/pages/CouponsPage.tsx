import React, { useEffect, useState } from 'react';
import { CheckCircle2, Ticket } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function CouponsPage() {
  const { siteCode, user, setAuthModalOpen, loc, fmt, notify } = useStore();
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiRequest<{ coupons: any[] }>('/api/coupons', { siteCode })
      .then((r) => setCoupons(r.coupons || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [siteCode, user]);

  const claim = async (id: string) => {
    if (!user) {
      setAuthModalOpen(true);
      notify('请先登录再领取优惠券', 'info');
      return;
    }
    try {
      await apiRequest(`/api/coupons/${id}/claim`, { method: 'POST', siteCode });
      notify('优惠券领取成功，下单结算时可直接抵扣！', 'success');
      load();
    } catch (e: any) {
      notify(e.message || '领取失败', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="rounded-[28px] bg-[#FAFAFC] border border-slate-200/80 p-7 sm:p-9 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E11D64]">OFFICIAL PROMOTIONS</span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">BanG Dream! 官方商城领券中心</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
            当前站点：{siteCode === 'cn' ? '中国大陆站 (CNY 优惠券)' : 'Global Overseas Store (USD Coupons)'}
          </p>
        </div>
        <Ticket className="w-12 h-12 text-slate-300" />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => <div key={i} className="h-36 rounded-2xl bg-slate-200 animate-pulse" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {coupons.map((c) => {
            const pct = Math.min(100, Math.round((c.claimedCount / Math.max(1, c.totalQuota)) * 100));
            return (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden flex">
                <div className="w-32 sm:w-36 bg-gradient-to-br from-[#FF2E7E] to-[#9333EA] text-white p-4 flex flex-col items-center justify-center text-center shrink-0">
                  <div className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                    {c.discountType === 'FIXED' ? fmt(c.discountValue, c.currency) : `${100 - c.discountValue}%`}
                  </div>
                  <div className="text-[11px] opacity-85 mt-1">
                    {c.discountType === 'FIXED' ? `满 ${fmt(c.minSpendMinor, c.currency)} 可用` : `折扣 ${c.discountValue}% OFF`}
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">{loc(c.title)}</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      适用范围：{c.applicableTypes.join(', ')} · 券码 <span className="font-mono">{c.code}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">已抢 {pct}%</div>
                    </div>
                    {c.alreadyClaimed ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> 已领取
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => claim(c.id)}
                        className="px-4 py-1.5 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] text-white text-xs font-bold"
                      >
                        立即领取
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
