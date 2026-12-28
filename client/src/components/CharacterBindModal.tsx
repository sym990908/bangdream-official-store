import React, { useState } from 'react';
import { CheckCircle2, Gamepad2, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

const DEMO_UIDS = [
  { gameId: 'game_garupa', serverId: 'cn-bili', uid: '10008888', label: '简中服 · CiRCLE工作人员_小灯推 (10008888)' },
  { gameId: 'game_garupa', serverId: 'cn-ios', uid: '10009999', label: '简中iOS · 花咲川吉他手_香澄 (10009999)' },
  { gameId: 'game_garupa', serverId: 'en-ww', uid: '80001001', label: '国际服 · Roselia_YukinaFan (80001001)' },
  { gameId: 'game_garupa', serverId: 'jp-main', uid: '90002002', label: '日服JP · アノン_TOKYO (90002002)' },
  { gameId: 'game_garupa', serverId: 'tw-main', uid: '70005678', label: '繁中服 · 祥子大小姐的鍵盤 (70005678)' },
];

export function CharacterBindModal() {
  const { bindModalOpen, setBindModalOpen, bootstrap, loc, user, setAuthModalOpen, refreshBindings, notify } = useStore();
  const games = bootstrap?.games || [];
  const [gameId, setGameId] = useState(games[0]?.id || 'game_garupa');
  const activeGame = games.find((g) => g.id === gameId) || games[0];
  const [serverId, setServerId] = useState(activeGame?.servers[0]?.id || 'cn-bili');
  const [uid, setUid] = useState('');
  const [verifiedChar, setVerifiedChar] = useState<any>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  if (!bindModalOpen) return null;

  const handleLookup = async (g = gameId, s = serverId, u = uid) => {
    if (!u.trim()) {
      setErr('请输入《少女乐团派对!》玩家 ID');
      return;
    }
    setChecking(true);
    setErr('');
    setVerifiedChar(null);
    try {
      const res = await apiRequest(`/api/game/lookup?gameId=${encodeURIComponent(g)}&serverId=${encodeURIComponent(s)}&uid=${encodeURIComponent(u.trim())}`);
      setVerifiedChar(res.character);
    } catch (e: any) {
      setErr(e.message || '未找到该玩家 ID');
    } finally {
      setChecking(false);
    }
  };

  const handleBind = async () => {
    if (!user) {
      setBindModalOpen(false);
      setAuthModalOpen(true);
      notify('请先登录商城账号后再绑定玩家 ID', 'info');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/user/bindings', {
        method: 'POST',
        body: { gameId, serverId, uid: uid.trim() },
      });
      await refreshBindings();
      notify(`已成功绑定邦邦账号：${verifiedChar?.character_name || uid}`, 'success');
      setBindModalOpen(false);
      setVerifiedChar(null);
      setUid('');
    } catch (e: any) {
      setErr(e.message || '绑定失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-pink-200 overflow-hidden">
        <div className="bang-star-ribbon" />
        <div className="flex items-center justify-between px-5 py-4 bg-obsidian-900 text-white">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-[#FF5C9D]" />
            <h3 className="font-bold text-base">绑定《BanG Dream!》玩家 ID（礼物箱直发校验）</h3>
          </div>
          <button onClick={() => setBindModalOpen(false)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">游戏版本</label>
              <select
                value={gameId}
                onChange={(e) => {
                  const nextG = games.find((x) => x.id === e.target.value);
                  setGameId(e.target.value);
                  if (nextG?.servers[0]) setServerId(nextG.servers[0].id);
                  setVerifiedChar(null);
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-[#FF2E7E] outline-none"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>{loc(g.name)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">所在区服</label>
              <select
                value={serverId}
                onChange={(e) => { setServerId(e.target.value); setVerifiedChar(null); }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-[#FF2E7E] outline-none"
              >
                {(activeGame?.servers || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">玩家 ID (游戏内个人名片 8 位数字)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={uid}
                onChange={(e) => { setUid(e.target.value); setVerifiedChar(null); }}
                placeholder="输入8位玩家 ID，如 10008888"
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:ring-2 focus:ring-[#FF2E7E] outline-none"
              />
              <button
                type="button"
                onClick={() => handleLookup()}
                disabled={checking}
                className="px-4 py-2 rounded-xl bg-obsidian-900 hover:bg-obsidian-800 text-white text-sm font-semibold flex items-center gap-1.5"
              >
                <Search className="w-4 h-4" />
                {checking ? '校验中...' : '校验ID'}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-pink-50/70 border border-pink-100 p-3">
            <div className="text-[11px] font-semibold text-slate-600 mb-2">《少女乐团派对!》沙盒演示玩家 ID（点击快速校验）：</div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_UIDS.map((d) => (
                <button
                  key={d.uid}
                  type="button"
                  onClick={() => {
                    setGameId(d.gameId);
                    setServerId(d.serverId);
                    setUid(d.uid);
                    handleLookup(d.gameId, d.serverId, d.uid);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-pink-200 hover:border-[#FF2E7E] hover:text-[#FF2E7E] text-slate-700 transition-colors"
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {err && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs px-3.5 py-2.5">{err}</div>}

          {verifiedChar && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
              <div>
                <div className="text-sm font-bold text-emerald-950">
                  {verifiedChar.character_name} <span className="text-xs font-medium text-emerald-700">Rank.{verifiedChar.level} · {verifiedChar.job_class}</span>
                </div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  {verifiedChar.server_name} · ID {verifiedChar.uid}（游戏服务端实时校验通过）
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBindModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50">
              取消
            </button>
            <button
              type="button"
              disabled={!verifiedChar || saving}
              onClick={handleBind}
              className="px-5 py-2 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] disabled:bg-slate-300 text-white text-sm font-bold transition-colors"
            >
              {saving ? '绑定中...' : '确认绑定并设为默认'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
