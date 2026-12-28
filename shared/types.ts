export type SiteCode = 'cn' | 'global';
export type LocaleCode = 'zh-CN' | 'zh-TW' | 'en-US' | 'ja-JP';
export type CurrencyCode = 'CNY' | 'USD' | 'EUR' | 'JPY' | 'GBP';

export type ProductType = 'VIRTUAL_ITEM' | 'BUNDLE' | 'PHYSICAL' | 'CDK';
export type SiteScope = 'BOTH' | 'CN' | 'GLOBAL';

export type UserRole = 'CUSTOMER' | 'ADMIN' | 'OPERATOR' | 'SUPPORT' | 'FINANCE';
export type AgeGroup = 'UNKNOWN' | 'UNDER_8' | 'AGE_8_16' | 'AGE_16_18' | 'ADULT';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'FULFILLING'
  | 'SHIPPED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDING'
  | 'REFUNDED'
  | 'FULFILLMENT_FAILED';

export type PaymentStatus =
  | 'UNPAID'
  | 'PAID'
  | 'PARTIAL_REFUND'
  | 'REFUNDED'
  | 'DUPLICATE_PAID';

export type FulfillmentStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'DELIVERED'
  | 'PARTIAL'
  | 'FAILED';

export type PaymentChannel =
  | 'wechat'
  | 'alipay'
  | 'unionpay'
  | 'stripe'
  | 'paypal'
  | 'card'
  | 'apple_pay'
  | 'google_pay';

export interface BandInfo {
  code: string;
  name: string;
  shortName: string;
  color: string;
  vocalist: string;
  logoUrl?: string;
}

export const BANG_BANDS: BandInfo[] = [
  { code: 'ALL_BANDS', name: '全乐队通用', shortName: '全员', color: '#E11D64', vocalist: '全员企划' },
  { code: 'MYGO', name: 'MyGO!!!!!', shortName: 'MyGO!!!!!', color: '#3388BB', vocalist: '高松灯', logoUrl: '/assets/official-band-mygo.jpg' },
  { code: 'POPIPA', name: "Poppin'Party", shortName: "Poppin'Party", color: '#FF3B72', vocalist: '户山香澄', logoUrl: '/assets/official-band-01.jpg' },
  { code: 'ROSELIA', name: 'Roselia', shortName: 'Roselia', color: '#3344AA', vocalist: '凑友希那', logoUrl: '/assets/official-band-04.jpg' },
  { code: 'AVE_MUJICA', name: 'Ave Mujica', shortName: 'Ave Mujica', color: '#881144', vocalist: '三角初华 / 丰川祥子', logoUrl: '/assets/official-avemujica.webp' },
  { code: 'AFTERGLOW', name: 'Afterglow', shortName: 'Afterglow', color: '#E53344', vocalist: '美竹兰', logoUrl: '/assets/official-band-02.jpg' },
  { code: 'PASUPARE', name: 'Pastel*Palettes', shortName: 'PasuPare', color: '#20B89A', vocalist: '丸山彩', logoUrl: '/assets/official-band-03.jpg' },
  { code: 'HHW', name: 'Hello, Happy World!', shortName: 'HHW', color: '#F59E0B', vocalist: '弦卷心', logoUrl: '/assets/official-band-05.jpg' },
  { code: 'MORFONICA', name: 'Morfonica', shortName: 'Morfonica', color: '#33AAFF', vocalist: '仓田真白', logoUrl: '/assets/official-band-06.jpg' },
  { code: 'RAS', name: 'RAISE A SUILEN', shortName: 'RAS', color: '#0D9488', vocalist: 'LAYER', logoUrl: '/assets/official-band-07.jpg' },
];

export interface LocalizedText {
  'zh-CN': string;
  'zh-TW'?: string;
  'en-US': string;
  'ja-JP'?: string;
  [key: string]: string | undefined;
}

export interface PriceMap {
  CNY: number;
  USD: number;
  EUR?: number;
  JPY?: number;
  GBP?: number;
  [key: string]: number | undefined;
}

export interface GameItemPayload {
  itemCode: string;
  itemName: LocalizedText;
  quantity: number;
  icon?: string;
}

export interface ProductSku {
  id: string;
  productId: string;
  skuCode: string;
  name: LocalizedText;
  attributes: Record<string, string>;
  prices: PriceMap;
  originalPrices: PriceMap;
  stock: number;
  reservedStock: number;
  weightGrams: number;
  gameItemPayload: GameItemPayload[];
  status: 'ACTIVE' | 'DISABLED';
  availableCdkCount?: number;
}

