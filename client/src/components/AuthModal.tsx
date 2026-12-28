import React, { useState } from 'react';
import { KeyRound, Lock, Mail, ShieldCheck, Smartphone, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { SliderCaptcha } from './SliderCaptcha';

const DEMO_ACCOUNTS = [
  { label: '成年邦邦玩家 (主测)', account: 'player@bangdream-shop.com', pass: 'Player@2026', badge: 'CN/Global' },
  { label: '未成年玩家 (防沉迷)', account: 'minor@bangdream-shop.com', pass: 'Minor@2026', badge: '限¥50/单' },
  { label: '超级管理员', account: 'admin@bangdream-shop.com', pass: 'Admin@2026', badge: 'ADMIN' },
  { label: '商城运营', account: 'ops@bangdream-shop.com', pass: 'Ops@2026', badge: 'OPS' },
  { label: '售后客服', account: 'support@bangdream-shop.com', pass: 'Support@2026', badge: 'SUPPORT' },
  { label: '财务专员', account: 'finance@bangdream-shop.com', pass: 'Finance@2026', badge: 'FINANCE' },
];

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, siteCode, bootstrap, setSession, notify } = useStore();
  const [mode, setMode] = useState<'password' | 'otp' | 'register'>('password');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sandboxOtpHint, setSandboxOtpHint] = useState('');
  const [captchaPass, setCaptchaPass] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  if (!authModalOpen) return null;

  const oauthProviders = bootstrap?.site?.oauthProviders || (siteCode === 'cn' ? ['wechat', 'qq'] : ['google', 'apple']);

  const handleSendOtp = async () => {
    if (!account.trim()) {
      setErr('请先输入手机号或邮箱');
      return;
    }
    setErr('');
    try {
      const res = await apiRequest('/api/auth/otp/send', {
        method: 'POST',
        body: { target: account.trim(), purpose: mode === 'register' ? 'REGISTER' : 'LOGIN' },
      });
      setSandboxOtpHint(res.sandboxCode || '');
      notify(`${res.message}（沙盒验证码：${res.sandboxCode}）`, 'success');
    } catch (e: any) {
      setErr(e.message || '发送失败');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      if (mode === 'register') {
        if (!captchaPass) {
          setErr('请先完成安全滑块拼图验证');
          setLoading(false);
          return;
        }
        const res = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: { account: account.trim(), password, nickname, otpCode: otpCode || undefined, captchaPassToken: captchaPass },
        });
        setSession(res.token, res.user);
        notify(`注册成功，欢迎 ${res.user.nickname}（已自动发放新人优惠券）`, 'success');
        setAuthModalOpen(false);
      } else {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: mode === 'otp' ? { account: account.trim(), otpCode } : { account: account.trim(), password },
        });
        setSession(res.token, res.user);
        notify(`欢迎回来，${res.user.nickname}`, 'success');
        setAuthModalOpen(false);
      }
    } catch (e: any) {
      setErr(e.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: string) => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiRequest(`/api/auth/oauth/${provider}`, { method: 'POST' });
      setSession(res.token, res.user);
      notify(`已通过 ${provider.toUpperCase()} 快捷授权登录`, 'success');
      setAuthModalOpen(false);
    } catch (e: any) {
      setErr(e.message || '第三方登录失败');
    } finally {
      setLoading(false);
    }
  };

  const oauthMeta: Record<string, { label: string; cls: string }> = {
    wechat: { label: '微信一键登录', cls: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
    qq: { label: 'QQ 快捷登录', cls: 'bg-sky-500 hover:bg-sky-600 text-white' },
    google: { label: 'Continue with Google', cls: 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300' },
    apple: { label: 'Continue with Apple', cls: 'bg-slate-950 hover:bg-slate-800 text-white' },
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto">
        <div className="bang-star-ribbon" />
        {/* Header */}
        <div className="px-6 py-4 bg-obsidian-900 text-white flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base">BanG Dream! 官方商城通行证</h3>
            <p className="text-xs text-pink-200/80 mt-0.5">
              {siteCode === 'cn' ? '中国大陆站 · 支持手机/邮箱/微信/QQ' : 'Global Store · Email / Google / Apple ID'}
            </p>
          </div>
          <button onClick={() => setAuthModalOpen(false)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold">
          {[
            { id: 'password', label: '密码登录' },
            { id: 'otp', label: '验证码登录' },
            { id: 'register', label: '注册新账号' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setMode(tab.id as any); setErr(''); }}
              className={`py-3 transition-colors border-b-2 ${
                mode === tab.id ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">手机号 / 邮箱</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="text"
                required
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder={siteCode === 'cn' ? '13800138000 或 player@bangdream-shop.com' : 'you@example.com or phone'}
                className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">昵称</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="设置商城显示昵称"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          )}

          {(mode === 'password' || mode === 'register') && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">登录密码</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入至少6位密码"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          )}

          {mode === 'otp' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">短信 / 邮箱验证码</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <input
                    type="text"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6位数字验证码"
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
                >
                  获取验证码
                </button>
              </div>
              {sandboxOtpHint && (
                <div className="mt-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 flex items-center justify-between">
                  <span>沙盒模拟短信/邮件码：<strong>{sandboxOtpHint}</strong></span>
                  <button type="button" onClick={() => setOtpCode(sandboxOtpHint)} className="underline font-semibold">一键填入</button>
                </div>
              )}
            </div>
          )}

          {mode === 'register' && (
            <SliderCaptcha compact onVerified={(tok) => setCaptchaPass(tok)} />
          )}

          {err && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs px-3 py-2">{err}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] text-white text-sm font-bold shadow-sm transition-colors"
          >
            {loading ? '处理中...' : mode === 'register' ? '注册并领取新人券' : '立即登录'}
          </button>

          {/* Region-Configured Third-Party OAuth */}
          <div className="pt-2">
            <div className="relative flex items-center justify-center my-2">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-white px-2.5 text-[11px] text-slate-400 shrink-0">
                {siteCode === 'cn' ? '国内第三方授权' : 'Global OAuth Sign-In'}
              </span>
              <div className="border-t border-slate-200 w-full" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {oauthProviders.map((p) => {
                const m = oauthMeta[p] || { label: p, cls: 'bg-slate-800 text-white' };
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleOAuth(p)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${m.cls}`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Demo Quick-Fill Helper for Review/Testing */}
          <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-2">
              <KeyRound className="w-3.5 h-3.5 text-blue-600" />
              快速体验演示账号（点击一键填充）
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.account}
                  type="button"
                  onClick={() => {
                    setMode('password');
                    setAccount(acc.account);
                    setPassword(acc.pass);
                    setErr('');
                  }}
                  className="text-left px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 transition-colors"
                >
                  <div className="text-[11px] font-bold text-slate-800 flex items-center justify-between">
                    <span>{acc.label}</span>
                    <span className="text-[9px] px-1 rounded bg-slate-100 text-slate-500">{acc.badge}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{acc.account}</div>
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-400 flex items-center gap-1 justify-center pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            登录即表示同意《用户协议》与《隐私保护政策》
          </p>
        </form>
      </div>
    </div>
  );
}
