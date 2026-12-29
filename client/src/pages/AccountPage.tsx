import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Gamepad2,
  Headphones,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { PaymentSandboxModal } from '../components/PaymentSandboxModal';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING_PAYMENT: { label: '待支付', cls: 'bg-amber-100 text-amber-800' },
  PAID: { label: '已支付·待发货', cls: 'bg-blue-100 text-blue-800' },
  FULFILLING: { label: '游戏直发中', cls: 'bg-sky-100 text-sky-800' },
  SHIPPED: { label: '已发货·运输中', cls: 'bg-indigo-100 text-indigo-800' },
  COMPLETED: { label: '已完成', cls: 'bg-emerald-100 text-emerald-800' },
  CANCELLED: { label: '已取消', cls: 'bg-slate-200 text-slate-600' },
  REFUNDING: { label: '退款审核中', cls: 'bg-orange-100 text-orange-800' },
  REFUNDED: { label: '已退款', cls: 'bg-rose-100 text-rose-800' },
  FULFILLMENT_FAILED: { label: '发货异常(可补发)', cls: 'bg-rose-100 text-rose-700' },
};

export function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    siteCode,
    bindings,
    setAuthModalOpen,
    setBindModalOpen,
    refreshBindings,
    refreshAuth,
    logout,
    loc,
    fmt,
    notify,
  } = useStore();

  const tab = searchParams.get('tab') || 'orders';
  const [orders, setOrders] = useState<any[]>([]);
  const [mails, setMails] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [activePayment, setActivePayment] = useState<any>(null);
  const [trackingOrder, setTrackingOrder] = useState<any>(null);
  const [ticketReplyMap, setTicketReplyMap] = useState<Record<string, string>>({});
  const [rnName, setRnName] = useState('');
  const [rnId, setRnId] = useState('');
  const [nickEdit, setNickEdit] = useState('');
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [showAddAddr, setShowAddAddr] = useState(false);
  const [addrForm, setAddrForm] = useState({
    recipientName: '',
    phone: '',
    countryCode: 'CN',
    countryName: '中国大陆',
    stateProvince: '',
    city: '',
    district: '',
    addressLine1: '',
    postalCode: '',
  });

  const loadTabData = async () => {
    if (!user) return;
    if (tab === 'orders') {
      const r = await apiRequest('/api/orders', { siteCode });
      setOrders(r.orders || []);
    } else if (tab === 'bindings') {
      await refreshBindings();
      const m = await apiRequest('/api/user/mailbox', { siteCode });
      setMails(m.mails || []);
    } else if (tab === 'coupons') {
      const c = await apiRequest('/api/user/coupons', { siteCode });
      setCoupons(c.coupons || []);
    } else if (tab === 'addresses') {
      const a = await apiRequest('/api/addresses', { siteCode });
      setAddresses(a.addresses || []);
    } else if (tab === 'tickets') {
      const t = await apiRequest('/api/tickets', { siteCode });
      setTickets(t.tickets || []);
    }
  };

  useEffect(() => {
    loadTabData();
  }, [tab, user, siteCode]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-lg font-bold text-slate-900">请先登录以访问个人中心</h2>
        <button type="button" onClick={() => setAuthModalOpen(true)} className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold">
          立即登录 / 注册
        </button>
      </div>
    );
  }

  const handlePayNow = async (ord: any) => {
    try {
      const pay = await apiRequest('/api/payments/create', {
        method: 'POST',
        siteCode: ord.siteCode,
        body: { orderNo: ord.orderNo, channel: ord.paymentChannel },
      });
      setActivePayment(pay);
    } catch (e: any) {
      notify(e.message || '发起支付失败', 'error');
    }
  };

  const handleCancelOrder = async (orderNo: string) => {
    try {
      await apiRequest(`/api/orders/${orderNo}/cancel`, { method: 'POST' });
      notify('订单已取消，库存与优惠券已退回', 'info');
      loadTabData();
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  const handleRefund = async (orderNo: string) => {
    const reason = window.prompt('请输入退款/售后原因：', '不想要了 / 发货异常申请退款');
    if (!reason) return;
    try {
      await apiRequest(`/api/orders/${orderNo}/refund`, { method: 'POST', body: { reason } });
      notify('退款申请已提交，客服/财务审核后将原路退回', 'success');
      loadTabData();
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  const handleRedeliver = async (orderNo: string) => {
    try {
      const r = await apiRequest(`/api/orders/${orderNo}/redeliver-request`, { method: 'POST' });
      notify(r.message || '补发完成', r.ok ? 'success' : 'error');
      loadTabData();
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  const handleRequestInvoice = async (ord: any) => {
    const title = window.prompt('请输入发票抬头（个人姓名或企业名称）：', user.nickname);
    if (!title) return;
    try {
      const r = await apiRequest(`/api/orders/${ord.orderNo}/invoice`, {
        method: 'POST',
        body: {
          invoiceType: ord.siteCode === 'global' ? 'OVERSEAS_RECEIPT' : 'PERSONAL',
          title,
          email: user.email || 'receipt@bangdream-shop.local',
        },
      });
      notify(`发票申请 ${r.invoiceNo} 已提交财务开票`, 'success');
      loadTabData();
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  const handleExportGdpr = async () => {
    const data = await apiRequest('/api/auth/export-data');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangdream-personal-data-${user.id}.json`;
    a.click();
    notify('已导出个人隐私数据副本 (JSON)', 'success');
  };

  const tabs = [
    { id: 'orders', label: '我的订单', icon: <Package className="w-4 h-4" /> },
    { id: 'bindings', label: '游戏角色与邮箱', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'coupons', label: '我的优惠券', icon: <Tag className="w-4 h-4" /> },
    { id: 'addresses', label: '收货地址', icon: <MapPin className="w-4 h-4" /> },
    { id: 'tickets', label: '售后工单', icon: <Headphones className="w-4 h-4" /> },
    { id: 'security', label: '安全与隐私合规', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Navigation Card */}
      <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="p-5 bg-obsidian-900 text-white">
          <div className="text-base font-extrabold">{user.nickname}</div>
          <div className="text-xs text-slate-400 mt-0.5">{user.emailMasked || user.phoneMasked}</div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <span className="text-[10px] px-2 py-0.5 rounded bg-blue-600/30 border border-blue-400/40 text-sky-200 font-bold">
              {user.role}
            </span>
            {user.realNameVerified && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-600/30 border border-emerald-400/40 text-emerald-200 font-bold">
                已实名 ({user.ageGroup})
              </span>
            )}
          </div>
        </div>
        <div className="p-2 space-y-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSearchParams({ tab: item.id })}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                tab === item.id ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 mt-2 border-t border-slate-100"
          >
            <LogOut className="w-4 h-4" />
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      {/* Main Content Panel */}
      <div className="lg:col-span-9 space-y-4">
        {/* TAB 1: ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-extrabold text-slate-900">我的订单 ({orders.length})</h1>
              <button type="button" onClick={loadTabData} className="text-xs font-bold text-blue-600 flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" /> 刷新状态
              </button>
            </div>
            {orders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">暂无订单记录</div>
            ) : (
              orders.map((ord) => {
                const st = STATUS_BADGE[ord.status] || { label: ord.status, cls: 'bg-slate-100 text-slate-700' };
                return (
                  <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
                    <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono font-bold text-slate-800">{ord.orderNo}</span>
                        <span className="text-slate-400">{new Date(ord.createdAt).toLocaleString()}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold uppercase">{ord.siteCode}</span>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full font-bold ${st.cls}`}>{st.label}</span>
                    </div>

                    <div className="p-5 space-y-3">
                      {ord.items.map((it: any) => (
                        <div key={it.id} className="flex flex-wrap items-center gap-3.5">
                          <img src={it.image || '/assets/prod-virtual-gems.svg'} alt="" className="w-16 h-16 rounded-xl object-cover border border-slate-200" />
                          <div className="flex-1 min-w-[180px]">
                            <div className="text-sm font-bold text-slate-900">{it.title}</div>
                            <div className="text-xs text-slate-500">{it.skuName} × {it.quantity}</div>
                            {/* Issued CDK Display with 1-Click Copy! */}
                            {it.issuedCdks?.length > 0 && (
                              <div className="mt-2 space-y-1">
                                {it.issuedCdks.map((code: string, idx: number) => (
                                  <div key={idx} className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono font-bold text-emerald-900 mr-2">
                                    <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>{code}</span>
                                    <button
                                      type="button"
                                      onClick={() => { navigator.clipboard?.writeText(code); notify('激活码已复制到剪贴板', 'success'); }}
                                      className="text-emerald-700 hover:text-emerald-950"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="text-sm font-extrabold text-slate-900 tabular-nums">{fmt(it.totalMinor, ord.currency)}</div>
                        </div>
                      ))}

                      {ord.gameBinding && (
                        <div className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-xl px-3 py-2">
                          直发角色：{ord.gameBinding.serverName} · <strong>{ord.gameBinding.characterName}</strong> (UID {ord.gameBinding.characterUid})
                        </div>
                      )}

                      {ord.trackingNo && (
                        <div className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-xl px-3 py-2 flex items-center justify-between">
                          <span>物流单号：{ord.shippingCarrier} · <strong className="font-mono">{ord.trackingNo}</strong></span>
                          <button type="button" onClick={() => setTrackingOrder(ord)} className="font-bold underline flex items-center gap-1">
                            <Truck className="w-3.5 h-3.5" /> 查看物流轨迹
                          </button>
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-600 tabular-nums">
                          实付：<strong className="text-base text-orange-600">{fmt(ord.totalMinor, ord.currency)}</strong>
                          {ord.taxMinor > 0 && <span className="ml-2 text-slate-400">(含税 {fmt(ord.taxMinor, ord.currency)})</span>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ord.status === 'PENDING_PAYMENT' && (
                            <>
                              <button type="button" onClick={() => handleCancelOrder(ord.orderNo)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600">
                                取消订单
                              </button>
                              <button type="button" onClick={() => handlePayNow(ord)} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
                                立即支付
                              </button>
                            </>
                          )}
                          {ord.status === 'FULFILLMENT_FAILED' && (
                            <button type="button" onClick={() => handleRedeliver(ord.orderNo)} className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                              一键申请补发
                            </button>
                          )}
                          {ord.paymentStatus === 'PAID' && ord.status !== 'REFUNDING' && ord.status !== 'REFUNDED' && (
                            <button type="button" onClick={() => handleRefund(ord.orderNo)} className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700">
                              申请退款
                            </button>
                          )}
                          {ord.paymentStatus === 'PAID' && !ord.invoice && (
                            <button type="button" onClick={() => handleRequestInvoice(ord)} className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5" /> 申请发票
                            </button>
                          )}
                          {ord.invoice && (
                            <span className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                              发票：{ord.invoice.status === 'ISSUED' ? `已开具 (${ord.invoice.invoice_no})` : '开票审核中'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: GAME CHARACTER BINDINGS & LIVE IN-GAME MAILBOX */}
        {tab === 'bindings' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">已绑定的游戏账号与角色</h2>
                <button type="button" onClick={() => setBindModalOpen(true)} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
                  + 绑定新角色 UID
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {bindings.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200 p-4 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        {b.characterName}
                        {b.isDefault && <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">默认</span>}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{loc(b.gameName)} · {b.serverName}</div>
                      <div className="text-xs font-mono text-slate-600 mt-0.5">UID {b.characterUid} · Lv.{b.characterLevel}</div>
                    </div>
                    {!b.isDefault && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/user/bindings/${b.id}/default`, { method: 'PATCH' });
                          await refreshBindings();
                        }}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        设为默认
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Mail className="w-5 h-5 text-emerald-600" />
                游戏角色实时邮箱收件记录（直发到账凭证）
              </h2>
              {mails.length === 0 ? (
                <p className="text-xs text-slate-500">暂无直发道具记录，购买虚拟道具或兑换 CDK 后将实时显示在此。</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {mails.map((m) => (
                    <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          {m.item_name} × {m.quantity}
                        </div>
                        <div className="text-slate-500 mt-0.5">{m.mail_title} · 接收 UID {m.uid} ({m.server_id})</div>
                      </div>
                      <span className="text-slate-400">{new Date(m.delivered_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MY COUPONS */}
        {tab === 'coupons' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900">我的优惠券 ({coupons.length})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {coupons.map((c) => (
                <div key={c.id} className={`rounded-xl border p-4 ${c.status === 'UNUSED' ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-slate-50 opacity-60'}`}>
                  <div className="flex justify-between items-start">
                    <div className="text-sm font-bold text-slate-900">{loc(c.title)}</div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white border">{c.status}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">券码：{c.code} · 站点：{c.siteCode.toUpperCase()}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: ADDRESSES */}
        {tab === 'addresses' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">收货地址管理（国内 / 海外）</h2>
              <button
                type="button"
                onClick={() => setShowAddAddr((v) => !v)}
                className="px-3.5 py-1.5 rounded-xl bg-[#FF2E7E] text-white text-xs font-bold"
              >
                + 新增收货地址
              </button>
            </div>
            {showAddAddr && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/api/addresses', { method: 'POST', body: { ...addrForm, isDefault: addresses.length === 0 } });
                  notify('收货地址添加成功', 'success');
                  setShowAddAddr(false);
                  setAddrForm({ recipientName: '', phone: '', countryCode: 'CN', countryName: '中国大陆', stateProvince: '', city: '', district: '', addressLine1: '', postalCode: '' });
                  loadTabData();
                }}
                className="rounded-xl bg-pink-50/50 border border-pink-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
              >
                <input required placeholder="收件人姓名" value={addrForm.recipientName} onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })} className="rounded-lg border px-3 py-2 bg-white" />
                <input required placeholder="联系电话" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="rounded-lg border px-3 py-2 bg-white" />
                <select
                  value={addrForm.countryCode}
                  onChange={(e) => {
                    const c = e.target.value;
                    const names: Record<string, string> = { CN: '中国大陆', US: 'United States', JP: 'Japan', GB: 'United Kingdom', SG: 'Singapore' };
                    setAddrForm({ ...addrForm, countryCode: c, countryName: names[c] || c });
                  }}
                  className="rounded-lg border px-3 py-2 bg-white"
                >
                  <option value="CN">中国大陆 (CN)</option>
                  <option value="US">United States (US)</option>
                  <option value="JP">Japan (JP)</option>
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="SG">Singapore (SG)</option>
                </select>
                <input required placeholder="省 / 州" value={addrForm.stateProvince} onChange={(e) => setAddrForm({ ...addrForm, stateProvince: e.target.value })} className="rounded-lg border px-3 py-2 bg-white" />
                <input required placeholder="城市" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="rounded-lg border px-3 py-2 bg-white" />
                <input placeholder="邮编" value={addrForm.postalCode} onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })} className="rounded-lg border px-3 py-2 bg-white" />
                <input required placeholder="详细地址" value={addrForm.addressLine1} onChange={(e) => setAddrForm({ ...addrForm, addressLine1: e.target.value })} className="sm:col-span-2 rounded-lg border px-3 py-2 bg-white" />
                <button type="submit" className="sm:col-span-2 py-2 rounded-lg bg-obsidian-900 text-white font-bold">保存地址</button>
              </form>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {addresses.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 p-4 text-xs space-y-1">
                  <div className="font-bold text-slate-900 text-sm flex justify-between">
                    <span>{a.recipient_name} · {a.phone}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100">{a.country_code}</span>
                  </div>
                  <div className="text-slate-600">{a.country_name} {a.state_province} {a.city} {a.district}</div>
                  <div className="text-slate-600">{a.address_line1} {a.postal_code}</div>
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/addresses/${a.id}`, { method: 'DELETE' });
                        notify('地址已删除', 'info');
                        loadTabData();
                      }}
                      className="text-rose-600 hover:underline font-semibold"
                    >
                      删除地址
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: SUPPORT TICKETS */}
        {tab === 'tickets' && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">我的售后工单 ({tickets.length})</h2>
            {tickets.map((tkt) => (
              <div key={tkt.id} className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-mono text-slate-400 mr-2">{tkt.ticket_no}</span>
                    <span className="text-sm font-bold text-slate-900">{tkt.subject}</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">{tkt.status}</span>
                </div>
                <div className="space-y-2 bg-slate-50 rounded-xl p-3 max-h-56 overflow-y-auto">
                  {(tkt.messages || []).map((m: any) => (
                    <div key={m.id} className={`text-xs p-2.5 rounded-lg ${m.sender_role === 'SUPPORT' ? 'bg-blue-50 border border-blue-200' : 'bg-white border border-slate-200'}`}>
                      <div className="font-bold text-slate-700 mb-0.5">{m.sender_name} ({m.sender_role})</div>
                      <div className="text-slate-700">{m.content}</div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ticketReplyMap[tkt.id] || ''}
                    onChange={(e) => setTicketReplyMap({ ...ticketReplyMap, [tkt.id]: e.target.value })}
                    placeholder="补充回复客服..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const msg = ticketReplyMap[tkt.id];
                      if (!msg?.trim()) return;
                      await apiRequest(`/api/tickets/${tkt.id}/messages`, { method: 'POST', body: { content: msg } });
                      setTicketReplyMap({ ...ticketReplyMap, [tkt.id]: '' });
                      loadTabData();
                    }}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                  >
                    发送回复
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 6: SECURITY, ANTI-ADDICTION & GDPR PRIVACY */}
        {tab === 'security' && (
          <div className="space-y-4">
            {/* Account Profile & Password Security (PRD 4.1.1) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900">账号安全与密码管理</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/auth/profile', {
                      method: 'PUT',
                      body: {
                        nickname: nickEdit.trim() || undefined,
                        password: oldPass || undefined,
                        newPassword: newPass || undefined,
                      },
                    });
                    await refreshAuth();
                    setOldPass('');
                    setNewPass('');
                    notify('账号安全设置已更新', 'success');
                  } catch (err: any) {
                    notify(err.message, 'error');
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs"
              >
                <input placeholder={`修改昵称（当前：${user.nickname}）`} value={nickEdit} onChange={(e) => setNickEdit(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2" />
                <input type="password" placeholder="原密码（修改密码时填）" value={oldPass} onChange={(e) => setOldPass(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2" />
                <input type="password" placeholder="新密码（至少6位）" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2" />
                <button type="submit" className="sm:col-span-3 sm:w-44 py-2 rounded-xl bg-[#FF2E7E] text-white font-bold">保存账号修改</button>
              </form>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900">国内防沉迷与实名认证状态</h2>
              <div className="text-xs text-slate-600">
                认证状态：<strong>{user.realNameVerified ? `已认证 (${user.realNameMasked} · ${user.ageGroup})` : '未实名认证'}</strong>
                {user.realNameVerified && (
                  <span className="ml-3">本月虚拟消费累计：¥{(user.monthlyVirtualSpendCny / 100).toFixed(2)}</span>
                )}
              </div>
              {!user.realNameVerified && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/auth/real-name', { method: 'POST', body: { realName: rnName, idCardNumber: rnId } });
                      await refreshAuth();
                      notify('实名认证成功', 'success');
                    } catch (err: any) {
                      notify(err.message, 'error');
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2"
                >
                  <input required placeholder="真实姓名" value={rnName} onChange={(e) => setRnName(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                  <input required placeholder="18位身份证号" value={rnId} onChange={(e) => setRnId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                  <button type="submit" className="rounded-xl bg-[#FF2E7E] text-white text-xs font-bold py-2">提交实名校验</button>
                </form>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900">海外 GDPR / CCPA 隐私偏好与数据权</h2>
              <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked disabled /> 必要安全 Cookie（已开启）
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    defaultChecked={Boolean(user.gdprConsent?.analytics)}
                    onChange={async (e) => {
                      await apiRequest('/api/auth/gdpr', { method: 'PUT', body: { essential: true, analytics: e.target.checked, marketing: Boolean(user.gdprConsent?.marketing) } });
                      notify('隐私偏好已保存', 'info');
                    }}
                  />
                  允许匿名商品转化统计分析
                </label>
              </div>
              <p className="text-xs text-slate-500">
                您有权随时导出您在 BanG Dream! 官方商城存储的个人资料、玩家 ID 绑定记录、收货地址与订单交易副本。
              </p>
              <button
                type="button"
                onClick={handleExportGdpr}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-obsidian-900 hover:bg-obsidian-800 text-white text-xs font-bold"
              >
                <Download className="w-4 h-4" />
                导出我的个人隐私数据 (GDPR JSON)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Logistics Tracking Timeline Modal */}
      {trackingOrder && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-obsidian-900 text-white flex justify-between items-center">
              <div className="text-sm font-bold flex items-center gap-2">
                <Truck className="w-4 h-4 text-sky-400" />
                物流轨迹追踪 · {trackingOrder.trackingNo}
              </div>
              <button onClick={() => setTrackingOrder(null)} className="text-slate-400 hover:text-white text-xs">关闭</button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-xs text-slate-500">承运商：{trackingOrder.shippingCarrier}</div>
              <div className="space-y-4 border-l-2 border-blue-200 pl-4 ml-2">
                {(trackingOrder.trackingEvents || []).map((ev: any, idx: number) => (
                  <div key={idx} className="relative">
                    <span className={`w-3 h-3 rounded-full absolute -left-[23px] top-1 ${idx === 0 ? 'bg-blue-600' : 'bg-slate-300'}`} />
                    <div className="text-xs font-bold text-slate-900">{ev.status}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{ev.location} · {new Date(ev.time).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <PaymentSandboxModal
        payment={activePayment}
        onClose={() => setActivePayment(null)}
        onSuccess={() => { setActivePayment(null); loadTabData(); }}
      />
    </div>
  );
}
