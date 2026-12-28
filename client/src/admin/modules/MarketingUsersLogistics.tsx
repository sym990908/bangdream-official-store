import React, { useEffect, useState } from 'react';
import { Ban, KeyRound, Plus, ShieldAlert, Trash2, Truck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useStore } from '../../context/StoreContext';

export function AdminMarketing() {
  const { notify } = useStore();
  const [data, setData] = useState<any>({ coupons: [], promoBatches: [] });
  const [cpnForm, setCpnForm] = useState({ code: '', titleZh: '', siteCode: 'cn', discountType: 'FIXED', discountValue: '1500', minSpendMinor: '8000', totalQuota: '500' });
  const [cdkForm, setCdkForm] = useState({ title: '运营活动直发兑换码', count: '10', itemName: '星穹晶石', quantity: '500' });

  const load = () => {
    apiRequest('/api/admin/marketing').then(setData).catch(() => {});
  };
  useEffect(load, []);

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/coupons', {
      method: 'POST',
      body: {
        ...cpnForm,
        discountValue: Number(cpnForm.discountValue),
        minSpendMinor: Number(cpnForm.minSpendMinor),
        totalQuota: Number(cpnForm.totalQuota),
      },
    });
    notify('优惠券创建成功！', 'success');
    setCpnForm({ code: '', titleZh: '', siteCode: 'cn', discountType: 'FIXED', discountValue: '1500', minSpendMinor: '8000', totalQuota: '500' });
    load();
  };

  const createPromoCdk = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/api/admin/promo-cdks', {
      method: 'POST',
      body: { ...cdkForm, count: Number(cdkForm.count), quantity: Number(cdkForm.quantity) },
    });
    notify(`批次 ${res.batchNo} 生成成功，共 ${res.codes.length} 枚防猜解 CDK！`, 'success');
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold text-slate-900">营销优惠券与 CDK 兑换码批次管理</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={createCoupon} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 text-xs">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5"><Plus className="w-4 h-4 text-blue-600" /> 新建商城优惠券</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <input required placeholder="券码 (如 SUMMER15)" value={cpnForm.code} onChange={(e) => setCpnForm({ ...cpnForm, code: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
            <select value={cpnForm.siteCode} onChange={(e) => setCpnForm({ ...cpnForm, siteCode: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2">
              <option value="cn">中国大陆站 (CNY)</option>
              <option value="global">海外站 (USD)</option>
            </select>
            <input required placeholder="优惠券标题 (如 满80减15)" value={cpnForm.titleZh} onChange={(e) => setCpnForm({ ...cpnForm, titleZh: e.target.value })} className="col-span-2 rounded-xl border border-slate-300 px-3 py-2" />
            <input type="number" placeholder="面额(分) 或 折扣%" value={cpnForm.discountValue} onChange={(e) => setCpnForm({ ...cpnForm, discountValue: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
            <input type="number" placeholder="门槛金额(分)" value={cpnForm.minSpendMinor} onChange={(e) => setCpnForm({ ...cpnForm, minSpendMinor: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold">发布优惠券</button>
        </form>

        <form onSubmit={createPromoCdk} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 text-xs">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5"><KeyRound className="w-4 h-4 text-emerald-600" /> 批量生成活动 CDK 兑换码</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <input required placeholder="批次名称" value={cdkForm.title} onChange={(e) => setCdkForm({ ...cdkForm, title: e.target.value })} className="col-span-2 rounded-xl border border-slate-300 px-3 py-2" />
            <input type="number" placeholder="生成数量" value={cdkForm.count} onChange={(e) => setCdkForm({ ...cdkForm, count: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
            <input placeholder="奖励道具名" value={cdkForm.itemName} onChange={(e) => setCdkForm({ ...cdkForm, itemName: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
            <input type="number" placeholder="道具数量" value={cdkForm.quantity} onChange={(e) => setCdkForm({ ...cdkForm, quantity: e.target.value })} className="col-span-2 rounded-xl border border-slate-300 px-3 py-2" />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">生成加密随机 CDK 批次</button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">现有优惠券 ({data.coupons.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {data.coupons.map((c: any) => (
            <div key={c.id} className="rounded-xl border border-slate-200 p-3 flex justify-between items-center">
              <div>
                <div className="font-bold text-slate-900">{c.title['zh-CN']} <span className="font-mono text-blue-600">[{c.code}]</span></div>
                <div className="text-slate-500 mt-0.5">站点：{c.site_code.toUpperCase()} · 已领 {c.claimed_count}/{c.total_quota}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">{c.status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">CDK 兑换码批次 ({data.promoBatches.length})</h2>
        {data.promoBatches.map((b: any) => (
          <div key={b.id} className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex justify-between font-bold text-slate-900">
              <span>{b.title} ({b.batch_no})</span>
              <span>已兑换 {b.redeemed_count} / {b.total_count}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(b.codes || []).map((c: any) => (
                <span key={c.code} className={`px-2 py-0.5 rounded font-mono text-[11px] border ${c.status === 'UNUSED' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-100 border-slate-200 text-slate-400 line-through'}`}>
                  {c.code}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminUsers() {
  const { notify } = useStore();
  const [data, setData] = useState<any>({ users: [], blacklist: [] });
  const [blk, setBlk] = useState({ targetType: 'IP', targetValue: '', reason: '高频刷单风控拦截' });

  const load = () => {
    apiRequest('/api/admin/users').then(setData).catch(() => {});
  };
  useEffect(load, []);

  const toggleBan = async (u: any) => {
    const next = u.status === 'ACTIVE' ? 'BANNED' : 'ACTIVE';
    await apiRequest(`/api/admin/users/${u.id}/status`, { method: 'PATCH', body: { status: next } });
    notify(`用户 ${u.nickname} 已变更为 ${next}`, 'info');
    load();
  };

  const addBlacklist = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/risk/blacklist', { method: 'POST', body: blk });
    notify('已加入风控黑名单，实时拦截下单与登录', 'success');
    setBlk({ ...blk, targetValue: '' });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold text-slate-900">用户列表、游戏角色绑定与风控黑名单</h1>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card overflow-x-auto">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">注册玩家用户 ({data.users.length})</h2>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b text-slate-500">
            <tr>
              <th className="p-2.5">用户昵称 / 脱敏联系</th>
              <th className="p-2.5">实名与防沉迷</th>
              <th className="p-2.5">绑定游戏角色</th>
              <th className="p-2.5">状态</th>
              <th className="p-2.5">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.users.map((u: any) => (
              <tr key={u.id}>
                <td className="p-2.5">
                  <div className="font-bold text-slate-900">{u.nickname}</div>
                  <div className="text-slate-400">{u.emailMasked} {u.phoneMasked}</div>
                </td>
                <td className="p-2.5">
                  <div>{u.realNameVerified ? `已实名 (${u.ageGroup})` : '未实名'}</div>
                  <div className="text-slate-400">月虚拟消费：¥{(u.monthlyVirtualSpendCny / 100).toFixed(2)}</div>
                </td>
                <td className="p-2.5 space-y-0.5">
                  {(u.bindings || []).map((b: any, i: number) => (
                    <div key={i} className="text-[11px]">{b.server_name} · {b.character_name} (UID {b.character_uid})</div>
                  ))}
                </td>
                <td className="p-2.5">
                  <span className={`px-2 py-0.5 rounded-full font-bold ${u.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                    {u.status}
                  </span>
                </td>
                <td className="p-2.5">
                  <button onClick={() => toggleBan(u)} className="px-3 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold flex items-center gap-1">
                    <Ban className="w-3.5 h-3.5" /> {u.status === 'ACTIVE' ? '封禁' : '解封'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4 text-xs">
        <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-rose-600" /> 风控黑名单（实时拦截下单 / 防刷单防羊毛党）
        </h2>
        <form onSubmit={addBlacklist} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select value={blk.targetType} onChange={(e) => setBlk({ ...blk, targetType: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2">
            <option value="IP">IP 地址</option>
            <option value="PHONE">手机号</option>
            <option value="CHARACTER_UID">游戏角色 UID</option>
            <option value="USER">用户 ID</option>
          </select>
          <input required placeholder="封控目标值 (如 192.168.1.99)" value={blk.targetValue} onChange={(e) => setBlk({ ...blk, targetValue: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          <input required placeholder="封控原因" value={blk.reason} onChange={(e) => setBlk({ ...blk, reason: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
          <button type="submit" className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold py-2">添加风控封禁</button>
        </form>
        <div className="space-y-2">
          {data.blacklist.length === 0 ? (
            <div className="text-slate-400">当前无生效黑名单规则。</div>
          ) : (
            data.blacklist.map((item: any) => (
              <div key={item.id} className="flex items-center justify-between p-3 rounded-xl bg-rose-50/50 border border-rose-200">
                <div>
                  <span className="font-bold text-rose-800 mr-2">[{item.target_type}] {item.target_value}</span>
                  <span className="text-slate-600">{item.reason}</span>
                </div>
                <button
                  onClick={async () => {
                    await apiRequest(`/api/admin/risk/blacklist/${item.id}`, { method: 'DELETE' });
                    notify('已移除黑名单', 'info');
                    load();
                  }}
                  className="text-rose-600 hover:text-rose-800"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminLogistics() {
  const { notify } = useStore();
  const [data, setData] = useState<any>({ templates: [], carriers: [] });
  const load = () => {
    apiRequest('/api/admin/logistics').then(setData).catch(() => {});
  };
  useEffect(load, []);

  const saveTpl = async (tpl: any) => {
    const baseFee = Number(window.prompt(`设置基础运费（${tpl.currency} 分/minor units）：`, String(tpl.base_fee_minor)));
    if (Number.isNaN(baseFee)) return;
    const freeTh = Number(window.prompt(`设置满包邮门槛（${tpl.currency} 分/minor units）：`, String(tpl.free_threshold_minor)));
    if (Number.isNaN(freeTh)) return;
    await apiRequest(`/api/admin/logistics/templates/${tpl.id}`, {
      method: 'PUT',
      body: { baseFeeMinor: baseFee, freeThresholdMinor: freeTh, estimatedDays: tpl.estimated_days, active: true },
    });
    notify('运费模板已更新！', 'success');
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold text-slate-900">运费模板、满包邮规则与物流承运商配置</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.templates.map((t: any) => (
          <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-600" /> {t.name['zh-CN']}
              </div>
              <span className="uppercase px-2 py-0.5 rounded bg-slate-100 font-bold">{t.site_code}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-3">
              <div>基础运费：<strong>{(t.base_fee_minor / 100).toFixed(2)} {t.currency}</strong></div>
              <div>满额包邮：<strong>{(t.free_threshold_minor / 100).toFixed(2)} {t.currency}</strong></div>
              <div>预计时效：<strong>{t.estimated_days}</strong></div>
              <div>覆盖区域：<strong>{t.regions.join(', ')}</strong></div>
            </div>
            <p className="text-slate-500">关税说明：{t.tariffNotice['zh-CN']}</p>
            <button onClick={() => saveTpl(t)} className="px-4 py-1.5 rounded-xl bg-slate-900 text-white font-bold">修改运费与包邮门槛</button>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3">已对接物流公司</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {data.carriers.map((c: any) => (
            <div key={c.id} className="rounded-xl border border-slate-200 p-3">
              <div className="font-bold text-slate-900">{c.name}</div>
              <div className="font-mono text-slate-500 mt-0.5">{c.code} · {c.site_code.toUpperCase()}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
