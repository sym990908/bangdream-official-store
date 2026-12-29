import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  Gamepad2,
  Globe,
  Home,
  LayoutGrid,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AuthModal } from './AuthModal';
import { CharacterBindModal } from './CharacterBindModal';
import { SupportWidget } from './SupportWidget';
import { GdprBanner } from './GdprBanner';
import type { LocaleCode } from '@shared/types';

const LANGUAGE_OPTIONS: Array<{
  code: LocaleCode;
  label: string;
  currency: string;
  regionHint: string;
}> = [
  { code: 'zh-CN', label: '简体中文', currency: 'CNY', regionHint: '中国大陆站 · ¥' },
  { code: 'en-US', label: 'English', currency: 'USD', regionHint: 'Global · $' },
  { code: 'ja-JP', label: '日本語', currency: 'JPY', regionHint: 'Global · ¥' },
  { code: 'zh-TW', label: '繁體中文', currency: 'USD', regionHint: '海外站 · $' },
];

export function StoreLayout() {
  const {
    siteCode,
    locale,
    currency,
    bootstrap,
    user,
    defaultBinding,
    cartCount,
    setLocale,
    setAuthModalOpen,
    setBindModalOpen,
    t,
    loc,
  } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchQ, setSearchQ] = useState('');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const isZh = locale.startsWith('zh');
  const isStaff = Boolean(user && user.role !== 'CUSTOMER');
  const currentLang = LANGUAGE_OPTIONS.find((item) => item.code === locale) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [langMenuOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/catalog?q=${encodeURIComponent(searchQ.trim())}`);
  };

  const ann = bootstrap?.decoration?.announcementBar;
  const site = bootstrap?.site;

  const navLinks = [
    { to: '/', label: isZh ? '首页' : 'Home' },
    { to: '/catalog?type=PHYSICAL', label: isZh ? '正版谷子' : 'Merch' },
    { to: '/catalog?type=VIRTUAL_ITEM', label: isZh ? '星石与数字' : 'Star Gems' },
    { to: '/catalog?type=BUNDLE', label: isZh ? '纪念礼包' : 'Bundles' },
    { to: '/catalog?type=CDK', label: isZh ? '月卡/CDK' : 'Passes' },
    { to: '/coupons', label: isZh ? '领券中心' : 'Coupons' },
    { to: '/redeem', label: isZh ? 'CDK兑换' : 'Redeem' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 pb-16 md:pb-0">
      {/* Subtle 2.5px 9-band signature spectrum hairline */}
      <div className="bang-hairline w-full" />

      {/* Quiet, refined top utility strip */}
      <div className="bg-[#F7F8FA] border-b border-slate-200/70 text-[11px] text-slate-500">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-9 flex items-center justify-between gap-4">
          {/* Announcement link */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E11D64] shrink-0" />
            {ann?.enabled ? (
              <Link to={ann.linkUrl || '/coupons'} className="truncate hover:text-slate-900 transition-colors font-medium">
                {loc(ann.text)}
              </Link>
            ) : (
              <span className="truncate font-medium">{t('brand.tagline')}</span>
            )}
          </div>

          {/* Unified, Minimalist Language Switcher (+ Staff-Only Admin Pill) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={langMenuRef}>
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={langMenuOpen}
                aria-label="Language"
                className="h-7 px-3 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 transition-all"
              >
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="leading-none">{currentLang.label}</span>
                <span className="text-slate-300 leading-none">·</span>
                <span className="text-slate-500 font-medium leading-none">{currency}</span>
                <ChevronDown
                  className={`w-3 h-3 text-slate-400 shrink-0 transition-transform ${
                    langMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {langMenuOpen && (
                <div
                  role="listbox"
                  className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-slate-200/90 shadow-lg shadow-slate-900/5 p-1 z-50"
                >
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const active = opt.code === locale;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setLangMenuOpen(false);
                          if (opt.code !== locale) setLocale(opt.code);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                          active
                            ? 'bg-rose-50/80 text-[#E11D64]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                          <span className="text-[10px] text-slate-400 font-medium mt-0.5">
                            {opt.regionHint} {opt.currency}
                          </span>
                        </div>
                        {active && <Check className="w-3.5 h-3.5 text-[#E11D64] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {isStaff && (
              <Link
                to="/admin"
                className="h-7 px-3 rounded-full bg-rose-50/80 hover:bg-rose-100/80 border border-rose-200/70 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#E11D64] transition-colors"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="leading-none">{t('nav.admin')}</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Airy, Single-Row Flagship Glass Header */}
      <header className="sticky top-0 z-40 bg-white/92 backdrop-blur-xl border-b border-slate-200/75">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-[70px] flex items-center justify-between gap-4">
          {/* Official BanG Dream! Brand Logo */}
          <Link to="/" className="flex items-center gap-3 shrink-0 group">
            <img
              src="/assets/official-logo-bd.png"
              alt="BanG Dream!"
              className="h-7 sm:h-8 w-auto object-contain group-hover:opacity-90 transition-opacity"
            />
            <span className="hidden sm:inline-block h-4 w-[1px] bg-slate-200" />
            <span className="hidden sm:inline-block text-[11px] font-bold tracking-[0.14em] uppercase text-slate-500">
              {isZh ? '官方直营商城' : 'OFFICIAL STORE'}
            </span>
          </Link>

          {/* Clean Center Navigation Links */}
          <nav className="hidden xl:flex items-center gap-1">
            {navLinks.map((lnk) => {
              const active =
                lnk.to === '/'
                  ? location.pathname === '/'
                  : (location.pathname + location.search).startsWith(lnk.to);
              return (
                <Link
                  key={lnk.to}
                  to={lnk.to}
                  className={`relative px-3 py-2 text-[13px] font-semibold whitespace-nowrap rounded-full transition-colors ${
                    active
                      ? 'text-[#E11D64] bg-rose-50/70'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                  }`}
                >
                  {lnk.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Cluster: Search + Bound Player ID + Cart + User */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-48 lg:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={isZh ? '搜索 MyGO / 吧唧 / 星石...' : 'Search merch & Stars...'}
                className="w-full rounded-full bg-[#F3F4F6] hover:bg-[#ECEEF2] focus:bg-white border border-transparent focus:border-slate-300 text-xs text-slate-900 placeholder-slate-400 pl-9 pr-3 py-2 outline-none transition-all"
              />
            </form>

            {/* Bound Player ID Chip */}
            <button
              type="button"
              onClick={() => setBindModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50 text-xs transition-all"
              title="切换或绑定《少女乐团派对!》玩家 ID"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#E11D64]" />
              {defaultBinding ? (
                <span className="font-semibold text-slate-800 max-w-[100px] truncate">
                  {defaultBinding.characterName}
                </span>
              ) : (
                <span className="font-semibold text-slate-600">{t('role.bind')}</span>
              )}
            </button>

            {/* Cart Button */}
            <Link
              to="/cart"
              className="relative w-9 h-9 rounded-full border border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-all"
              aria-label={t('nav.cart')}
            >
              <ShoppingBag className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D64] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* User / Sign-In Button */}
            {user ? (
              <Link
                to="/account"
                className="inline-flex items-center gap-1.5 pl-2.5 pr-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-[#E11D64] text-white text-xs font-semibold transition-colors"
              >
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[78px] truncate">{user.nickname}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 rounded-full bg-slate-900 hover:bg-[#E11D64] text-white text-xs font-semibold transition-colors shadow-sm"
              >
                {t('nav.login')}
              </button>
            )}
          </div>
        </div>

        {/* Tablet/Mobile Compact Horizontal Nav (shown below xl) */}
        <div className="xl:hidden border-t border-slate-100 bg-white">
          <div className="max-w-[1320px] mx-auto px-4 flex items-center gap-1 overflow-x-auto no-scrollbar py-1.5">
            {navLinks.map((lnk) => {
              const active =
                lnk.to === '/'
                  ? location.pathname === '/'
                  : (location.pathname + location.search).startsWith(lnk.to);
              return (
                <Link
                  key={lnk.to}
                  to={lnk.to}
                  className={`px-3 py-1 text-xs font-semibold whitespace-nowrap rounded-full ${
                    active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lnk.label}
                </Link>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Architectural Serene Light Footer (PRD 1.3 & 5.3) */}
      <footer className="bg-[#FAFAFC] text-slate-600 border-t border-slate-200/80 mt-20">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
          {/* 4 Refined Storefront Service Pillars */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-slate-200/80">
            <div className="space-y-1.5">
              <div className="text-slate-900 font-bold text-sm flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#E11D64]" />
                {isZh ? '星石与数字周边直发' : 'Direct Present Box Delivery'}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isZh ? '官方直充全档额外加赠 +10% 免费星石，支付回调秒发游戏礼物箱，异常支持自动重试与人工补发。' : '+10% web-store bonus Stars credited directly to your BanG Dream! Present Box in seconds.'}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="text-slate-900 font-bold text-sm">
                {isZh ? '官方正版国谷 · 推谁买谁' : 'Official Licensed Band Merch'}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isZh ? '8 位主唱星幻吧唧与镭射票开放明码单选（拒绝盲盒），国内满 ¥199 顺丰包邮，海外满 $99 DHL 直邮。' : 'Direct-pick vocalist badges, holographic tickets, cassette IC cards & PalVerse figures shipped worldwide.'}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="text-slate-900 font-bold text-sm">
                {isZh ? '国内外聚合安全支付' : 'PCI-DSS Global Checkout'}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {siteCode === 'cn'
                  ? '支持微信支付、支付宝、银联；全链路 HMAC-SHA256 验签与防重复支付自动原路退款。'
                  : 'Hosted Stripe, PayPal, Visa/Mastercard, Apple Pay & Google Pay with multi-currency settlement.'}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="text-slate-900 font-bold text-sm">
                {isZh ? '合规保障与 7×24 售后' : 'Compliance & 24/7 Care'}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {siteCode === 'cn'
                  ? '严格遵循未成年人实名与防沉迷充值限额，支持电子发票开具与工单闭环售后。'
                  : 'GDPR / CCPA data portability, transparent VAT/GST disclosure & responsive ticket support.'}
              </p>
            </div>
          </div>

          <div className="pt-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <img src="/assets/official-logo-bd.png" alt="BanG Dream!" className="h-6 w-auto opacity-90" />
                <span className="text-xs font-semibold text-slate-700">{t('footer.pureStore')}</span>
              </div>
              {siteCode === 'cn' && site && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                  <span>{site.icpFilingNo}</span>
                  <span>增值电信业务经营许可证：{site.ediLicenseNo}</span>
                  <span>{site.policeFilingNo}</span>
                  <span className="text-amber-600">适龄提示：未成年人请在监护人指导下理性消费</span>
                </div>
              )}
              {siteCode === 'global' && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" /> PCI-DSS Compliant
                  </span>
                  <span>GDPR & CCPA Ready</span>
                  <span>{site?.supportEmail}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-500">
              <Link to="/catalog" className="hover:text-slate-900">{isZh ? '全部商品' : 'All Products'}</Link>
              <Link to="/coupons" className="hover:text-slate-900">{isZh ? '领券中心' : 'Coupons'}</Link>
              <Link to="/redeem" className="hover:text-slate-900">{isZh ? 'CDK兑换' : 'Redeem'}</Link>
              <Link to="/account?tab=security" className="hover:text-slate-900">{isZh ? '隐私与合规' : 'Privacy'}</Link>
              {isStaff && (
                <Link to="/admin" className="text-[#E11D64] hover:underline font-semibold">
                  {isZh ? '运营中台' : 'Admin'}
                </Link>
              )}
            </div>
          </div>
        </div>
        <div className="bang-hairline w-full" />
      </footer>

      {/* H5 Mobile Fixed Bottom Tab Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200/80 grid grid-cols-4 h-14 text-[11px] font-semibold">
        <Link to="/" className={`flex flex-col items-center justify-center gap-0.5 ${location.pathname === '/' ? 'text-[#E11D64]' : 'text-slate-500'}`}>
          <Home className="w-5 h-5" />
          <span>首页</span>
        </Link>
        <Link to="/catalog" className={`flex flex-col items-center justify-center gap-0.5 ${location.pathname === '/catalog' ? 'text-[#E11D64]' : 'text-slate-500'}`}>
          <LayoutGrid className="w-5 h-5" />
          <span>分类</span>
        </Link>
        <Link to="/cart" className={`relative flex flex-col items-center justify-center gap-0.5 ${location.pathname === '/cart' ? 'text-[#E11D64]' : 'text-slate-500'}`}>
          <ShoppingBag className="w-5 h-5" />
          <span>购物袋</span>
          {cartCount > 0 && (
            <span className="absolute top-1 right-6 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D64] text-white text-[10px] flex items-center justify-center">
              {cartCount}
            </span>
          )}
        </Link>
        <Link to="/account" className={`flex flex-col items-center justify-center gap-0.5 ${location.pathname === '/account' ? 'text-[#E11D64]' : 'text-slate-500'}`}>
          <User className="w-5 h-5" />
          <span>我的</span>
        </Link>
      </div>

      {/* Global Overlays */}
      <AuthModal />
      <CharacterBindModal />
      <SupportWidget />
      <GdprBanner />
    </div>
  );
}
