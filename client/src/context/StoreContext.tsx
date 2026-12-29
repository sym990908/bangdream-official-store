import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredSite, getStoredToken, setStoredToken } from '../lib/api';
import { BASE_TRANSLATIONS } from '@shared/i18n';
import {
  formatMoney,
  pickLocalized,
  resolveSkuPriceMinor,
  type CurrencyCode,
  type CurrencyConfig,
  type LocaleCode,
  type PageDecorationConfig,
  type ProductSku,
  type SiteCode,
  type SiteConfig,
} from '@shared/types';

export interface UserProfile {
  id: string;
  email: string | null;
  emailMasked: string;
  phone: string | null;
  phoneMasked: string;
  nickname: string;
  siteCode: SiteCode;
  role: string;
  permissions: string[];
  status: string;
  realNameVerified: boolean;
  realNameMasked: string;
  ageGroup: string;
  monthlyVirtualSpendCny: number;
  gdprConsent: Record<string, boolean>;
}

export interface GameBinding {
  id: string;
  gameId: string;
  gameCode: string;
  gameName: Record<string, string>;
  serverId: string;
  serverName: string;
  characterUid: string;
  characterName: string;
  characterLevel: number;
  isDefault: boolean;
}

export interface BootstrapData {
  site: SiteConfig;
  sites: SiteConfig[];
  currencies: CurrencyConfig[];
  taxRates: any[];
  categories: any[];
  games: Array<{ id: string; code: string; name: Record<string, string>; servers: Array<{ id: string; name: string; siteCode: string }> }>;
  decoration: PageDecorationConfig | null;
  shippingTemplates: any[];
  i18nOverrides: Record<string, Record<string, string>>;
}

interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface StoreContextValue {
  siteCode: SiteCode;
  locale: LocaleCode;
  currency: CurrencyCode;
  bootstrap: BootstrapData | null;
  loadingBootstrap: boolean;
  user: UserProfile | null;
  bindings: GameBinding[];
  defaultBinding: GameBinding | null;
  cartCount: number;
  cartItems: any[];
  authModalOpen: boolean;
  bindModalOpen: boolean;
  setAuthModalOpen: (v: boolean) => void;
  setBindModalOpen: (v: boolean) => void;
  switchSite: (code: SiteCode) => void;
  setLocale: (loc: LocaleCode) => void;
  setCurrency: (cur: CurrencyCode) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  loc: (obj: any) => string;
  fmt: (minor: number, cur?: CurrencyCode) => string;
  skuPrice: (sku: ProductSku) => number;
  skuOrigPrice: (sku: ProductSku) => number;
  refreshBootstrap: (code?: SiteCode) => Promise<void>;
  refreshAuth: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshBindings: () => Promise<void>;
  setSession: (token: string, user: UserProfile) => void;
  logout: () => Promise<void>;
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const LOCALE_AUTO_CONFIG: Record<LocaleCode, { site: SiteCode; currency: CurrencyCode; toast: string }> = {
  'zh-CN': { site: 'cn', currency: 'CNY', toast: '已切换至简体中文 · 中国大陆站 (¥ CNY)' },
  'en-US': { site: 'global', currency: 'USD', toast: 'Switched to English · Global Store ($ USD)' },
  'ja-JP': { site: 'global', currency: 'JPY', toast: '日本語・グローバルストア (¥ JPY) に切り替えました' },
  'zh-TW': { site: 'global', currency: 'USD', toast: '已切換至繁體中文 · 海外國際站 ($ USD)' },
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [siteCode, setSiteCode] = useState<SiteCode>(getStoredSite);
  const [locale, setLocaleState] = useState<LocaleCode>(() => {
    const saved = localStorage.getItem('bd_store_locale') as LocaleCode | null;
    if (saved && saved in LOCALE_AUTO_CONFIG) return saved;
    return getStoredSite() === 'global' ? 'en-US' : 'zh-CN';
  });
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const saved = localStorage.getItem('bd_store_currency') as CurrencyCode | null;
    if (saved) return saved;
    return getStoredSite() === 'global' ? 'USD' : 'CNY';
  });

  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bindings, setBindings] = useState<GameBinding[]>([]);
  const [cartItems, setCartItems] = useState<any[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [bindModalOpen, setBindModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const refreshBootstrap = useCallback(async (targetSite?: SiteCode) => {
    const sc = targetSite || siteCode;
    setLoadingBootstrap(true);
    try {
      const data = await apiRequest<BootstrapData>('/api/store/bootstrap', { siteCode: sc });
      setBootstrap(data);
      // Ensure currency & locale are valid for selected site
      setCurrencyState((prev) => {
        if (data.site.supportedCurrencies.includes(prev)) return prev;
        localStorage.setItem('bd_store_currency', data.site.defaultCurrency);
        return data.site.defaultCurrency;
      });
      setLocaleState((prev) => {
        if (data.site.supportedLocales.includes(prev)) return prev;
        localStorage.setItem('bd_store_locale', data.site.defaultLocale);
        return data.site.defaultLocale;
      });
    } catch (e) {
      console.error('Bootstrap failed', e);
    } finally {
      setLoadingBootstrap(false);
    }
  }, [siteCode]);

  const refreshCart = useCallback(async () => {
    if (!getStoredToken()) {
      setCartItems([]);
      return;
    }
    try {
      const res = await apiRequest<{ items: any[] }>('/api/cart', { siteCode });
      setCartItems(res.items || []);
    } catch {
      setCartItems([]);
    }
  }, [siteCode]);

  const refreshBindings = useCallback(async () => {
    if (!getStoredToken()) {
      setBindings([]);
      return;
    }
    try {
      const res = await apiRequest<{ bindings: GameBinding[] }>('/api/user/bindings', { siteCode });
      setBindings(res.bindings || []);
    } catch {
      setBindings([]);
    }
  }, [siteCode]);

  const refreshAuth = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setBindings([]);
      setCartItems([]);
      return;
    }
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me', { siteCode });
      setUser(res.user);
    } catch {
      setStoredToken('');
      setUser(null);
    }
  }, [siteCode]);

  useEffect(() => {
    refreshBootstrap(siteCode);
  }, [siteCode, refreshBootstrap]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (user) {
      refreshCart();
      refreshBindings();
    } else {
      setCartItems([]);
      setBindings([]);
    }
  }, [user, siteCode, refreshCart, refreshBindings]);

  const switchSite = (code: SiteCode) => {
    localStorage.setItem('bd_store_site', code);
    const defaultLoc: LocaleCode = code === 'global' ? 'en-US' : 'zh-CN';
    const defaultCur: CurrencyCode = code === 'global' ? 'USD' : 'CNY';
    localStorage.setItem('bd_store_locale', defaultLoc);
    localStorage.setItem('bd_store_currency', defaultCur);
    setLocaleState(defaultLoc);
    setCurrencyState(defaultCur);
    setSiteCode(code);
    notify(code === 'cn' ? '已切换至中国大陆站 (CN · ¥)' : 'Switched to Global Store (Overseas · $)', 'info');
  };

  const setLocale = (loc: LocaleCode) => {
    const mapped = LOCALE_AUTO_CONFIG[loc] || LOCALE_AUTO_CONFIG['zh-CN'];
    localStorage.setItem('bd_store_locale', loc);
    localStorage.setItem('bd_store_site', mapped.site);
    localStorage.setItem('bd_store_currency', mapped.currency);
    setLocaleState(loc);
    setCurrencyState(mapped.currency);
    setSiteCode(mapped.site);
    notify(mapped.toast, 'info');
  };

  const setCurrency = (cur: CurrencyCode) => {
    localStorage.setItem('bd_store_currency', cur);
    setCurrencyState(cur);
  };

  const setSession = (token: string, u: UserProfile) => {
    setStoredToken(token);
    setUser(u);
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {}
    setStoredToken('');
    setUser(null);
    setBindings([]);
    setCartItems([]);
    notify('已安全退出登录', 'info');
  };

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const override = bootstrap?.i18nOverrides?.[locale]?.[key];
      let val =
        override ||
        BASE_TRANSLATIONS[locale]?.[key] ||
        BASE_TRANSLATIONS['zh-CN']?.[key] ||
        key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          val = val.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return val;
    },
    [bootstrap, locale]
  );

  const loc = useCallback((obj: any) => pickLocalized(obj, locale), [locale]);

  const fmt = useCallback(
    (minor: number, cur?: CurrencyCode) => formatMoney(minor, cur || currency, bootstrap?.currencies),
    [currency, bootstrap]
  );

  const skuPrice = useCallback(
    (sku: ProductSku) =>
      resolveSkuPriceMinor(
        sku.prices,
        currency,
        bootstrap?.site?.pricingMode || 'LOCAL_PRICE',
        bootstrap?.currencies || []
      ),
    [currency, bootstrap]
  );

  const skuOrigPrice = useCallback(
    (sku: ProductSku) =>
      resolveSkuPriceMinor(
        sku.originalPrices || sku.prices,
        currency,
        bootstrap?.site?.pricingMode || 'LOCAL_PRICE',
        bootstrap?.currencies || []
      ),
    [currency, bootstrap]
  );

  const defaultBinding = bindings.find((b) => b.isDefault) || bindings[0] || null;
  const cartCount = cartItems.reduce((acc, it) => acc + (it.isValid ? Number(it.quantity) : 0), 0);

  return (
    <StoreContext.Provider
      value={{
        siteCode,
        locale,
        currency,
        bootstrap,
        loadingBootstrap,
        user,
        bindings,
        defaultBinding,
        cartCount,
        cartItems,
        authModalOpen,
        bindModalOpen,
        setAuthModalOpen,
        setBindModalOpen,
        switchSite,
        setLocale,
        setCurrency,
        t,
        loc,
        fmt,
        skuPrice,
        skuOrigPrice,
        refreshBootstrap,
        refreshAuth,
        refreshCart,
        refreshBindings,
        setSession,
        logout,
        notify,
      }}
    >
      {children}
      {/* Toast Notification Stack */}
      <div className="fixed top-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-semibold shadow-2xl border transition-all ${
              item.type === 'success'
                ? 'bg-emerald-700 text-white border-emerald-500'
                : item.type === 'error'
                ? 'bg-rose-700 text-white border-rose-500'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {item.text}
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be inside StoreProvider');
  return ctx;
}
