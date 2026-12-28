import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, CreditCard, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import type { CurrencyCode } from '@shared/types';

interface Props {
  payment: {
    paymentNo: string;
    orderNo: string;
    channel: string;
    amountMinor: number;
    currency: CurrencyCode;
    expiresAt: string;
  } | null;
  onClose: () => void;
  onSuccess: (orderNo: string) => void;
}

const CHANNEL_BRAND: Record<string, { name: string; color: string; desc: string }> = {
  wechat: { name: '微信支付 WeChat Pay', color: 'bg-emerald-600', desc: '请使用微信扫一扫或点击下方沙盒回调模拟完成支付' },
  alipay: { name: '支付宝 Alipay', color: 'bg-sky-600', desc: '支付宝官方收银台 · 实时加密验签回调' },
  unionpay: { name: '中国银联 UnionPay', color: 'bg-indigo-700', desc: '银联云闪付 / 储蓄卡信用卡网关' },
  stripe: { name: 'Stripe Hosted Checkout', color: 'bg-violet-600', desc: 'PCI-DSS Level 1 Hosted Payment · Cards & Local Methods' },
  paypal: { name: 'PayPal Express', color: 'bg-blue-700', desc: 'PayPal Buyer Protection · Instant USD/EUR/JPY Settlement' },
  card: { name: 'Visa / Mastercard', color: 'bg-slate-800', desc: '3D-Secure Encrypted International Credit/Debit Card' },
  apple_pay: { name: 'Apple Pay', color: 'bg-black', desc: 'Biometric Tokenized Checkout (PCI-DSS)' },
  google_pay: { name: 'Google Pay', color: 'bg-blue-600', desc: 'Tokenized One-Tap Global Checkout' },
};

export function PaymentSandboxModal({ payment, onClose, onSuccess }: Props) {
  const { fmt, notify } = useStore();
  const [busy, setBusy] = useState(false);
  const [remainSec, setRemainSec] = useState(900);
  const [resultMsg, setResultMsg] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    if (!payment) return;
    setResultMsg(null);
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(payment.expiresAt).getTime() - Date.now()) / 1000));
      setRemainSec(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [payment]);

  if (!payment) return null;
  const brand = CHANNEL_BRAND[payment.channel] || CHANNEL_BRAND.wechat;
  const mins = String(Math.floor(remainSec / 60)).padStart(2, '0');
  const secs = String(remainSec % 60).padStart(2, '0');

  const triggerOutcome = async (outcome: 'SUCCEEDED' | 'FAILED' | 'DUPLICATE_PAY') => {
    setBusy(true);
    setResultMsg(null);
    try {
      const res = await apiRequest('/api/payments/sandbox/simulate', {
        method: 'POST',
        body: { paymentNo: payment.paymentNo, outcome },
      });
      if (outcome === 'FAILED') {
        setResultMsg({ type: 'err', text: '已模拟支付失败回调（订单保持待支付，可切换支付方式重试）' });
      } else if (outcome === 'DUPLICATE_PAY') {
        setResultMsg({
          type: 'warn',
          text: `重复支付风控触发成功！第一笔已完成发货，第二笔重复款项已自动生成原路退款单：${res.autoRefundNo || 'REF_DUP'}`,
        });
        notify('订单支付成功，且重复支付保护已自动拦截退款！', 'success');
        setTimeout(() => onSuccess(payment.orderNo), 1600);
      } else {
        setResultMsg({
          type: 'ok',
          text: `HMAC-SHA256 签名校验通过！支付流水 ${res.gatewayTradeNo} 已确认，正在直发履约...`,
        });
        notify('支付成功！商品已进入极速履约流程', 'success');
        setTimeout(() => onSuccess(payment.orderNo), 900);
      }
    } catch (e: any) {
      setResultMsg({ type: 'err', text: e.message || '支付回调失败' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className={`${brand.color} px-6 py-4 text-white flex items-center justify-between`}>
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5" />
            <div>
              <h3 className="font-bold text-base">{brand.name}</h3>
              <p className="text-[11px] opacity-85">BanG Dream! 官方商城安全收银台（沙盒联调模式）</p>
            </div>
          </div>
          <button onClick={onClose} className="opacity-80 hover:opacity-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-center pb-3 border-b border-slate-100">
            <div className="text-xs text-slate-500">应付金额 / Amount Due</div>
            <div className="text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
              {fmt(payment.amountMinor, payment.currency)}
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              超时自动关单倒计时：{mins}:{secs}
            </div>
          </div>

          <div className="text-xs space-y-1.5 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <div className="flex justify-between">
              <span className="text-slate-500">订单号</span>
              <span className="font-mono font-semibold text-slate-800">{payment.orderNo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">支付单号</span>
              <span className="font-mono text-slate-700">{payment.paymentNo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">回调签名</span>
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> HMAC-SHA256 强制验签
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-500 text-center">{brand.desc}</p>

          {resultMsg && (
            <div
              className={`rounded-xl p-3 text-xs font-medium flex items-start gap-2 ${
                resultMsg.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : resultMsg.type === 'warn'
                  ? 'bg-amber-50 text-amber-900 border border-amber-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {resultMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{resultMsg.text}</span>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={busy || remainSec === 0}
              onClick={() => triggerOutcome('SUCCEEDED')}
              className="w-full py-3 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] disabled:bg-slate-300 text-white text-sm font-bold shadow-md transition-colors"
            >
              {busy ? '正在签名回调并触发发货...' : '确认支付成功（触发签名回调 + 自动发货）'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerOutcome('FAILED')}
                className="py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-600 text-xs font-semibold"
              >
                模拟支付失败
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerOutcome('DUPLICATE_PAY')}
                className="py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold"
              >
                模拟重复支付(测防重退款)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
