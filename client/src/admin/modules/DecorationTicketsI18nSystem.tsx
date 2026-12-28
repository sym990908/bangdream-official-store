import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Globe, Save, Shield, UserPlus } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useStore } from '../../context/StoreContext';

export function AdminDecoration() {
  const { notify, refreshBootstrap } = useStore();
  const [siteCode, setSiteCode] = useState<'cn' | 'global'>('cn');
  const [cfg, setCfg] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const load = (sc = siteCode) => {
    apiRequest(`/api/admin/decoration/${sc}`).then((r) => setCfg(r.config)).catch(() => {});
  };
  useEffect(() => { load(siteCode); }, [siteCode]);

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest(`/api/admin/decoration/${siteCode}`, { method: 'PUT', body: cfg });
      await refreshBootstrap();
      notify(`[${siteCode.toUpperCase()}] 站点首页装修配置已实时发布！`, 'success');
    } finally {
      setSaving(false);
    }
  };

  const moveFloor = (idx: number, dir: -1 | 1) => {
    const next = [...cfg.floors];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setCfg({ ...cfg, floors: next });
  };

  if (!cfg) return <div className="text-sm text-slate-500">加载首页装修配置...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">可视化页面装修（国内 / 海外独立配置）</h1>
          <p className="text-xs text-slate-500 mt-0.5">支持公告条、活动弹窗、Banner 轮播、楼层排序与显隐控制，发布后 C 端首页即时生效</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={siteCode} onChange={(e) => setSiteCode(e.target.value as any)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white">
            <option value="cn">🇨🇳 中国大陆站 (CN)</option>
            <option value="global">🌐 海外国际站 (Global)</option>
          </select>
          <button onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5">
            <Save className="w-4 h-4" /> {saving ? '发布中...' : '保存并实时发布'}
          </button>
        </div>
      </div>

      {/* Announcement & Popup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">顶部站内公告条</h2>
            <label className="flex items-center gap-1.5 font-semibold">
              <input type="checkbox" checked={cfg.announcementBar.enabled} onChange={(e) => setCfg({ ...cfg, announcementBar: { ...cfg.announcementBar, enabled: e.target.checked } })} />
              启用
            </label>
          </div>
          <input
            value={cfg.announcementBar.text['zh-CN'] || ''}
            onChange={(e) => setCfg({ ...cfg, announcementBar: { ...cfg.announcementBar, text: { ...cfg.announcementBar.text, 'zh-CN': e.target.value } } })}
            placeholder="中文公告文案"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            value={cfg.announcementBar.text['en-US'] || ''}
            onChange={(e) => setCfg({ ...cfg, announcementBar: { ...cfg.announcementBar, text: { ...cfg.announcementBar.text, 'en-US': e.target.value } } })}
            placeholder="English Announcement"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">首页营销弹窗配置</h2>
            <label className="flex items-center gap-1.5 font-semibold">
              <input type="checkbox" checked={cfg.popupModal.enabled} onChange={(e) => setCfg({ ...cfg, popupModal: { ...cfg.popupModal, enabled: e.target.checked } })} />
              启用弹窗
            </label>
          </div>
          <input
            value={cfg.popupModal.title['zh-CN'] || ''}
            onChange={(e) => setCfg({ ...cfg, popupModal: { ...cfg.popupModal, title: { ...cfg.popupModal.title, 'zh-CN': e.target.value } } })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
          <input
            value={cfg.popupModal.body['zh-CN'] || ''}
            onChange={(e) => setCfg({ ...cfg, popupModal: { ...cfg.popupModal, body: { ...cfg.popupModal.body, 'zh-CN': e.target.value } } })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>
      </div>

      {/* Hero Banners Editor (PRD 4.2 页面装修 Banner 配置) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 text-xs">
        <h2 className="text-sm font-extrabold text-slate-900">首页主视觉 Banner 轮播配置 ({cfg.banners?.length || 0})</h2>
        {(cfg.banners || []).map((bn: any, idx: number) => (
          <div key={bn.id} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 items-center">
            <img src={bn.imageUrl} alt="" className="md:col-span-2 h-14 w-full object-cover rounded-lg border" />
            <div className="md:col-span-10 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={bn.title['zh-CN'] || ''}
                onChange={(e) => {
                  const next = [...cfg.banners];
                  next[idx] = { ...bn, title: { ...bn.title, 'zh-CN': e.target.value } };
                  setCfg({ ...cfg, banners: next });
                }}
                placeholder="Banner 主标题 (中文)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-bold"
              />
              <input
                value={bn.ctaUrl || ''}
                onChange={(e) => {
                  const next = [...cfg.banners];
                  next[idx] = { ...bn, ctaUrl: e.target.value };
                  setCfg({ ...cfg, banners: next });
                }}
                placeholder="跳转链接 (如 /catalog?type=PHYSICAL)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Floors Reorder & Visibility */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 text-xs">
        <h2 className="text-sm font-extrabold text-slate-900">商品楼层编排（排序 / 显隐 / 标题）</h2>
        {cfg.floors.map((fl: any, idx: number) => (
          <div key={fl.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex-1 min-w-[200px] grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={fl.title['zh-CN'] || ''}
                onChange={(e) => {
                  const next = [...cfg.floors];
                  next[idx] = { ...fl, title: { ...fl.title, 'zh-CN': e.target.value } };
                  setCfg({ ...cfg, floors: next });
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-bold"
              />
              <input
                value={fl.subtitle['zh-CN'] || ''}
                onChange={(e) => {
                  const next = [...cfg.floors];
                  next[idx] = { ...fl, subtitle: { ...fl.subtitle, 'zh-CN': e.target.value } };
                  setCfg({ ...cfg, floors: next });
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 font-semibold">
                <input
                  type="checkbox"
                  checked={fl.visible}
                  onChange={(e) => {
                    const next = [...cfg.floors];
                    next[idx] = { ...fl, visible: e.target.checked };
                    setCfg({ ...cfg, floors: next });
                  }}
                />
                显示
              </label>
              <button type="button" onClick={() => moveFloor(idx, -1)} className="p-1.5 rounded-lg border bg-white hover:bg-slate-100"><ArrowUp className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => moveFloor(idx, 1)} className="p-1.5 rounded-lg border bg-white hover:bg-slate-100"><ArrowDown className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminTickets() {
  const { notify } = useStore();
  const [tickets, setTickets] = useState<any[]>([]);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  const load = () => {
    apiRequest('/api/admin/tickets').then((r) => setTickets(r.tickets || [])).catch(() => {});
  };
  useEffect(load, []);

  const reply = async (id: string, status: string) => {
    await apiRequest(`/api/admin/tickets/${id}/reply`, {
      method: 'POST',
      body: { content: replyMap[id] || '', status },
    });
    setReplyMap({ ...replyMap, [id]: '' });
    notify('工单回复已发送', 'success');
    load();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-slate-900">售后客服工单工作台 ({tickets.length})</h1>
      {tickets.map((t) => (
        <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono font-bold text-slate-500 mr-2">{t.ticket_no}</span>
              <span className="text-sm font-extrabold text-slate-900">{t.subject}</span>
              {t.order_no && <span className="ml-2 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono">关联订单 {t.order_no}</span>}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">提交人：{t.user_nickname} ({t.userEmailMasked})</span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">{t.status}</span>
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto">
            {(t.messages || []).map((m: any) => (
              <div key={m.id} className={`p-2.5 rounded-lg ${m.sender_role === 'SUPPORT' ? 'bg-blue-50 border border-blue-200' : 'bg-white border border-slate-200'}`}>
                <div className="font-bold text-slate-700">{m.sender_name} ({m.sender_role})</div>
                <div className="mt-0.5 text-slate-700">{m.content}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={replyMap[t.id] || ''}
              onChange={(e) => setReplyMap({ ...replyMap, [t.id]: e.target.value })}
              placeholder="输入客服回复内容..."
              className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2"
            />
            <button onClick={() => reply(t.id, 'IN_PROGRESS')} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">回复处理中</button>
            <button onClick={() => reply(t.id, 'RESOLVED')} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">回复并完结</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminI18nCompliance() {
  const { notify, refreshBootstrap } = useStore();
  const [data, setData] = useState<any>(null);
  const [i18nForm, setI18nForm] = useState({ locale: 'zh-CN', key: 'brand.tagline', value: '官方直营 · 极速直发 · 全球通售' });

  const load = () => {
    apiRequest('/api/admin/i18n-compliance').then(setData).catch(() => {});
  };
  useEffect(load, []);

  if (!data) return <div className="text-sm text-slate-500">加载多语言与合规配置...</div>;

  return (
    <div className="space-y-6 text-xs">
      <h1 className="text-xl font-extrabold text-slate-900">多语言、多币种汇率、各国税率与国内外合规设置</h1>

      {/* Site Compliance & Pricing Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data.sites.map((s: any) => (
          <div key={s.code} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-blue-600" /> {s.code === 'cn' ? '🇨🇳 中国大陆站 (CN)' : '🌐 海外国际站 (Global)'}
              </div>
              <span className="font-mono text-slate-500">{s.domain}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-slate-500">多币种结算定价模式</span>
                <select
                  defaultValue={s.pricing_mode}
                  onChange={async (e) => {
                    await apiRequest(`/api/admin/sites/${s.code}`, { method: 'PUT', body: { pricingMode: e.target.value } });
                    await refreshBootstrap();
                    notify('定价模式已更新', 'success');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-semibold"
                >
                  <option value="LOCAL_PRICE">当地货币独立定价 (推荐)</option>
                  <option value="FX_CONVERT">按 USD 基准实时汇率换算</option>
                </select>
              </label>
              <div className="flex flex-col justify-center gap-1.5 pl-2">
                <label className="flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    defaultChecked={Boolean(s.anti_addiction_enabled)}
                    onChange={async (e) => {
                      await apiRequest(`/api/admin/sites/${s.code}`, { method: 'PUT', body: { antiAddictionEnabled: e.target.checked } });
                      await refreshBootstrap();
                      notify('国内防沉迷开关已更新', 'info');
                    }}
                  />
                  启用国内实名/未成年人防沉迷限额
                </label>
                <label className="flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    defaultChecked={Boolean(s.gdpr_enabled)}
                    onChange={async (e) => {
                      await apiRequest(`/api/admin/sites/${s.code}`, { method: 'PUT', body: { gdprEnabled: e.target.checked } });
                      await refreshBootstrap();
                      notify('海外 GDPR Cookie 合规已更新', 'info');
                    }}
                  />
                  启用海外 GDPR / CCPA 隐私合规横幅
                </label>
              </div>
            </div>
            {s.code === 'cn' && (
              <div className="rounded-xl bg-slate-50 p-3 space-y-1 text-[11px] text-slate-600">
                <div>ICP 备案号：{s.icp_filing_no}</div>
                <div>EDI 经营许可：{s.edi_license_no}</div>
                <div>公安网备号：{s.police_filing_no}</div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Currencies & Tax Rates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">币种与对 USD 汇率表</h2>
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b text-slate-500">
              <tr><th className="p-2">币种</th><th className="p-2">名称</th><th className="p-2">对 USD 汇率</th></tr>
            </thead>
            <tbody className="divide-y">
              {data.currencies.map((c: any) => (
                <tr key={c.code}>
                  <td className="p-2 font-mono font-bold">{c.code} ({c.symbol})</td>
                  <td className="p-2">{c.name}</td>
                  <td className="p-2">
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={c.rate_to_usd}
                      onBlur={async (e) => {
                        await apiRequest(`/api/admin/currencies/${c.code}`, { method: 'PUT', body: { rateToUsd: Number(e.target.value) } });
                        notify(`${c.code} 汇率已更新`, 'success');
                      }}
                      className="w-24 rounded border border-slate-300 px-2 py-1 font-mono"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">海外各国 VAT / GST 税率配置</h2>
          <div className="max-h-60 overflow-y-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b text-slate-500">
                <tr><th className="p-2">国家</th><th className="p-2">税种</th><th className="p-2">税率 (%)</th></tr>
              </thead>
              <tbody className="divide-y">
                {data.taxRates.map((tr: any) => (
                  <tr key={tr.id}>
                    <td className="p-2 font-bold">{tr.country_code} · {tr.country_name}</td>
                    <td className="p-2 text-slate-500">{tr.tax_type}</td>
                    <td className="p-2 font-mono font-bold">{(tr.rate_bps / 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Live i18n Override */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">多语言文案热更新覆盖 (zh-CN / zh-TW / en-US / ja-JP)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select value={i18nForm.locale} onChange={(e) => setI18nForm({ ...i18nForm, locale: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2">
            <option value="zh-CN">zh-CN 简体中文</option>
            <option value="zh-TW">zh-TW 繁體中文</option>
            <option value="en-US">en-US English</option>
            <option value="ja-JP">ja-JP 日本語</option>
          </select>
          <input value={i18nForm.key} onChange={(e) => setI18nForm({ ...i18nForm, key: e.target.value })} placeholder="文案 Key (如 brand.tagline)" className="rounded-xl border border-slate-300 px-3 py-2 font-mono" />
          <input value={i18nForm.value} onChange={(e) => setI18nForm({ ...i18nForm, value: e.target.value })} placeholder="新文案内容" className="rounded-xl border border-slate-300 px-3 py-2" />
          <button
            type="button"
            onClick={async () => {
              await apiRequest('/api/admin/i18n', { method: 'PUT', body: i18nForm });
              await refreshBootstrap();
              notify('多语言文案已实时更新！', 'success');
              load();
            }}
            className="rounded-xl bg-blue-600 text-white font-bold py-2"
          >
            保存覆盖文案
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminSystem() {
  const { notify } = useStore();
  const [data, setData] = useState<any>(null);
  const [staffForm, setStaffForm] = useState({ email: '', password: '', nickname: '', role: 'OPERATOR' });

  const load = () => {
    apiRequest('/api/admin/system').then(setData).catch(() => {});
  };
  useEffect(load, []);

  if (!data) return <div className="text-sm text-slate-500">加载系统权限与审计日志...</div>;

  return (
    <div className="space-y-6 text-xs">
      <h1 className="text-xl font-extrabold text-slate-900">RBAC 角色权限、员工账号、操作审计与通知日志</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5"><Shield className="w-4 h-4 text-blue-600" /> RBAC 角色权限矩阵</h2>
          {data.roles.map((r: any) => (
            <div key={r.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <div className="font-bold text-slate-900">{r.name} <span className="font-mono text-blue-600">({r.code})</span></div>
              <div className="text-slate-500">{r.description}</div>
              <div className="flex flex-wrap gap-1 pt-1">
                {r.permissions.map((p: string) => (
                  <span key={p} className="px-1.5 py-0.5 rounded bg-white border text-[10px] font-mono text-slate-700">{p}</span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5"><UserPlus className="w-4 h-4 text-emerald-600" /> 后台员工账号 ({data.staff.length})</h2>
          <div className="space-y-1.5">
            {data.staff.map((st: any) => (
              <div key={st.id} className="flex justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="font-bold text-slate-900">{st.nickname}</span>
                  <span className="text-slate-500 ml-2">{st.email}</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">{st.role}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/admin/system/staff', { method: 'POST', body: staffForm });
              notify('员工账号创建成功', 'success');
              setStaffForm({ email: '', password: '', nickname: '', role: 'OPERATOR' });
              load();
            }}
            className="grid grid-cols-2 gap-2 pt-2 border-t"
          >
            <input required placeholder="邮箱" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="rounded-lg border px-2.5 py-1.5" />
            <input required placeholder="姓名/昵称" value={staffForm.nickname} onChange={(e) => setStaffForm({ ...staffForm, nickname: e.target.value })} className="rounded-lg border px-2.5 py-1.5" />
            <input required type="password" placeholder="初始密码" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="rounded-lg border px-2.5 py-1.5" />
            <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="rounded-lg border px-2.5 py-1.5">
              <option value="OPERATOR">运营人员 (OPERATOR)</option>
              <option value="SUPPORT">客服人员 (SUPPORT)</option>
              <option value="FINANCE">财务专员 (FINANCE)</option>
              <option value="ADMIN">超级管理员 (ADMIN)</option>
            </select>
            <button type="submit" className="col-span-2 py-2 rounded-xl bg-slate-900 text-white font-bold">新增后台人员</button>
          </form>
        </div>
      </div>

      {/* Operation & Export Audit Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card overflow-x-auto">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">安全操作与导出审计日志 ({data.auditLogs.length})</h2>
        <table className="w-full text-left">
          <thead className="bg-slate-50 border-b text-slate-500">
            <tr><th className="p-2">时间</th><th className="p-2">操作人 / 角色</th><th className="p-2">模块 / 动作</th><th className="p-2">目标对象</th><th className="p-2">脱敏摘要</th></tr>
          </thead>
          <tbody className="divide-y">
            {data.auditLogs.map((l: any) => (
              <tr key={l.id}>
                <td className="p-2 text-slate-400 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                <td className="p-2 font-semibold">{l.actor_name} ({l.actor_role})</td>
                <td className="p-2 font-mono text-blue-700">{l.module}:{l.action}</td>
                <td className="p-2 font-mono">{l.target_id}</td>
                <td className="p-2 text-slate-700">{l.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
