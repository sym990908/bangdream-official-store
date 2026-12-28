import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Flame,
  Gamepad2,
  Gift,
  KeyRound,
  Minus,
  Package,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import type { Product, ProductSku } from '@shared/types';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const {
    siteCode,
    loc,
    fmt,
    skuPrice,
    skuOrigPrice,
    t,
    user,
    defaultBinding,
    setAuthModalOpen,
    setBindModalOpen,
    refreshCart,
    notify,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedSku, setSelectedSku] = useState<ProductSku | null>(null);
  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<'usage' | 'delivery' | 'faq'>('usage');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ product: Product }>(`/api/products/${slug}`, { siteCode })
      .then((res) => {
        setProduct(res.product);
        setSelectedSku(res.product.skus[0] || null);
        setActiveImg(0);
        setQty(1);
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [slug, siteCode]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="h-96 rounded-3xl bg-slate-200/70 animate-pulse" />
      </div>
    );
  }

  if (!product || !selectedSku) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-slate-800">商品不存在或已下架</h2>
        <Link to="/catalog" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold">
          返回商城首页
        </Link>
      </div>
    );
  }

  const price = skuPrice(selectedSku);
  const orig = skuOrigPrice(selectedSku);
  const discountPct = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
  const needsCharacter = product.productType === 'VIRTUAL_ITEM' || product.productType === 'BUNDLE';

  const handleAddToCart = async () => {
    if (!user) {
      setAuthModalOpen(true);
      notify('请先登录账号再加入购物车', 'info');
      return;
    }
    setAdding(true);
    try {
      await apiRequest('/api/cart', {
        method: 'POST',
        body: { productId: product.id, skuId: selectedSku.id, quantity: qty },
      });
      await refreshCart();
      notify(`已添加 ${qty} 件至购物车`, 'success');
    } catch (e: any) {
      notify(e.message || '加入购物车失败', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = () => {
    if (!user) {
      setAuthModalOpen(true);
      notify('请先登录账号再立即购买', 'info');
      return;
    }
    navigate(`/checkout?skuId=${encodeURIComponent(selectedSku.id)}&qty=${qty}`);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-10 pb-24 md:pb-12">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-slate-400">
        <Link to="/" className="hover:text-slate-900">商城首页</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={`/catalog?type=${product.productType}`} className="hover:text-slate-900">
          {product.categoryName ? loc(product.categoryName) : product.productType}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-slate-700 font-medium truncate">{loc(product.title)}</span>
      </nav>

      {/* Main Gallery Conversion Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Studio Gallery */}
        <div className="lg:col-span-6 space-y-3.5">
          <div className="aspect-square rounded-[28px] bg-[#F7F8FA] border border-slate-200/75 overflow-hidden relative shadow-sm">
            <img
              src={product.images[activeImg] || product.images[0]}
              alt={loc(product.title)}
              className="w-full h-full object-cover"
            />
            {product.isFlashSale && (
              <span className="absolute top-4 left-4 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E11D64] text-white text-xs font-semibold shadow-sm">
                <Flame className="w-3.5 h-3.5" />
                限时特惠 {discountPct > 0 ? `立省 ${discountPct}%` : ''}
              </span>
            )}
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto">
              {product.images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImg(i)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden border-2 shrink-0 transition-all ${
                    activeImg === i ? 'border-[#E11D64]' : 'border-slate-200 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Pricing, SKU, Limits, Character Binding & CTA */}
        <div className="lg:col-span-6 flex flex-col space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                {product.productType === 'PHYSICAL' ? <Package className="w-3.5 h-3.5" /> : product.productType === 'CDK' ? <KeyRound className="w-3.5 h-3.5" /> : product.productType === 'BUNDLE' ? <Gift className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                {product.productType === 'PHYSICAL'
                  ? t('product.physicalShip')
                  : product.productType === 'CDK'
                  ? t('product.cdkInstant')
                  : t('product.instantDelivery')}
              </span>
              {product.gameName && (
                <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold">
                  {loc(product.gameName)}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
              {loc(product.title)}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">{loc(product.subtitle)}</p>
          </div>

          {/* Price Panel */}
          <div className="rounded-2xl bg-[#FAFAFC] border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-baseline gap-2.5 tabular-nums">
              <span className="text-3xl font-bold text-[#E11D64] tracking-tight">
                {fmt(price)}
              </span>
              {orig > price && (
                <span className="text-sm text-slate-400 line-through">{fmt(orig)}</span>
              )}
              {discountPct > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-[#E11D64] border border-rose-200 text-xs font-bold">
                  省 {discountPct}%
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600 space-x-3 tabular-nums">
              <span>{t('product.sold')} <strong>{product.salesCount.toLocaleString()}</strong></span>
              <span>|</span>
              <span>
                {t('product.stock')}{' '}
                <strong className={selectedSku.stock < 20 ? 'text-rose-600' : 'text-emerald-700'}>
                  {selectedSku.stock}
                </strong>
                {product.productType === 'CDK' && ' (加密卡密池可用)'}
              </span>
            </div>
          </div>

          {/* Purchase Limit & Risk Badges (PRD 4.1.2 & 4.1.3) */}
          {(product.limitPerAccount > 0 || product.limitPerCharacter > 0) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-semibold flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> 限购规则：
              </span>
              {product.limitPerAccount > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                  每账号限购 {product.limitPerAccount} 件
                </span>
              )}
              {product.limitPerCharacter > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                  每游戏角色限购 {product.limitPerCharacter} 件
                </span>
              )}
              {product.limitPerPhone > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-medium">
                  同手机号限购 {product.limitPerPhone} 件
                </span>
              )}
            </div>
          )}

          {/* SKU Selector */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-700">选择规格 / 档位：</div>
            <div className="flex flex-wrap gap-2.5">
              {product.skus.map((sku) => {
                const active = sku.id === selectedSku.id;
                return (
                  <button
                    key={sku.id}
                    type="button"
                    onClick={() => { setSelectedSku(sku); setQty(1); }}
                    className={`px-4 py-2.5 rounded-xl text-left border-2 transition-all ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 text-blue-950 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-bold">{loc(sku.name)}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {fmt(skuPrice(sku))} · 库存 {sku.stock}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Virtual Item / Bundle Payload Breakdown */}
          {selectedSku.gameItemPayload.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="text-xs font-bold text-slate-700">本规格内含直发游戏物品清单：</div>
              <div className="flex flex-wrap gap-2">
                {selectedSku.gameItemPayload.map((it, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    {loc(it.itemName)} × {it.quantity * qty}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bound Character Status for Virtual/Bundle Items */}
          {needsCharacter && (
            <div className="rounded-xl bg-blue-50/60 border border-blue-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Gamepad2 className="w-5 h-5 text-blue-600 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-slate-800">
                    {defaultBinding
                      ? `直发角色：${defaultBinding.characterName}（UID ${defaultBinding.characterUid}）`
                      : '尚未绑定接收游戏角色 UID'}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {defaultBinding
                      ? `${defaultBinding.serverName} · Lv.${defaultBinding.characterLevel}`
                      : '购买虚拟道具/礼包需先绑定角色，支付后自动直发游戏邮箱'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBindModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-white border border-blue-300 hover:bg-blue-600 hover:text-white text-blue-700 text-xs font-bold transition-colors"
              >
                {defaultBinding ? '切换角色' : '立即绑定角色'}
              </button>
            </div>
          )}

          {/* Quantity + Desktop Action Buttons */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="p-2.5 hover:bg-slate-100 text-slate-600"
                aria-label="减少数量"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-bold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(selectedSku.stock, product.limitPerAccount > 0 ? product.limitPerAccount : 99, q + 1))}
                className="p-2.5 hover:bg-slate-100 text-slate-600"
                aria-label="增加数量"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 flex items-center gap-3 min-w-[240px]">
              <button
                type="button"
                disabled={selectedSku.stock <= 0 || adding}
                onClick={handleAddToCart}
                className="flex-1 py-3.5 px-5 rounded-full border border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <ShoppingCart className="w-4 h-4" />
                {t('product.addCart')}
              </button>
              <button
                type="button"
                disabled={selectedSku.stock <= 0}
                onClick={handleBuyNow}
                className="flex-1 py-3.5 px-5 rounded-full bg-[#E11D64] hover:bg-[#BE123C] disabled:bg-slate-300 text-white text-sm font-semibold shadow-lg shadow-rose-600/20 transition-colors"
              >
                {selectedSku.stock <= 0 ? t('product.outOfStock') : t('product.buyNow')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-[11px] text-slate-500 pt-1">
            <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> 官方直营正品保障</span>
            <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> 支付签名校验防重扣</span>
            <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> 异常自动重试与工单兜底</span>
          </div>
        </div>
      </div>

      {/* Product Details / Usage Guide / Delivery / FAQ Tabs */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card overflow-hidden">
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 overflow-x-auto">
          {[
            { id: 'usage', label: `${t('product.usage')}与商品详情` },
            { id: 'delivery', label: t('product.delivery') },
            { id: 'faq', label: `${t('product.faq')} (${product.faq.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-5 py-4 text-sm font-bold whitespace-nowrap border-b-2 transition-colors ${
                activeTab === tab.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6 text-sm text-slate-700 leading-relaxed">
          {activeTab === 'usage' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-bold text-slate-900 mb-1.5">商品介绍</h3>
                <p className="whitespace-pre-line">{loc(product.description)}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <h3 className="font-bold text-slate-900 mb-1.5">使用与领取指南</h3>
                <p className="whitespace-pre-line">{loc(product.usageGuide)}</p>
              </div>
            </div>
          )}

          {activeTab === 'delivery' && (
            <div className="space-y-3 whitespace-pre-line">
              <p>{loc(product.deliveryInfo)}</p>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                <strong>售后与退款策略编码：{product.refundablePolicy}</strong> —{' '}
                {product.refundablePolicy === 'STANDARD_7D'
                  ? '实体周边支持未发货随时全额取消；签收后未拆封支持 7 天无理由退货退款。'
                  : product.refundablePolicy === 'NON_REFUNDABLE'
                  ? '数字卡密/激活码一经展示发放不支持无理由退款，请确认后下单。'
                  : '虚拟道具成功直发入账游戏角色后不支持无理由退款；若发生游戏服发货异常，可申请一键人工补发或全额退款。'}
              </div>
            </div>
          )}

          {activeTab === 'faq' && (
            <div className="space-y-3">
              {product.faq.length === 0 ? (
                <p className="text-slate-500">如有任何疑问，欢迎点击右下角【在线客服 / 工单】联系我们。</p>
              ) : (
                product.faq.map((f, i) => (
                  <div key={i} className="rounded-2xl border border-slate-200 p-4">
                    <div className="font-bold text-slate-900">Q: {loc(f.q)}</div>
                    <div className="mt-1.5 text-slate-600">A: {loc(f.a)}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* H5 Mobile Sticky Purchase Action Bar */}
      <div className="md:hidden fixed bottom-14 left-0 right-0 z-30 bg-white border-t border-slate-200 px-4 py-2.5 flex items-center gap-2.5 shadow-lg">
        <div className="tabular-nums">
          <div className="text-[10px] text-slate-400">总计</div>
          <div className="text-base font-extrabold text-orange-600">{fmt(price * qty)}</div>
        </div>
        <button
          type="button"
          disabled={selectedSku.stock <= 0 || adding}
          onClick={handleAddToCart}
          className="flex-1 py-2.5 rounded-xl border border-blue-600 text-blue-600 text-xs font-bold"
        >
          加入购物车
        </button>
        <button
          type="button"
          disabled={selectedSku.stock <= 0}
          onClick={handleBuyNow}
          className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
        >
          立即购买
        </button>
      </div>
    </div>
  );
}
