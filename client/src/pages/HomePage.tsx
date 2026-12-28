import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gift,
  KeyRound,
  Package,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { BANG_BANDS, type Product } from '@shared/types';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { ProductCard } from '../components/ProductCard';

function MinimalCountdown({ isZh }: { isZh: boolean }) {
  const [sec, setSec] = useState(14 * 3600 + 28 * 60 + 42);
  useEffect(() => {
    const id = setInterval(() => setSec((s) => (s > 0 ? s - 1 : 14 * 3600)), 1000);
    return () => clearInterval(id);
  }, []);
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return (
    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200/80 text-[#E11D64] text-xs font-semibold tabular-nums">
      <Clock className="w-3.5 h-3.5" />
      <span className="text-slate-500 font-medium">{isZh ? '限时特惠剩余' : 'Ends in'}</span>
      <span className="font-bold tracking-wider">{h}:{m}:{s}</span>
    </div>
  );
}

export function HomePage() {
  const { bootstrap, siteCode, locale, loc } = useStore();
  const isZh = locale.startsWith('zh');
  const [products, setProducts] = useState<Product[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [showPopup, setShowPopup] = useState(false);

  const decoration = bootstrap?.decoration;
  const banners = decoration?.banners || [];

  useEffect(() => {
    apiRequest<{ products: Product[] }>('/api/products', { siteCode })
      .then((res) => setProducts(res.products || []))
      .catch(() => {});
  }, [siteCode]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => setBannerIdx((i) => (i + 1) % banners.length), 6000);
    return () => clearInterval(t);
  }, [banners.length]);

  useEffect(() => {
    const pop = decoration?.popupModal;
    if (pop?.enabled) {
      const seenKey = `bd_lux_popup_${pop.id}`;
      if (!sessionStorage.getItem(seenKey)) {
        setShowPopup(true);
      }
    }
  }, [decoration?.popupModal?.id, decoration?.popupModal?.enabled]);

  const dismissPopup = () => {
    if (decoration?.popupModal?.id) {
      sessionStorage.setItem(`bd_lux_popup_${decoration.popupModal.id}`, '1');
    }
    setShowPopup(false);
  };

  const productMap = new Map(products.map((p) => [p.id, p]));
  const activeBanner = banners[bannerIdx % Math.max(1, banners.length)];
  const isLightSlide = activeBanner?.imageUrl?.includes('hero-merch');

  return (
    <div className="pb-10">
      {/* 1. EDITORIAL BENTO HERO STAGE (Magazine Flagship Aesthetic) */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-5 sm:pt-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          {/* Primary Hero Stage (9 cols) */}
          {activeBanner && (
            <div className="lg:col-span-9 relative rounded-[28px] overflow-hidden bg-slate-900 border border-slate-200/80 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.22)] h-[340px] sm:h-[420px] lg:h-[460px] flex items-end sm:items-center">
              <img
                src={activeBanner.imageUrl}
                alt={loc(activeBanner.title)}
                className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-700"
              />
              {/* Adaptive Scrim: Soft ivory glass fade on marble merch photo, cinematic dark gradient on stage/KV photos */}
              {isLightSlide ? (
                <div className="absolute inset-0 bg-gradient-to-r from-[#FAF9F6]/96 via-[#FAF9F6]/82 to-transparent" />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-transparent" />
              )}

              <div className="relative z-10 max-w-lg px-6 sm:px-11 py-8 space-y-3.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase ${
                    isLightSlide
                      ? 'bg-slate-900 text-white'
                      : 'bg-white/15 backdrop-blur-md border border-white/25 text-white'
                  }`}
                >
                  {loc(activeBanner.badge)}
                </span>
                <h1
                  className={`text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight leading-[1.18] ${
                    isLightSlide ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {loc(activeBanner.title)}
                </h1>
                <p
                  className={`text-xs sm:text-sm leading-relaxed ${
                    isLightSlide ? 'text-slate-600' : 'text-slate-200/90'
                  }`}
                >
                  {loc(activeBanner.subtitle)}
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    to={activeBanner.ctaUrl}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#E11D64] hover:bg-[#BE123C] text-white text-xs sm:text-sm font-semibold shadow-lg shadow-rose-600/25 transition-all"
                  >
                    <span>{loc(activeBanner.ctaText)}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/catalog"
                    className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors ${
                      isLightSlide
                        ? 'bg-white/90 hover:bg-white text-slate-800 border border-slate-300/80'
                        : 'bg-white/12 hover:bg-white/20 text-white border border-white/25 backdrop-blur-md'
                    }`}
                  >
                    {isZh ? '浏览全部商品' : 'Browse All'}
                  </Link>
                </div>
              </div>

              {/* Minimalist Slide Controls */}
              {banners.length > 1 && (
                <>
                  <div className="absolute bottom-5 right-6 flex items-center gap-2 z-20">
                    {banners.map((b, idx) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBannerIdx(idx)}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === bannerIdx
                            ? 'w-8 bg-[#E11D64]'
                            : isLightSlide
                            ? 'w-2 bg-slate-900/25 hover:bg-slate-900/50'
                            : 'w-2 bg-white/40 hover:bg-white/75'
                        }`}
                        aria-label={`Slide ${idx + 1}`}
                      />
                    ))}
                  </div>
                  <div className="hidden sm:flex absolute top-5 right-5 items-center gap-1.5 z-20">
                    <button
                      type="button"
                      onClick={() => setBannerIdx((i) => (i - 1 + banners.length) % banners.length)}
                      className="w-8 h-8 rounded-full bg-white/80 hover:bg-white text-slate-800 flex items-center justify-center shadow-sm backdrop-blur-md transition-colors"
                      aria-label="上一张"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBannerIdx((i) => (i + 1) % banners.length)}
                      className="w-8 h-8 rounded-full bg-white/80 hover:bg-white text-slate-800 flex items-center justify-center shadow-sm backdrop-blur-md transition-colors"
                      aria-label="下一张"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Right Side Bento Curated Spotlight Cards (3 cols) */}
          <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            {/* Direct Star Gems Card */}
            <Link
              to="/product/bangdream-star-gems-topup"
              className="group relative rounded-[24px] overflow-hidden border border-slate-200/80 bg-[#FFF7FA] p-5 flex flex-col justify-between min-h-[215px] hover:border-rose-300 hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#E11D64]">
                    {isZh ? '官网直充专享' : 'WEB STORE BONUS'}
                  </span>
                  <h2 className="text-base font-bold text-slate-900 mt-1 group-hover:text-[#E11D64] transition-colors">
                    {isZh ? '星石直充全档 +10%' : '+10% Bonus Star Gems'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {isZh ? '免渠道溢价 · 秒发游戏礼物箱' : 'Instant Present Box top-up'}
                  </p>
                </div>
                <img
                  src="/assets/prod-star-gems.jpg"
                  alt="Star Gems"
                  className="w-16 h-16 rounded-2xl object-cover border border-white shadow-sm shrink-0 group-hover:scale-105 transition-transform"
                />
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-slate-900 group-hover:text-[#E11D64]">
                <span>{isZh ? '立即前往充值' : 'Top Up Now'}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>

            {/* Coupons & CDK Dual Quick Hub */}
            <div className="rounded-[24px] border border-slate-200/80 bg-[#F7F8FA] p-5 flex flex-col justify-between min-h-[215px]">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  {isZh ? '快捷福利通道' : 'PERKS & CODES'}
                </span>
                <h2 className="text-base font-bold text-slate-900 mt-1">
                  {isZh ? '领满减礼券 & 兑 CDK' : 'Coupons & CDK Portal'}
                </h2>
              </div>
              <div className="space-y-2.5 mt-3">
                <Link
                  to="/coupons"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 hover:border-[#E11D64] text-xs font-semibold text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-[#E11D64]" />
                    {isZh ? '领券中心 · 最高减 ¥40' : 'Claim Store Coupons'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  to="/redeem"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 hover:border-[#3388BB] text-xs font-semibold text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#3388BB]" />
                    {isZh ? 'CDK 兑换 · 领 500 星石' : 'Redeem Promo Code'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OFFICIAL 9-BAND VISUAL GALLERY STRIP (Real Official Bushiroad Band Logos!) */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-10">
        <div className="flex items-baseline justify-between mb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              SHOP BY BAND
            </span>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              {isZh ? '按官方乐队选购谷子与周边' : 'Explore Official Band Collections'}
            </h2>
          </div>
          <Link to="/catalog" className="text-xs font-semibold text-slate-500 hover:text-[#E11D64] flex items-center gap-1">
            {isZh ? '全部乐队' : 'All Bands'} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5 sm:gap-3">
          {BANG_BANDS.filter((b) => b.code !== 'ALL_BANDS').map((band) => (
            <Link
              key={band.code}
              to={`/catalog?band=${band.code}`}
              className="group flex flex-col items-center bg-white rounded-2xl border border-slate-200/75 overflow-hidden hover:border-slate-300 hover:-translate-y-1 hover:shadow-md transition-all duration-300"
            >
              <div className="w-full aspect-square overflow-hidden bg-[#F7F8FA]">
                <img
                  src={band.logoUrl}
                  alt={band.name}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="w-full py-1.5 px-1.5 text-center bg-white border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-700 truncate group-hover:text-[#E11D64] transition-colors">
                  {band.shortName}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. FOUR CORE CATEGORY QUICK ENTRY PILLS */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { to: '/catalog?type=PHYSICAL', icon: <Package className="w-4 h-4 text-[#E11D64]" />, title: isZh ? '官方正版国谷' : 'Official Band Merch', desc: isZh ? '8主唱吧唧单选 · 交通卡 · 镭射票' : 'Direct-pick badges, IC cards & figures' },
            { to: '/catalog?type=VIRTUAL_ITEM', icon: <Sparkles className="w-4 h-4 text-[#3388BB]" />, title: isZh ? '星石直充 & 数字藏品' : 'Star Gems & Digital', desc: isZh ? '全档加赠 +10% · MyGO!!!!! 收藏集' : '+10% Bonus Stars & voice collections' },
            { to: '/catalog?type=BUNDLE', icon: <Gift className="w-4 h-4 text-violet-600" />, title: isZh ? '十周年纪念礼包' : 'Anniversary Bundles', desc: isZh ? "Poppin'Party 4.5折补给 · 演出通行证" : 'Limited-time value Star Gem packs' },
            { to: '/catalog?type=CDK', icon: <KeyRound className="w-4 h-4 text-emerald-600" />, title: isZh ? '月卡与礼品卡密' : 'Digital Passes & CDK', desc: isZh ? '加密卡密即时发码 · 支持赠友' : 'Instant giftable activation keys' },
          ].map((c, idx) => (
            <Link
              key={idx}
              to={c.to}
              className="group rounded-2xl bg-[#F7F8FA] hover:bg-white border border-slate-200/70 hover:border-slate-300 hover:shadow-sm px-4 py-3.5 flex items-center gap-3.5 transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                {c.icon}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#E11D64] transition-colors truncate">
                  {c.title}
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">{c.desc}</div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. ALTERNATING EDITORIAL MERCHANDISING FLOORS */}
      <div className="mt-12 space-y-14">
        {(decoration?.floors || [])
          .filter((f) => f.visible)
          .map((floor, floorIdx) => {
            const floorProducts = floor.productIds
              .map((id) => productMap.get(id))
              .filter(Boolean) as Product[];
            const fallbackProducts =
              floorProducts.length > 0
                ? floorProducts
                : products
                    .filter((p) => !floor.productTypeFilter || floor.productTypeFilter === 'ALL' || p.productType === floor.productTypeFilter)
                    .slice(0, 4);

            const isTintedBand = floorIdx % 2 === 1;

            return (
              <section
                key={floor.id}
                className={isTintedBand ? 'bg-[#F7F8FA] border-y border-slate-200/70 py-12' : ''}
              >
                <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3.5">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                          {floor.layout === 'FLASH_SALE' ? 'LIMITED DROP' : `COLLECTION 0${floorIdx + 1}`}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                          {loc(floor.title)}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">{loc(floor.subtitle)}</p>
                      </div>
                      {floor.layout === 'FLASH_SALE' && <MinimalCountdown isZh={isZh} />}
                    </div>

                    <Link
                      to={floor.moreUrl || '/catalog'}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white hover:border-slate-900 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors"
                    >
                      <span>{isZh ? '查看全部' : 'View All'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                    {fallbackProducts.map((prod) => (
                      <ProductCard key={`${floor.id}-${prod.id}`} product={prod} />
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
      </div>

      {/* 5. REFINED EDITORIAL WELCOME PERK MODAL (Luxury Brand Style) */}
      {showPopup && decoration?.popupModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md rounded-[28px] bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="relative h-44 bg-slate-900">
              <img src="/assets/official-kv-gbp.jpg" alt="BanG Dream!" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
              <button
                type="button"
                onClick={dismissPopup}
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow"
                aria-label="关闭弹窗"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="absolute bottom-3.5 left-5 px-3 py-1 rounded-full bg-white/95 text-[#E11D64] text-[11px] font-bold shadow-sm">
                {loc(decoration.popupModal.badge)}
              </span>
            </div>
            <div className="p-6 space-y-3">
              <h3 className="text-xl font-bold text-slate-900 leading-snug">
                {loc(decoration.popupModal.title)}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                {loc(decoration.popupModal.body)}
              </p>
              <div className="pt-3 flex items-center gap-2.5">
                <Link
                  to={decoration.popupModal.ctaUrl}
                  onClick={dismissPopup}
                  className="flex-1 text-center py-2.5 rounded-full bg-[#E11D64] hover:bg-[#BE123C] text-white text-sm font-semibold shadow-md shadow-rose-600/20 transition-colors"
                >
                  {loc(decoration.popupModal.ctaText)}
                </Link>
                <button
                  type="button"
                  onClick={dismissPopup}
                  className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-600 transition-colors"
                >
                  {isZh ? '稍后再看' : 'Later'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
