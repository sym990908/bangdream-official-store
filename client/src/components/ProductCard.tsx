import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { BANG_BANDS, type Product } from '@shared/types';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

const TYPE_LABEL: Record<string, { zh: string; en: string }> = {
  VIRTUAL_ITEM: { zh: '星石 / 数字直发', en: 'Direct Digital' },
  BUNDLE: { zh: '限定纪念礼包', en: 'Anniversary Bundle' },
  PHYSICAL: { zh: '官方正版国谷', en: 'Official Merch' },
  CDK: { zh: '自动发码 CDK', en: 'Instant Code' },
};

export function ProductCard({ product }: { product: Product }) {
  const { loc, fmt, skuPrice, skuOrigPrice, locale, t, user, setAuthModalOpen, refreshCart, notify } = useStore();
  const isZh = locale.startsWith('zh');
  const primarySku = product.skus[0];
  if (!primarySku) return null;

  const minPrice = Math.min(...product.skus.map(skuPrice));
  const minOrig = Math.min(...product.skus.map(skuOrigPrice));
  const discountPct = minOrig > minPrice ? Math.round(((minOrig - minPrice) / minOrig) * 100) : 0;
  const totalStock = product.skus.reduce((a, s) => a + s.stock, 0);
  const bandInfo = BANG_BANDS.find((b) => b.code === product.bandCode && b.code !== 'ALL_BANDS');
  const typeMeta = TYPE_LABEL[product.productType] || TYPE_LABEL.VIRTUAL_ITEM;

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      setAuthModalOpen(true);
      notify('请先登录账号再加入购物车', 'info');
      return;
    }
    try {
      await apiRequest('/api/cart', {
        method: 'POST',
        body: { productId: product.id, skuId: primarySku.id, quantity: 1 },
      });
      await refreshCart();
      notify(`已加入购物袋：${loc(product.title)}`, 'success');
    } catch (err: any) {
      notify(err.message || '加入失败', 'error');
    }
  };

  return (
    <Link
      to={`/product/${product.slug}`}
      className="group flex flex-col bg-white rounded-2xl border border-slate-200/75 hover:border-slate-300 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-16px_rgba(15,23,42,0.13)] overflow-hidden"
    >
      {/* Clean Studio Product Frame (Max 1 delicate frosted pill — zero sticker clutter!) */}
      <div className="relative aspect-square bg-[#F7F8FA] overflow-hidden">
        <img
          src={product.images[0]}
          alt={loc(product.title)}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-out"
        />

        {/* Single Minimalist Top-Left Badge */}
        {product.isFlashSale && discountPct > 0 ? (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#E11D64] text-white text-[10px] font-bold tracking-wide shadow-sm">
            {isZh ? `限时 -${discountPct}%` : `-${discountPct}%`}
          </span>
        ) : bandInfo ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/92 backdrop-blur-md text-slate-800 text-[10px] font-semibold shadow-sm border border-white/60">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: bandInfo.color }} />
            {bandInfo.shortName}
          </span>
        ) : null}

        {totalStock <= 0 && (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-[2px] flex items-center justify-center">
            <span className="px-3.5 py-1.5 rounded-full bg-slate-900 text-white text-xs font-semibold">{t('product.outOfStock')}</span>
          </div>
        )}

        {/* Smooth Hover Slide-Up Quick Add Bar */}
        {totalStock > 0 && (
          <div className="absolute inset-x-3 bottom-3 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
            <button
              type="button"
              onClick={handleQuickAdd}
              className="w-full py-2.5 rounded-xl bg-slate-900/90 hover:bg-[#E11D64] backdrop-blur-md text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{t('product.addCart')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Serene, Airy Card Typography */}
      <div className="p-4 flex flex-col flex-1">
        <div className="text-[11px] font-medium text-slate-400 tracking-wide truncate">
          {bandInfo ? `${bandInfo.shortName} · ` : ''}
          {isZh ? typeMeta.zh : typeMeta.en}
        </div>

        <h3 className="mt-1 text-[14px] font-semibold text-slate-900 line-clamp-2 leading-[1.45] group-hover:text-[#E11D64] transition-colors">
          {loc(product.title)}
        </h3>

        <div className="mt-auto pt-3.5 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-[17px] font-bold text-[#E11D64] tracking-tight">
              {fmt(minPrice)}
            </span>
            {product.skus.length > 1 && <span className="text-[11px] text-slate-400 font-medium">{isZh ? '起' : '+'}</span>}
            {minOrig > minPrice && (
              <span className="text-xs text-slate-400 line-through">{fmt(minOrig)}</span>
            )}
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {isZh
              ? product.salesCount >= 10000
                ? `已售 ${(product.salesCount / 10000).toFixed(1)}w`
                : `已售 ${product.salesCount}`
              : `${product.salesCount.toLocaleString()} sold`}
          </span>
        </div>
      </div>
    </Link>
  );
}
