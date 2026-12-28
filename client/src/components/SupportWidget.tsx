import React, { useState } from 'react';
import { Headphones, Send, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

const QUICK_FAQS = [
  { q: '星石直充与数字收藏集支付后多久到账？', a: '支付回调成功后 3~15 秒内直发至您的《少女乐团派对!》礼物箱；若遇区服维护延迟，系统会自动指数退避重试或支持一键人工补发。' },
  { q: '简中限定 8 主唱徽章（吧唧）是盲盒吗？', a: '不是盲盒！官方独立站已全面开放单推角色直购，可直接选高松灯、户山香澄、凑友希那等单款或全 8 款端盒。' },
  { q: '5.5 周年磁带风流麻亚克力交通卡支持哪些城市？', a: '内置交通联合（T-Union）官方芯片，支持上海、北京、广州、深圳、成都等全国 330+ 城市地铁与公交刷卡。' },
  { q: '如何申请退款或修改谷子收货地址？', a: '未发货实体周边可提交工单改址或直接退款；已发货未拆封支持 7 天无理由退换；星石发货异常支持一键补发或全额退款。' },
];

export function SupportWidget() {
  const { user, setAuthModalOpen, notify, t } = useStore();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('ORDER');
  const [orderNo, setOrderNo] = useState('');
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      notify('请先登录账号后再提交售后工单', 'info');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/tickets', {
        method: 'POST',
        body: { category, orderNo: orderNo.trim() || undefined, subject, content },
      });
      notify(`工单 ${res.ticketNo} 已提交，可在个人中心查看客服回复`, 'success');
      setSubject('');
      setContent('');
      setOrderNo('');
      setOpen(false);
    } catch (err: any) {
      notify(err.message || '提交失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 hover:bg-[#E11D64] text-white shadow-xl border border-slate-700/60 transition-all text-xs font-semibold"
      >
        <Headphones className="w-4 h-4 text-rose-300" />
        <span>{t('support.floating')}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-end sm:p-6 bg-slate-950/45 backdrop-blur-[2px]">
          <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-5 py-4 bg-obsidian-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Headphones className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="font-bold text-sm">官方在线客服 & 售后工单</h3>
                  <p className="text-[11px] text-slate-400">7×24 智能问答 + 人工工单快速响应</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">高频自助问答</div>
                {QUICK_FAQS.map((f, i) => (
                  <details key={i} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <summary className="font-semibold text-slate-800 cursor-pointer">{f.q}</summary>
                    <p className="mt-1.5 text-slate-600 leading-relaxed">{f.a}</p>
                  </details>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-3">
                <div className="text-xs font-bold text-slate-800">转人工提交售后工单</div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="DELIVERY">未到账 / 补发申请</option>
                    <option value="REFUND">退款 / 退货咨询</option>
                    <option value="ADDRESS_CHANGE">实体订单改址</option>
                    <option value="ORDER">订单与发票咨询</option>
                    <option value="ACCOUNT">角色绑定问题</option>
                  </select>
                  <input
                    type="text"
                    value={orderNo}
                    onChange={(e) => setOrderNo(e.target.value)}
                    placeholder="关联订单号（选填）"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="问题概要（例如：实体订单申请修改地址）"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <textarea
                  required
                  rows={3}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="请详细描述您遇到的问题，客服将在工单中心与您实时沟通..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? '提交中...' : '提交工单'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
