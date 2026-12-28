import React, { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Flame, KeyRound, Plus, RefreshCw, TrendingUp } from 'lucide-react';
import { BANG_BANDS } from '@shared/types';
import { apiRequest } from '../../lib/api';
import { useStore } from '../../context/StoreContext';

export function AdminDashboard() {
  const [data, setData] = useState<any>(null);
  const load = () => {
    apiRequest('/api/admin/dashboard').then(setData).catch(() => {});
  };
  useEffect(load, []);

  if (!data) return <div className="text-sm text-slate-500">正在加载实时经营数据...</div>;
  const k = data.kpis;

  const cards = [
    { label: '累计总 GMV (折算CNY)', value: `¥${k.gmvCny.toLocaleString()}`, sub: `国内 ¥${k.cnGmvCny.toLocaleString()} · 海外 ¥${k.globalGmvCny.toLocaleString()}`, accent: 'text-blue-600' },
    { label: '已支付订单 / 总订单', value: `${k.paidOrders} / ${k.totalOrders}`, sub: `订单支付转化率 ${k.conversionRate}%`, accent: 'text-emerald-600' },
    { label: '平均客单价 (AOV)', value: `¥${k.aovCny.toLocaleString()}`, sub: `支付成功率 ${k.paymentSuccessRate}%`, accent: 'text-indigo-600' },
    { label: '虚拟直发履约成功率', value: `${k.virtualDeliveryRate}%`, sub: `待补发异常单 ${k.failedDeliveries} · 待审退款 ${k.pendingRefunds}`, accent: k.failedDeliveries > 0 ? 'text-orange-600' : 'text-emerald-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">全站实时经营数据看板</h1>
          <p className="text-xs text-slate-500 mt-0.5">覆盖国内站（CN）与海外国际站（Global）实时交易流水与履约健康度</p>
        </div>
        <button onClick={load} className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50">
          <RefreshCw className="w-3.5 h-3.5" /> 刷新
        </button>
      </div>

      {/* Alert strip for actionable exceptions */}
      {(k.failedDeliveries > 0 || k.pendingRefunds > 0 || k.openTickets > 0) && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>待办告警：异常待补发订单 <strong>{k.failedDeliveries}</strong> 笔 · 待审核退款 <strong>{k.pendingRefunds}</strong> 笔 · 待处理工单 <strong>{k.openTickets}</strong> 条</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c, idx) => (
          <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
            <div className="text-xs font-semibold text-slate-500">{c.label}</div>
            <div className={`text-2xl font-extrabold mt-2 tabular-nums ${c.accent}`}>{c.value}</div>
            <div className="text-[11px] text-slate-400 mt-1.5">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h2 className="text-sm font-extrabold text-slate-900 mb-4 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-blue-600" /> 近 7 日 GMV 营收趋势 (CNY)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="gmvCny" name="GMV (¥)" stroke="#FF2E7E" fill="#FFE0ED" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h2 className="text-sm font-extrabold text-slate-900 mb-4">热销商品销量 TOP 6</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(data.topProducts || []).map((p: any) => ({
                  ...p,
                  shortTitle: p.title.length > 11 ? `${p.title.slice(0, 11)}…` : p.title,
                }))}
                layout="vertical"
                margin={{ left: 6, right: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="shortTitle" type="category" width={138} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => [v, '累计销量']} labelFormatter={(_, payload) => payload?.[0]?.payload?.title || ''} />
                <Bar dataKey="salesCount" name="累计销量" fill="#FF2E7E" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminProducts() {
  const { notify } = useStore();
  const [products, setProducts] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    titleZh: '',
    titleEn: '',
    productType: 'PHYSICAL',
    bandCode: 'MYGO',
    siteScope: 'BOTH',
    priceCny: '68',
    priceUsd: '14.99',
    stock: '200',
    limitPerAccount: '5',
  });

  const load = () => {
    apiRequest('/api/admin/products').then((r) => setProducts(r.products || [])).catch(() => {});
  };
  useEffect(load, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/products', {
        method: 'POST',
        body: {
          title: { 'zh-CN': form.titleZh, 'en-US': form.titleEn || form.titleZh },
          subtitle: { 'zh-CN': 'BanG Dream! 官方直营新品 · 极速履约', 'en-US': 'Official BanG Dream! Release' },
          productType: form.productType,
          bandCode: form.bandCode,
          siteScope: form.siteScope,
          priceCnyMinor: Math.round(Number(form.priceCny) * 100),
          priceUsdMinor: Math.round(Number(form.priceUsd) * 100),
          stock: Number(form.stock),
          limitPerAccount: Number(form.limitPerAccount),
        },
      });
      notify('新商品创建并上架成功！', 'success');
      setShowCreate(false);
      setForm({ titleZh: '', titleEn: '', productType: 'PHYSICAL', bandCode: 'MYGO', siteScope: 'BOTH', priceCny: '68', priceUsd: '14.99', stock: '200', limitPerAccount: '5' });
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const toggleStatus = async (p: any) => {
    const next = p.status === 'ACTIVE' ? 'OFF_SHELF' : 'ACTIVE';
    await apiRequest(`/api/admin/products/${p.id}`, { method: 'PUT', body: { status: next } });
    notify(`商品状态已更新为 ${next}`, 'info');
    load();
  };

  const toggleFlash = async (p: any) => {
    await apiRequest(`/api/admin/products/${p.id}`, { method: 'PUT', body: { isFlashSale: !p.isFlashSale } });
    notify(p.isFlashSale ? '已移出限时特惠' : '已加入限时特惠闪购', 'success');
    load();
  };

  const editSkuQuick = async (p: any, sku: any) => {
    const cnyStr = window.prompt(`修改 [${sku.name['zh-CN']}] 国区价格 (CNY 元)：`, String((sku.prices.CNY / 100).toFixed(2)));
    if (cnyStr === null) return;
    const stockStr = window.prompt(`修改 [${sku.name['zh-CN']}] 可售库存：`, String(sku.stock));
    if (stockStr === null) return;
    const updatedSkus = p.skus.map((s: any) =>
      s.id === sku.id
        ? { ...s, prices: { ...s.prices, CNY: Math.round(Number(cnyStr) * 100) }, stock: Math.max(0, Number(stockStr)) }
        : s
    );
    await apiRequest(`/api/admin/products/${p.id}`, { method: 'PUT', body: { skus: updatedSkus } });
    notify('SKU 价格与库存已实时更新！', 'success');
    load();
  };

  const importCdks = async (skuId: string) => {
    const count = Number(window.prompt('请输入要加密生成并入库的卡密数量（1-100）：', '20'));
    if (!count || count < 1) return;
    const r = await apiRequest(`/api/admin/skus/${skuId}/cdks`, { method: 'POST', body: { count } });
    notify(`已向卡密池 AES-256 加密导入 ${r.importedCount} 枚卡密！`, 'success');
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-slate-900">商品、SKU 与卡密池管理 ({products.length})</h1>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> 新建商品上架
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-blue-200 p-5 shadow-card grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input required placeholder="中文商品标题" value={form.titleZh} onChange={(e) => setForm({ ...form, titleZh: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          <input placeholder="English Title" value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          <select value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2">
            <option value="PHYSICAL">实体谷子 (物流快递)</option>
            <option value="VIRTUAL_ITEM">星石/数字周边 (直发礼物箱)</option>
            <option value="BUNDLE">组合纪念礼包 (直发多件)</option>
            <option value="CDK">激活码 / 卡密</option>
          </select>
          <select value={form.bandCode} onChange={(e) => setForm({ ...form, bandCode: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2">
            {BANG_BANDS.map((b) => (
              <option key={b.code} value={b.code}>{b.name}</option>
            ))}
          </select>
          <input type="number" step="0.01" placeholder="国区定价 CNY (元)" value={form.priceCny} onChange={(e) => setForm({ ...form, priceCny: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          <input type="number" step="0.01" placeholder="海外定价 USD ($)" value={form.priceUsd} onChange={(e) => setForm({ ...form, priceUsd: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          <div className="flex gap-2">
            <input type="number" placeholder="初始库存" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className="w-1/2 rounded-xl border border-slate-300 px-3 py-2" />
            <input type="number" placeholder="账号限购(0不限)" value={form.limitPerAccount} onChange={(e) => setForm({ ...form, limitPerAccount: e.target.value })} className="w-1/2 rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border text-slate-600">取消</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-blue-600 text-white font-bold">确认创建上架</button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="p-3.5">商品</th>
              <th className="p-3.5">形态 / 站点</th>
              <th className="p-3.5">SKU 与多币种价格 / 库存</th>
              <th className="p-3.5">限购规则</th>
              <th className="p-3.5">状态</th>
              <th className="p-3.5">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70">
                <td className="p-3.5">
                  <div className="flex items-center gap-3">
                    <img src={p.images[0]} alt="" className="w-11 h-11 rounded-lg object-cover border" />
                    <div>
                      <div className="font-bold text-slate-900">{p.title['zh-CN']}</div>
                      <div className="text-[11px] text-slate-400">销量 {p.salesCount} · {p.slug}</div>
                    </div>
                  </div>
                </td>
                <td className="p-3.5">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">{p.productType}</span>
                  <div className="text-[11px] text-slate-400 mt-1">范围：{p.siteScope}</div>
                </td>
                <td className="p-3.5 space-y-1">
                  {p.skus.map((s: any) => (
                    <div key={s.id} className="flex items-center justify-between gap-3 bg-slate-50 px-2.5 py-1 rounded border border-slate-200/70">
                      <span className="font-medium text-slate-700">{s.name['zh-CN']}</span>
                      <span className="font-mono text-slate-600">
                        ¥{(s.prices.CNY / 100).toFixed(0)} / ${(s.prices.USD / 100).toFixed(2)} · 存 {s.stock}
                      </span>
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => editSkuQuick(p, s)} className="text-blue-600 hover:underline font-bold">调价/库</button>
                        {p.productType === 'CDK' && (
                          <button
                            type="button"
                            onClick={() => importCdks(s.id)}
                            className="text-emerald-700 hover:underline font-bold flex items-center gap-0.5"
                          >
                            <KeyRound className="w-3 h-3" /> 补卡密
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </td>
                <td className="p-3.5 text-[11px] text-slate-500">
                  账号:{p.limitPerAccount || '不限'} / 角色:{p.limitPerCharacter || '不限'}
                </td>
                <td className="p-3.5">
                  <span className={`px-2 py-0.5 rounded-full font-bold ${p.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    {p.status}
                  </span>
                </td>
                <td className="p-3.5 space-x-1.5 whitespace-nowrap">
                  <button onClick={() => toggleFlash(p)} className={`px-2.5 py-1 rounded-lg border font-semibold ${p.isFlashSale ? 'border-pink-300 bg-pink-50 text-[#FF2E7E]' : 'border-slate-300 hover:bg-slate-100'}`}>
                    <Flame className="w-3 h-3 inline mr-0.5" />{p.isFlashSale ? '闪购中' : '设闪购'}
                  </button>
                  <button onClick={() => toggleStatus(p)} className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 font-semibold">
                    {p.status === 'ACTIVE' ? '下架' : '上架'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