export interface Product {
  id: string;
  slug: string;
  productType: ProductType;
  categoryId: string;
  categoryName?: LocalizedText;
  gameId: string | null;
  gameName?: LocalizedText;
  bandCode?: string;
  siteScope: SiteScope;
  title: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  usageGuide: LocalizedText;
  deliveryInfo: LocalizedText;
  faq: Array<{ q: LocalizedText; a: LocalizedText }>;
  images: string[];
  videoUrl: string | null;
  tags: string[];
  isFlashSale: boolean;
  flashSaleEndAt: string | null;
  limitPerAccount: number;
  limitPerCharacter: number;
  limitPerPhone: number;
  limitPerIp: number;
  refundablePolicy: 'STANDARD_7D' | 'VIRTUAL_FAIL_ONLY' | 'NON_REFUNDABLE';
  status: 'ACTIVE' | 'DRAFT' | 'OFF_SHELF';
  salesCount: number;
  sortOrder: number;
  skus: ProductSku[];
}

export interface SiteConfig {
  code: SiteCode;
  name: LocalizedText;
  defaultLocale: LocaleCode;
  supportedLocales: LocaleCode[];
  defaultCurrency: CurrencyCode;
  supportedCurrencies: CurrencyCode[];
  pricingMode: 'LOCAL_PRICE' | 'FX_CONVERT';
  paymentChannels: PaymentChannel[];
  oauthProviders: string[];
  antiAddictionEnabled: boolean;
  gdprEnabled: boolean;
  icpFilingNo: string;
  ediLicenseNo: string;
  policeFilingNo: string;
  companyName: LocalizedText;
  supportEmail: string;
  domain: string;
}

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  rateToUsd: number;
  decimals: number;
}

export interface PageDecorationConfig {
  announcementBar: {
    enabled: boolean;
    text: LocalizedText;
    linkUrl: string;
  };
  popupModal: {
    enabled: boolean;
    id: string;
    title: LocalizedText;
    body: LocalizedText;
    ctaText: LocalizedText;
    ctaUrl: string;
    badge: LocalizedText;
  };
  banners: Array<{
    id: string;
    imageUrl: string;
    badge: LocalizedText;
    title: LocalizedText;
    subtitle: LocalizedText;
    ctaText: LocalizedText;
    ctaUrl: string;
    accentColor: string;
  }>;
  quickNav: Array<{
    id: string;
    label: LocalizedText;
    sublabel: LocalizedText;
    url: string;
    icon: string;
    badge?: string;
  }>;
  floors: Array<{
    id: string;
    title: LocalizedText;
    subtitle: LocalizedText;
    layout: 'FLASH_SALE' | 'GRID_4' | 'FEATURED_ROW';
    productTypeFilter?: ProductType | 'ALL';
    productIds: string[];
    visible: boolean;
    moreUrl: string;
  }>;
}

export function pickLocalized(
  text: LocalizedText | string | undefined | null,
  locale: LocaleCode
): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[locale] || text['zh-CN'] || text['en-US'] || Object.values(text).find(Boolean) || '';
}

export function formatMoney(
  minorAmount: number,
  currency: CurrencyCode,
  currencies?: CurrencyConfig[]
): string {
  const map: Record<CurrencyCode, { symbol: string; decimals: number }> = {
    CNY: { symbol: '¥', decimals: 2 },
    USD: { symbol: '$', decimals: 2 },
    EUR: { symbol: '€', decimals: 2 },
    JPY: { symbol: '¥', decimals: 0 },
    GBP: { symbol: '£', decimals: 2 },
  };
  const cfg = currencies?.find((c) => c.code === currency) || map[currency] || { symbol: '$', decimals: 2 };
  const value = cfg.decimals === 0 ? minorAmount : minorAmount / Math.pow(10, cfg.decimals);
  return `${cfg.symbol}${value.toLocaleString('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })}`;
}

export function resolveSkuPriceMinor(
  prices: PriceMap,
  currency: CurrencyCode,
  pricingMode: 'LOCAL_PRICE' | 'FX_CONVERT',
  currencies: CurrencyConfig[]
): number {
  if (pricingMode === 'LOCAL_PRICE' && typeof prices[currency] === 'number' && (prices[currency] as number) > 0) {
    return prices[currency] as number;
  }
  const usdMinor = prices.USD ?? Math.round((prices.CNY || 0) / 7.2);
  if (currency === 'USD') return usdMinor;
  const target = currencies.find((c) => c.code === currency);
  if (!target) return usdMinor;
  const usdMajor = usdMinor / 100;
  const convertedMajor = usdMajor * target.rateToUsd;
  return target.decimals === 0 ? Math.round(convertedMajor) : Math.round(convertedMajor * 100);
}
