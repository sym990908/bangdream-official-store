import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Gamepad2, Mail, RefreshCw, Send, Truck } from 'lucide-react';
import { apiRequest, getStoredToken } from '../../lib/api';
import { useStore } from '../../context/StoreContext';

export function AdminGames() {
  const { notify } = useStore();
  const [data, setData] = useState<any>({ games: [], characters: [], mailbox: [] });
  const load = () => {
    apiRequest('/api/admin/games').then(setData).catch(() => {});
  };
  useEffect(load, []);

  const updateFailRate = async (g: any, rate: number) => {
    await apiRequest(`/api/admin/games/${g.id}`, { method: 'PUT', body: { sandboxFailRate: rate } });
    notify(`游戏 [${g.code}] 沙盒模拟发货失败率已设为 ${rate}%`, 'info');
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold text-slate-900">游戏项目关联、Webhook 接口与内置游戏服沙盒</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data.games.map((g: any) => (
          <div key={g.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-slate-900 flex items-center gap-2">
                <Gamepad2 className="w-5 h-5 text-blue-600" />
                {g.name['zh-CN']} <span className="text-xs font-mono text-slate-400">({g.code})</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">{g.status}</span>
            </div>
            <div className="text-xs space-y-1 bg-slate-50 rounded-xl p-3 border border-slate-200 font-mono">
              <div>Webhook URL: {g.webhookUrl}</div>
              <div>HMAC Secret: {g.webhookSecretMasked}</div>
              <div>区服数: {g.servers.length} ({g.servers.map((s: any) => s.id).join(', ')})</div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-slate-700">
                <span>沙盒发货故障率模拟（测试失败重试队列 & 人工补发）</span>
                <span className="text-orange-600 font-extrabold">{g.sandboxFailRate}%</span>
              </div>
              <div className="flex gap-2">
                {[0, 50, 100].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => updateFailRate(g, r)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                      g.sandboxFailRate === r ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {r === 0 ? '0% 正常直发' : r === 50 ? '50% 偶发抖动' : '100% 强制故障'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Mail className="w-4 h-4 text-emerald-600" />
            游戏服务端邮箱直发收件日志（实时验证道具到账）
          </h2>
          <button onClick={load} className="text-xs font-bold text-blue-600 flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" /> 刷新</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b text-slate-500">
              <tr>
                <th className="p-2.5">订单/兑换单号</th>
                <th className="p-2.5">区服 / 角色UID</th>
                <th className="p-2.5">直发道具</th>
                <th className="p-2.5">幂等键</th>
                <th className="p-2.5">到账时间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.mailbox.map((m: any) => (
                <tr key={m.id}>
                  <td className="p-2.5 font-mono font-bold text-slate-800">{m.order_no}</td>
                  <td className="p-2.5">{m.server_id} / <strong>{m.uid}</strong></td>
                  <td className="p-2.5 font-semibold text-emerald-700">{m.item_name} × {m.quantity}</td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-400">{m.idempotency_key}</td>
                  <td className="p-2.5 text-slate-500">{new Date(m.delivered_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminOrders() {
  const { notify, fmt } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [status, setStatus] = useState('ALL');
  const [site, setSite] = useState('ALL');
  const [q, setQ] = useState('');

  const load = () => {
    const p = new URLSearchParams();
    if (status !== 'ALL') p.set('status', status);
    if (site !== 'ALL') p.set('site', site);
    if (q.trim()) p.set('q', q.trim());
    apiRequest(`/api/admin/orders?${p.toString()}`).then((r) => setOrders(r.orders || [])).catch(() => {});
  };
  useEffect(load, [status, site]);

  const handleShip = async (ord: any) => {
    const carrier = window.prompt('请输入承运商代码 (SF_EXPRESS / ZTO / DHL / FEDEX)：', ord.siteCode === 'cn' ? 'SF_EXPRESS' : 'DHL');
    if (!carrier) return;
    const trackingNo = window.prompt('请输入物流运单号：', `${carrier.slice(0, 2)}${Date.now().toString().slice(-10)}`);
    if (!trackingNo) return;
    await apiRequest(`/api/admin/orders/${ord.id}/ship`, { method: 'PATCH', body: { carrier, trackingNo } });
    notify(`订单 ${ord.orderNo} 已发货并生成物流轨迹！`, 'success');
    load();
  };

  const handleEditAddress = async (ord: any) => {
    const line = window.prompt('输入新详细街道地址（客服改址）：', ord.address?.addressLine1 || '');
    if (!line) return;
    await apiRequest(`/api/admin/orders/${ord.id}/address`, { method: 'PATCH', body: { addressLine1: line } });
    notify('订单收货地址修改成功（已记入操作审计日志）', 'success');
    load();
  };

  const handleRedeliver = async (ord: any) => {
    const res = await apiRequest(`/api/admin/orders/${ord.id}/redeliver`, { method: 'POST' });
    notify(res.message, res.ok ? 'success' : 'error');
    load();
  };

  const handleSaveNote = async (ord: any) => {
    const note = window.prompt('填写/修改运营客服备注：', ord.adminNote || '');
    if (note === null) return;
    await apiRequest(`/api/admin/orders/${ord.id}/note`, { method: 'PATCH', body: { note } });
    notify('订单备注已保存', 'success');
    load();
  };

  const handleAdminCancel = async (ord: any) => {
    if (!window.confirm(`确认取消未支付订单 ${ord.orderNo} 并立即释放库存？`)) return;
    await apiRequest(`/api/admin/orders/${ord.id}/cancel`, { method: 'POST', body: { reason: '运营后台手工关单' } });
    notify('订单已取消，库存已释放', 'info');
    load();
  };

  const handleReviewRefund = async (refundId: string, decision: 'APPROVE' | 'REJECT') => {
    const note = window.prompt(decision === 'APPROVE' ? '填写同意退款审核备注：' : '填写驳回原因：', decision === 'APPROVE' ? '核实无误，同意原路退回' : '虚拟道具已直发核销');
    if (note === null) return;
    await apiRequest(`/api/admin/refunds/${refundId}/review`, { method: 'POST', body: { decision, reviewNote: note } });
    notify(decision === 'APPROVE' ? '退款审核通过并已原路退回' : '退款申请已驳回', 'success');
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-slate-900">全站订单与履约售后管理 ({orders.length})</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <select value={site} onChange={(e) => setSite(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 bg-white">
            <option value="ALL">全部站点</option>
            <option value="cn">国内站 (CN)</option>
            <option value="global">海外站 (Global)</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 bg-white">
            <option value="ALL">全部状态</option>
            <option value="PENDING_PAYMENT">待支付</option>
            <option value="PAID">已支付·待发实体</option>
            <option value="FULFILLMENT_FAILED">虚拟发货异常(待补发)</option>
            <option value="SHIPPED">已发货</option>
            <option value="COMPLETED">已完成</option>
            <option value="REFUNDING">退款审核中</option>
            <option value="REFUNDED">已退款</option>
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="订单号 / UID / 用户..." className="rounded-xl border border-slate-300 px-3 py-2 bg-white" />
          <button onClick={load} className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold">检索</button>
        </div>
      </div>

      <div className="space-y-3">
        {orders.map((ord) => {
          const pendingRef = (ord.refunds || []).find((r: any) => r.status === 'PENDING_REVIEW');
          return (
            <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono font-extrabold text-slate-900">{ord.orderNo}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold uppercase">{ord.siteCode}</span>
                  <span className="text-slate-500">用户：{ord.userNickname} ({ord.userEmailMasked || ord.userPhoneMasked})</span>
                  <span className="text-slate-400">{new Date(ord.createdAt).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-orange-600 text-sm tabular-nums">{fmt(ord.totalMinor, ord.currency)}</span>
                  <span className={`px-2.5 py-0.5 rounded-full font-bold ${ord.status === 'FULFILLMENT_FAILED' ? 'bg-rose-100 text-rose-700' : ord.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-800'}`}>
                    {ord.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <div className="font-bold text-slate-500">商品明细</div>
                  {ord.items.map((it: any) => (
                    <div key={it.id} className="text-slate-800">
                      [{it.productType}] {it.title} ({it.skuName}) × {it.quantity} — <span className="font-semibold">{it.deliveryStatus}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-slate-500">履约目标</div>
                  {ord.gameBinding && <div>角色：{ord.gameBinding.serverName} · {ord.gameBinding.characterName} (UID {ord.gameBinding.characterUid})</div>}
                  {ord.address && <div>收货：{ord.address.recipientName} / {ord.address.countryName} {ord.address.city} {ord.address.addressLine1}</div>}
                  {ord.trackingNo && <div className="text-indigo-700 font-mono">运单：{ord.shippingCarrier} {ord.trackingNo}</div>}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button onClick={() => handleSaveNote(ord)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-semibold hover:bg-slate-50">
                    备注
                  </button>
                  {ord.status === 'PENDING_PAYMENT' && (
                    <button onClick={() => handleAdminCancel(ord)} className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-semibold hover:bg-rose-50">
                      取消订单
                    </button>
                  )}
                  {ord.hasPhysical && ord.paymentStatus === 'PAID' && !ord.trackingNo && (
                    <>
                      <button onClick={() => handleEditAddress(ord)} className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold hover:bg-slate-50">客服改址</button>
                      <button onClick={() => handleShip(ord)} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" /> 实体发货
                      </button>
                    </>
                  )}
                  {(ord.status === 'FULFILLMENT_FAILED' || (ord.hasVirtual && ord.paymentStatus === 'PAID' && ord.fulfillmentStatus !== 'DELIVERED')) && (
                    <button onClick={() => handleRedeliver(ord)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1">
                      <Send className="w-3.5 h-3.5" /> 人工补发直发
                    </button>
                  )}
                  {pendingRef && (
                    <>
                      <button onClick={() => handleReviewRefund(pendingRef.id, 'APPROVE')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold">通过退款</button>
                      <button onClick={() => handleReviewRefund(pendingRef.id, 'REJECT')} className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold">驳回退款</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminFinance() {
  const { notify, fmt } = useStore();
  const [data, setData] = useState<any>(null);
  const load = () => {
    apiRequest('/api/admin/finance/summary').then(setData).catch(() => {});
  };
  useEffect(load, []);

  const handleExportCsv = async () => {
    const resp = await fetch('/api/admin/finance/export', {
      headers: { Authorization: `Bearer ${getStoredToken()}` },
    });
    const text = await resp.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangdream-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    notify('财务对账单 CSV 导出成功（已写入导出审计日志）', 'success');
  };

  const issueInvoice = async (id: string, status: string) => {
    await apiRequest(`/api/admin/invoices/${id}`, { method: 'PATCH', body: { status } });
    notify(`发票状态已更新为 ${status}`, 'success');
    load();
  };

  if (!data) return <div className="text-sm text-slate-500">加载财务数据中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-slate-900">支付流水、渠道对账与发票管理</h1>
        <button onClick={handleExportCsv} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
          <Download className="w-4 h-4" /> 导出财务对账单 (CSV)
        </button>
      </div>

      {/* Reconciliation Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">按站点 / 支付渠道 / 币种对账汇总</h2>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-500">
            <tr>
              <th className="p-2.5">站点</th>
              <th className="p-2.5">支付渠道</th>
              <th className="p-2.5">币种</th>
              <th className="p-2.5">收款笔数 / 金额</th>
              <th className="p-2.5">退款笔数 / 金额</th>
              <th className="p-2.5">净结算额</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.reconciliation.map((r: any, idx: number) => (
              <tr key={idx}>
                <td className="p-2.5 uppercase font-bold">{r.siteCode}</td>
                <td className="p-2.5 font-mono">{r.channel}</td>
                <td className="p-2.5">{r.currency}</td>
                <td className="p-2.5 tabular-nums text-emerald-700 font-bold">{r.paidCount} 笔 / {fmt(r.paidMinor, r.currency)}</td>
                <td className="p-2.5 tabular-nums text-rose-600">{r.refundCount} 笔 / {fmt(r.refundMinor, r.currency)}</td>
                <td className="p-2.5 tabular-nums font-extrabold text-slate-900">{fmt(r.paidMinor - r.refundMinor, r.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Payment Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card overflow-x-auto">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">支付交易流水 ({data.payments.length})</h2>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-500">
            <tr>
              <th className="p-2.5">支付单号</th>
              <th className="p-2.5">关联订单</th>
              <th className="p-2.5">渠道</th>
              <th className="p-2.5">金额</th>
              <th className="p-2.5">网关流水号</th>
              <th className="p-2.5">HMAC验签</th>
              <th className="p-2.5">状态</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.payments.map((p: any) => (
              <tr key={p.id}>
                <td className="p-2.5 font-mono">{p.payment_no}</td>
                <td className="p-2.5 font-mono font-bold">{p.order_no}</td>
                <td className="p-2.5 uppercase">{p.channel}</td>
                <td className="p-2.5 font-bold tabular-nums">{fmt(p.amount_minor, p.currency)}</td>
                <td className="p-2.5 font-mono text-[11px] text-slate-500">{p.gateway_trade_no || '-'}</td>
                <td className="p-2.5">{p.callback_signature_valid ? <span className="text-emerald-600 font-bold inline-flex items-center gap-0.5"><CheckCircle2 className="w-3.5 h-3.5" /> 通过</span> : '-'}</td>
                <td className="p-2.5"><span className="px-2 py-0.5 rounded bg-slate-100 font-bold">{p.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invoices */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card overflow-x-auto">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">发票与海外收据管理 ({data.invoices.length})</h2>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-500">
            <tr>
              <th className="p-2.5">发票号</th>
              <th className="p-2.5">订单号</th>
              <th className="p-2.5">类型 / 抬头</th>
              <th className="p-2.5">金额</th>
              <th className="p-2.5">状态</th>
              <th className="p-2.5">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.invoices.map((inv: any) => (
              <tr key={inv.id}>
                <td className="p-2.5 font-mono font-bold">{inv.invoice_no}</td>
                <td className="p-2.5 font-mono">{inv.order_no}</td>
                <td className="p-2.5">{inv.invoice_type} · {inv.title} ({inv.email})</td>
                <td className="p-2.5 font-bold tabular-nums">{fmt(inv.amount_minor, inv.currency)}</td>
                <td className="p-2.5"><span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">{inv.status}</span></td>
                <td className="p-2.5">
                  {inv.status === 'REQUESTED' && (
                    <button onClick={() => issueInvoice(inv.id, 'ISSUED')} className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold">确认开票</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
