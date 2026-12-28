import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Gamepad2,
  MapPin,
  Plus,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { PaymentSandboxModal } from '../components/PaymentSandboxModal';

const CHANNEL_LABELS: Record<string, { label: string; sub: string }> = {
  wechat: { label: '微信支付 WeChat Pay', sub: '扫码/免密快捷支付' },
  alipay: { label: '支付宝 Alipay', sub: '花呗 / 余额宝 / 银行卡' },
  unionpay: { label: '中国银联 UnionPay', sub: '云闪付 / 储蓄卡 / 信用卡' },
  stripe: { label: 'Stripe Checkout', sub: 'PCI-DSS Hosted Global Cards' },
  paypal: { label: 'PayPal', sub: 'Instant Buyer Protection' },
  card: { label: 'Credit / Debit Card', sub: 'Visa / Mastercard / JCB' },
  apple_pay: { label: 'Apple Pay', sub: 'Touch ID / Face ID' },
  google_pay: { label: 'Google Pay', sub: 'Fast Tokenized Checkout' },
};

export function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    siteCode,
    currency,
    bootstrap,
    user,
    bindings,
    cartItems,
    setAuthModalOpen,
    setBindModalOpen,
    refreshAuth,
    refreshCart,
    loc,
    fmt,
    t,
    notify,
  } = useStore();

  const directSkuId = searchParams.get('skuId');
  const directQty = Number(searchParams.get('qty') || 1);
  const fromCart = searchParams.get('fromCart') === '1' || !directSkuId;

  const itemsPayload = useMemo(() => {
    if (directSkuId) return [{ skuId: directSkuId, quantity: Math.max(1, directQty) }];
    return cartItems
      .filter((i) => i.isValid && i.selected)
      .map((i) => ({ skuId: i.skuId, quantity: i.quantity }));
  }, [directSkuId, directQty, cartItems]);

  const [addresses, setAddresses] = useState<any[]>([]);
  const [userCoupons, setUserCoupons] = useState<any[]>([]);
  const [selectedBindingId, setSelectedBindingId] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [selectedUserCouponId, setSelectedUserCouponId] = useState('');
  const [countryCode, setCountryCode] = useState(siteCode === 'cn' ? 'CN' : 'US');
  const [paymentChannel, setPaymentChannel] = useState('');
  const [confirmCharacter, setConfirmCharacter] = useState(true);
  const [preview, setPreview] = useState<any>(null);
  const [previewErr, setPreviewErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activePayment, setActivePayment] = useState<any>(null);

  // Inline CN real-name verification form
  const [rnName, setRnName] = useState('');
  const [rnIdCard, setRnIdCard] = useState('');

  // Inline new address form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [newAddr, setNewAddr] = useState({
    recipientName: '',
    phone: '',
    countryCode: siteCode === 'cn' ? 'CN' : 'US',
    countryName: siteCode === 'cn' ? '中国大陆' : 'United States',
    stateProvince: '',
    city: '',
    district: '',
    addressLine1: '',
    postalCode: '',
  });

  const idempotencyKey = useMemo(() => `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`, [
    JSON.stringify(itemsPayload),
    selectedUserCouponId,
    selectedAddressId,
    selectedBindingId,
    siteCode,
    currency,
  ]);

  useEffect(() => {
    if (bootstrap?.site?.paymentChannels?.length) {
      setPaymentChannel((prev) =>
        bootstrap.site.paymentChannels.includes(prev as any) ? prev : bootstrap.site.paymentChannels[0]
      );
    }
    setCountryCode(siteCode === 'cn' ? 'CN' : 'US');
  }, [siteCode, bootstrap?.site]);

  useEffect(() => {
    if (bindings.length > 0 && !selectedBindingId) {
      const def = bindings.find((b) => b.isDefault) || bindings[0];
      setSelectedBindingId(def.id);
    }
  }, [bindings, selectedBindingId]);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ addresses: any[] }>('/api/addresses', { siteCode }).then((res) => {
      const list = res.addresses || [];
      setAddresses(list);
      if (list.length > 0 && !selectedAddressId) {
        const match = list.find((a) => (siteCode === 'cn' ? a.country_code === 'CN' : a.country_code !== 'CN')) || list[0];
        setSelectedAddressId(match.id);
        setCountryCode(match.country_code);
      }
    });
    apiRequest<{ coupons: any[] }>('/api/user/coupons', { siteCode }).then((res) => {
      setUserCoupons((res.coupons || []).filter((c) => c.status === 'UNUSED' && c.siteCode === siteCode));
    });
  }, [user, siteCode]);

  useEffect(() => {
    if (!user || itemsPayload.length === 0) return;
    setPreviewErr('');
    apiRequest('/api/orders/preview', {
      method: 'POST',
      siteCode,
      body: {
        items: itemsPayload,
        userCouponId: selectedUserCouponId || undefined,
        addressId: selectedAddressId || undefined,
        bindingId: selectedBindingId || undefined,
        currency,
        countryCode,
      },
    })
      .then((res) => setPreview(res))
      .catch((e: any) => {
        setPreview(null);
        setPreviewErr(e.message || '订单计算失败');
      });
  }, [user, itemsPayload, selectedUserCouponId, selectedAddressId, selectedBindingId, currency, countryCode, siteCode]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-lg font-bold text-slate-900">请先登录账号后再确认订单</h2>
        <button type="button" onClick={() => setAuthModalOpen(true)} className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold">
          立即登录
        </button>
      </div>
    );
  }

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/addresses', { method: 'POST', body: { ...newAddr, isDefault: true } });
      const created = res.address;
      setAddresses((prev) => [created, ...prev]);
      setSelectedAddressId(created.id);
      setCountryCode(created.country_code);
      setShowAddrForm(false);
      notify('收货地址已添加', 'success');
    } catch (err: any) {
      notify(err.message || '保存地址失败', 'error');
    }
  };

  const handleRealNameVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/real-name', {
        method: 'POST',
        body: { realName: rnName, idCardNumber: rnIdCard },
      });
      await refreshAuth();
      notify('实名认证已完成！', 'success');
    } catch (err: any) {
      notify(err.message || '实名认证失败', 'error');
    }
  };

  const handleSubmitOrder = async () => {
    if (!preview) return;
    if (preview.hasVirtual && !selectedBindingId) {
      notify('请先绑定接收虚拟商品的游戏角色 UID', 'error');
      setBindModalOpen(true);
      return;
    }
    if (preview.hasVirtual && !confirmCharacter) {
      notify('请勾选确认接收游戏角色信息无误', 'error');
      return;
    }
    if (preview.hasPhysical && !selectedAddressId) {
      notify('请先选择或填写实体商品收货地址', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const orderRes = await apiRequest('/api/orders', {
        method: 'POST',
        siteCode,
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          items: itemsPayload,
          userCouponId: selectedUserCouponId || undefined,
          addressId: selectedAddressId || undefined,
          bindingId: selectedBindingId || undefined,
          currency,
          countryCode,
          paymentChannel,
          fromCart,
        },
      });
      if (fromCart) await refreshCart();

      const payRes = await apiRequest('/api/payments/create', {
        method: 'POST',
        siteCode,
        body: { orderNo: orderRes.order.orderNo, channel: paymentChannel },
      });
      setActivePayment(payRes);
    } catch (err: any) {
      notify(err.message || '下单失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const channels = bootstrap?.site?.paymentChannels || (siteCode === 'cn' ? ['wechat', 'alipay', 'unionpay'] : ['stripe', 'paypal', 'card', 'apple_pay', 'google_pay']);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-slate-900">{t('checkout.title')}</h1>
        <span className="text-xs px-3 py-1 rounded-full bg-slate-900 text-white font-semibold">
          {siteCode === 'cn' ? '🇨🇳 中国大陆站结算 (CNY)' : `🌐 Global Overseas Checkout (${currency})`}
        </span>
      </div>

      {previewErr && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700 font-medium">
          {previewErr}
        </div>
      )}

      {itemsPayload.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          没有待结算商品，请返回商城挑选商品。
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form Sections */}
          <div className="lg:col-span-8 space-y-5">
            {/* 1. Virtual Goods Bound Character Verification (Mandatory per PRD 4.1.3) */}
            {preview?.hasVirtual && (
              <section className="bg-white rounded-2xl border border-blue-200 shadow-card p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4 text-blue-600" />
                    {t('checkout.character')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setBindModalOpen(true)}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    + 绑定新角色
                  </button>
                </div>

                {bindings.length === 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between gap-3">
                    <span className="text-xs text-amber-900 font-medium">您尚未绑定游戏角色，虚拟道具无法直发，请先绑定 UID。</span>
                    <button type="button" onClick={() => setBindModalOpen(true)} className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold shrink-0">
                      立即绑定
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {bindings.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBindingId(b.id)}
                        className={`p-3 rounded-xl border-2 text-left transition-all ${
                          selectedBindingId === b.id ? 'border-blue-600 bg-blue-50/70' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between">
                          <span>{b.characterName} (Lv.{b.characterLevel})</span>
                          {selectedBindingId === b.id && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{b.serverName} · UID {b.characterUid}</div>
                      </button>
                    ))}
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmCharacter}
                    onChange={(e) => setConfirmCharacter(e.target.checked)}
                    className="accent-blue-600 w-4 h-4"
                  />
                  <span>我已核对以上区服与角色 UID 无误，知悉虚拟商品直发入账后不支持跨服转移。</span>
                </label>
              </section>
            )}

            {/* 2. CN Anti-Addiction & Real-Name Compliance Gate */}
            {preview?.antiAddictionCheck && !preview.antiAddictionCheck.ok && (
              <section className="bg-amber-50 rounded-2xl border border-amber-300 p-5 space-y-3">
                <div className="flex items-start gap-2.5 text-amber-950">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold">国内合规防沉迷校验拦截</h3>
                    <p className="text-xs mt-1">{preview.antiAddictionCheck.message}</p>
                  </div>
                </div>
                {preview.antiAddictionCheck.code === 'REAL_NAME_REQUIRED' && (
                  <form onSubmit={handleRealNameVerify} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <input
                      type="text"
                      required
                      value={rnName}
                      onChange={(e) => setRnName(e.target.value)}
                      placeholder="真实姓名"
                      className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={rnIdCard}
                      onChange={(e) => setRnIdCard(e.target.value)}
                      placeholder="18位身份证号(如310101199801011234)"
                      className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs"
                    />
                    <button type="submit" className="py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">
                      立即实名认证
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* 3. Physical Shipping Address & Cross-Border Tariff Notice */}
            {preview?.hasPhysical && (
              <section className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-600" />
                    {t('checkout.address')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowAddrForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> 新增收货地址
                  </button>
                </div>

                {addresses.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => { setSelectedAddressId(addr.id); setCountryCode(addr.country_code); }}
                        className={`p-3 rounded-xl border-2 text-left transition-all ${
                          selectedAddressId === addr.id ? 'border-blue-600 bg-blue-50/70' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 flex justify-between">
                          <span>{addr.recipient_name} · {addr.phone}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100">{addr.country_code}</span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">
                          {addr.country_name} {addr.state_province} {addr.city} {addr.district} {addr.address_line1} {addr.postal_code}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {showAddrForm && (
                  <form onSubmit={handleSaveAddress} className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input required placeholder="收件人姓名" value={newAddr.recipientName} onChange={(e) => setNewAddr({ ...newAddr, recipientName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 bg-white" />
                    <input required placeholder="联系电话 (含国际区号)" value={newAddr.phone} onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 bg-white" />
                    <select
                      value={newAddr.countryCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        const names: Record<string, string> = { CN: '中国大陆', US: 'United States', GB: 'United Kingdom', DE: 'Germany', JP: 'Japan', SG: 'Singapore', AU: 'Australia' };
                        setNewAddr({ ...newAddr, countryCode: code, countryName: names[code] || code });
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="CN">中国大陆 (CN)</option>
                      <option value="US">United States (US)</option>
                      <option value="GB">United Kingdom (GB)</option>
                      <option value="DE">Germany (DE)</option>
                      <option value="JP">Japan (JP)</option>
                      <option value="SG">Singapore (SG)</option>
                      <option value="AU">Australia (AU)</option>
                    </select>
                    <input required placeholder="省 / 州 (State / Province)" value={newAddr.stateProvince} onChange={(e) => setNewAddr({ ...newAddr, stateProvince: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 bg-white" />
                    <input required placeholder="城市 (City)" value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 bg-white" />
                    <input placeholder="邮编 (Postal Code)" value={newAddr.postalCode} onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 bg-white" />
                    <input required placeholder="详细街道门牌地址" value={newAddr.addressLine1} onChange={(e) => setNewAddr({ ...newAddr, addressLine1: e.target.value })} className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 bg-white" />
                    <button type="submit" className="sm:col-span-2 py-2 rounded-lg bg-slate-900 text-white font-bold">保存并使用此地址</button>
                  </form>
                )}

                {preview.shippingTemplate && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 flex items-start gap-2">
                    <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-slate-800">
                        {loc(preview.shippingTemplate.name)} · 预计 {preview.shippingTemplate.estimatedDays} 送达
                      </div>
                      <p className="mt-0.5">{loc(preview.shippingTemplate.tariffNotice)}</p>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 4. Global Tax Country Selector (when Global site) */}
            {siteCode === 'global' && (
              <section className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Tax Region / VAT & GST Calculation</h2>
                  <p className="text-xs text-slate-500">Overseas orders calculate local VAT/GST automatically based on billing/shipping country.</p>
                </div>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white"
                >
                  {(bootstrap?.taxRates || []).filter((tr) => tr.country_code !== 'CN').map((tr) => (
                    <option key={tr.country_code} value={tr.country_code}>
                      {tr.country_name} ({(tr.rate_bps / 100).toFixed(2)}%)
                    </option>
                  ))}
                </select>
              </section>
            )}

            {/* 5. Order Items List */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">商品清单</h2>
              {(preview?.resolvedItems || []).map((it: any) => (
                <div key={it.sku.id} className="flex items-center gap-3.5 py-2.5 border-b border-slate-100 last:border-0">
                  <img src={it.product.images[0]} alt="" className="w-16 h-16 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{loc(it.product.title)}</div>
                    <div className="text-xs text-slate-500">{loc(it.sku.name)}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-sm font-extrabold text-slate-900">{fmt(it.unitPriceMinor, preview.currency)}</div>
                    <div className="text-xs text-slate-400">× {it.quantity}</div>
                  </div>
                </div>
              ))}
            </section>

            {/* 6. Payment Method Selection */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3.5">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-600" />
                {t('checkout.payment')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {channels.map((ch) => {
                  const meta = CHANNEL_LABELS[ch] || { label: ch, sub: '' };
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setPaymentChannel(ch)}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all flex items-center justify-between ${
                        paymentChannel === ch ? 'border-blue-600 bg-blue-50/70' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900">{meta.label}</div>
                        <div className="text-[11px] text-slate-500">{meta.sub}</div>
                      </div>
                      {paymentChannel === ch && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Summary Sidebar */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4 sticky top-28">
            <h2 className="text-base font-extrabold text-slate-900">费用明细</h2>

            {/* Coupon Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-orange-500" /> {t('checkout.coupon')}
              </label>
              <select
                value={selectedUserCouponId}
                onChange={(e) => setSelectedUserCouponId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                <option value="">不使用优惠券 ({userCoupons.length} 张可用)</option>
                {userCoupons.map((uc) => (
                  <option key={uc.id} value={uc.id}>
                    {loc(uc.title)} [{uc.code}]
                  </option>
                ))}
              </select>
            </div>

            {preview && (
              <div className="space-y-2.5 text-sm border-t border-slate-100 pt-3 tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>{t('checkout.subtotal')}</span>
                  <span>{fmt(preview.subtotalMinor, preview.currency)}</span>
                </div>
                {preview.discountMinor > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>{t('checkout.discount')}</span>
                    <span>-{fmt(preview.discountMinor, preview.currency)}</span>
                  </div>
                )}
                {preview.hasPhysical && (
                  <div className="flex justify-between text-slate-600">
                    <span>{t('checkout.shipping')}</span>
                    <span>
                      {preview.freeShippingApplied ? (
                        <span className="text-emerald-600 font-bold">{t('checkout.freeShipping')}</span>
                      ) : (
                        fmt(preview.shippingMinor, preview.currency)
                      )}
                    </span>
                  </div>
                )}
                {preview.taxMinor > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{t('checkout.tax')} ({(preview.taxRateBps / 100).toFixed(2)}%)</span>
                    <span>{fmt(preview.taxMinor, preview.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline border-t border-slate-200 pt-3">
                  <span className="font-bold text-slate-900">{t('checkout.total')}</span>
                  <span className="text-2xl font-extrabold text-orange-600">{fmt(preview.totalMinor, preview.currency)}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!preview || submitting || !preview.antiAddictionCheck?.ok}
              onClick={handleSubmitOrder}
              className="w-full py-3.5 rounded-xl bg-[#FF2E7E] hover:bg-[#E61E6B] disabled:bg-slate-300 text-white text-sm font-bold shadow-lg shadow-pink-500/25 transition-all"
            >
              {submitting ? '正在创建订单...' : t('checkout.submit')}
            </button>

            <p className="text-[11px] text-slate-400 flex items-start gap-1.5 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>已启用幂等防重下单与15分钟超时自动关单释放库存机制。</span>
            </p>
          </div>
        </div>
      )}

      <PaymentSandboxModal
        payment={activePayment}
        onClose={() => {
          setActivePayment(null);
          navigate('/account?tab=orders');
        }}
        onSuccess={() => {
          setActivePayment(null);
          navigate('/account?tab=orders');
        }}
      />
    </div>
  );
}
