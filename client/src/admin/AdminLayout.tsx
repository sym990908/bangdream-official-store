import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  ExternalLink,
  Gamepad2,
  Globe,
  Headphones,
  LayoutTemplate,
  LogOut,
  Megaphone,
  Package,
  Receipt,
  Shield,
  ShoppingBag,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

const ADMIN_NAV = [
  { to: '/admin', label: '数据看板', perm: 'dashboard:read', icon: BarChart3, exact: true },
  { to: '/admin/products', label: '商品管理', perm: 'products:manage', icon: Package },
  { to: '/admin/games', label: '游戏关联与沙盒', perm: 'games:manage', icon: Gamepad2 },
  { to: '/admin/orders', label: '订单管理', perm: 'orders:read', icon: ShoppingBag },
  { to: '/admin/finance', label: '支付与财务', perm: 'finance:read', icon: Receipt },
  { to: '/admin/marketing', label: '营销与CDK', perm: 'marketing:manage', icon: Megaphone },
  { to: '/admin/users', label: '用户与风控', perm: 'users:read', icon: Users },
  { to: '/admin/logistics', label: '物流管理', perm: 'logistics:manage', icon: Truck },
  { to: '/admin/decoration', label: '页面装修', perm: 'decoration:manage', icon: LayoutTemplate },
  { to: '/admin/tickets', label: '客服工单', perm: 'tickets:manage', icon: Headphones },
  { to: '/admin/compliance', label: '多语言与合规', perm: 'i18n:manage', icon: Globe },
  { to: '/admin/system', label: '权限与审计', perm: '*', icon: Shield },
];

const STAFF_DEMOS = [
  { label: '超级管理员 (全权限)', email: 'admin@bangdream-shop.com', pass: 'Admin@2026' },
  { label: '商城运营 (商品/营销/装修)', email: 'ops@bangdream-shop.com', pass: 'Ops@2026' },
  { label: '售后客服 (订单/补发/工单)', email: 'support@bangdream-shop.com', pass: 'Support@2026' },
  { label: '财务专员 (流水/对账/发票)', email: 'finance@bangdream-shop.com', pass: 'Finance@2026' },
];

export function AdminLayout() {
  const { user, setSession, logout, notify } = useStore();
  const location = useLocation();
  const [email, setEmail] = useState('admin@bangdream-shop.com');
  const [password, setPassword] = useState('Admin@2026');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const isStaff = user && user.role !== 'CUSTOMER';

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { account: email.trim(), password },
      });
      if (res.user.role === 'CUSTOMER') {
        setErr('该账号为普通玩家账号，无权进入 B 端运营管理后台');
        setBusy(false);
        return;
      }
      setSession(res.token, res.user);
      notify(`欢迎进入运营后台：${res.user.nickname} (${res.user.role})`, 'success');
    } catch (e: any) {
      setErr(e.message || '登录失败');
    } finally {
      setBusy(false);
    }
  };

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-obsidian-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-pink-200">
          <div className="bang-star-ribbon" />
          <div className="bg-obsidian-900 text-white p-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FF2E7E] flex items-center justify-center">
                <Zap className="w-5 h-5 fill-white text-white" />
              </div>
              <div>
                <h1 className="font-extrabold text-base">BanG Dream! 商城运营中台 (B端)</h1>
                <p className="text-xs text-pink-200/80">RBAC 角色鉴权 · 12大运营/客服/财务模块</p>
              </div>
            </div>
          </div>
          <form onSubmit={handleStaffLogin} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">管理员邮箱</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">登录密码</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            {err && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs px-3 py-2">{err}</div>}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] text-white text-sm font-bold"
            >
              {busy ? '验证中...' : '登录运营后台'}
            </button>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600">切换不同 RBAC 角色测试权限隔离：</div>
              {STAFF_DEMOS.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  onClick={() => { setEmail(d.email); setPassword(d.pass); setErr(''); }}
                  className="w-full text-left text-xs px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 flex justify-between"
                >
                  <span className="font-semibold text-slate-800">{d.label}</span>
                  <span className="text-slate-400 font-mono text-[10px]">{d.email}</span>
                </button>
              ))}
            </div>
            <Link to="/" className="block text-center text-xs font-semibold text-blue-600 hover:underline pt-1">
              ← 返回 C 端官方商城
            </Link>
          </form>
        </div>
      </div>
    );
  }

  const hasPerm = (p: string) => user.permissions.includes('*') || user.permissions.includes(p);

  return (
    <div className="min-h-screen flex bg-[#F8F9FB]">
      {/* Refined Light Enterprise Sidebar (Linear / Shopify Admin Style) */}
      <aside className="w-60 bg-white text-slate-600 flex flex-col shrink-0 border-r border-slate-200/80">
        <div className="bang-hairline" />
        <div className="p-4 border-b border-slate-200/70">
          <div className="flex items-center gap-2">
            <img src="/assets/official-logo-bd.png" alt="BanG Dream!" className="h-6 w-auto" />
            <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400">ADMIN</span>
          </div>
          <div className="mt-3 px-3 py-2 rounded-xl bg-[#F7F8FA] border border-slate-200/70 text-[11px]">
            <div className="font-bold text-slate-900 truncate">{user.nickname}</div>
            <div className="text-[#E11D64] font-mono text-[10px] font-semibold">ROLE: {user.role}</div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {ADMIN_NAV.map((item) => {
            const allowed = hasPerm(item.perm);
            const active = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to);
            const Icon = item.icon;
            if (!allowed) return null;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active ? 'bg-rose-50 text-[#E11D64]' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200/70 space-y-1.5 text-xs">
          <Link
            to="/"
            className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-900 hover:bg-[#E11D64] text-white font-semibold transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            预览 C 端商城
          </Link>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 font-semibold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            退出登录
          </button>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <div className="text-sm font-bold text-slate-800">
            {ADMIN_NAV.find((n) => (n.exact ? location.pathname === n.to : location.pathname.startsWith(n.to)))?.label || '运营管理后台'}
          </div>
          <div className="text-xs text-slate-500">
            国内站 + 海外站双区统一中台 · RBAC 安全审计已启用
          </div>
        </header>
        <main className="flex-1 p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
