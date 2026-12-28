import React, { useState } from 'react';
import { Award, CheckCircle2, Gamepad2, Gift } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function RedeemPage() {
  const { user, bindings, defaultBinding, setAuthModalOpen, setBindModalOpen, loc, notify } = useStore();
  const [code, setCode] = useState('');
  const [selectedBindingId, setSelectedBindingId] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      notify('请先登录账号后再兑换 CDK', 'info');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await apiRequest('/api/cdk/redeem', {
        method: 'POST',
        body: { code: code.trim(), bindingId: selectedBindingId || defaultBinding?.id },
      });
      setResult(res);
      setCode('');
      notify('兑换码核销成功！奖励已直发至游戏角色邮箱', 'success');
    } catch (err: any) {
      notify(err.message || '兑换失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-card overflow-hidden">
        <div className="bg-obsidian-900 text-white p-6 sm:p-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold">
            <Award className="w-3.5 h-3.5" /> Official CDK Portal
          </div>
          <h1 className="text-2xl font-extrabold mt-3">BanG Dream! 礼包码 / 激活码 (CDK) 兑换中心</h1>
          <p className="text-xs sm:text-sm text-pink-100/85 mt-1">
            输入官方活动码或邦友赠送的星石月卡激活码，验证后即时直发至您的《少女乐团派对!》游戏礼物箱 ♪
          </p>
        </div>

        <form onSubmit={handleRedeem} className="p-6 sm:p-8 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Gamepad2 className="w-4 h-4 text-blue-600" /> 接收奖励的游戏角色
              </label>
              <button type="button" onClick={() => setBindModalOpen(true)} className="text-xs font-bold text-blue-600 hover:underline">
                绑定 / 切换角色
              </button>
            </div>
            {bindings.length > 0 ? (
              <select
                value={selectedBindingId || defaultBinding?.id || ''}
                onChange={(e) => setSelectedBindingId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                {bindings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.serverName} · {b.characterName} (UID {b.characterUid})
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">
                尚未绑定游戏角色，点击右上角【绑定 / 切换角色】即可秒速绑定。
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">输入兑换码 (CDK)</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="例如：BANGDREAM-2026-MYGO"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-base tracking-wider uppercase focus:ring-2 focus:ring-[#FF2E7E] outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>开业演示兑换码（点击填入）：</span>
              {['BANGDREAM-2026-MYGO', 'BANGDREAM-10TH-POPP', 'BANGDREAM-ROSE-LIVE'].map((demo) => (
                <button
                  key={demo}
                  type="button"
                  onClick={() => setCode(demo)}
                  className="px-2 py-0.5 rounded bg-pink-50 text-[#C41258] border border-pink-200 font-mono hover:bg-pink-100"
                >
                  {demo}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] text-white text-sm font-bold shadow-md flex items-center justify-center gap-2"
          >
            <Gift className="w-4 h-4" />
            {loading ? '核销并发放中...' : '立即兑换并直发游戏礼物箱'}
          </button>

          {result && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
              <div className="text-sm font-extrabold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                兑换成功：{result.title}
              </div>
              <div className="text-xs text-emerald-800">已直发至：{result.deliveredTo}</div>
              <div className="flex flex-wrap gap-2 pt-1">
                {(result.rewards || []).map((r: any, idx: number) => (
                  <span key={idx} className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-xs font-bold text-emerald-900">
                    {loc(r.itemName)} × {r.quantity}
                  </span>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
