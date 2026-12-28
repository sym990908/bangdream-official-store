import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Flame, Music, Search, SlidersHorizontal } from 'lucide-react';
import { BANG_BANDS, type Product } from '@shared/types';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { ProductCard } from '../components/ProductCard';

const TYPE_TABS = [
  { id: 'ALL', labelZh: '全部商品', labelEn: 'All Items' },
  { id: 'PHYSICAL', labelZh: '官方正版谷子', labelEn: 'Band Merch' },
  { id: 'VIRTUAL_ITEM', labelZh: '星石与数字周边', labelEn: 'Star Gems & Digital' },
  { id: 'BUNDLE', labelZh: '限定纪念礼包', labelEn: 'Bundles' },
  { id: 'CDK', labelZh: '月卡 / 激活码', labelEn: 'Passes & CDK' },
];

export function CatalogPage() {
  const { siteCode, currency, locale } = useStore();
  const isZh = locale.startsWith('zh');
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const type = searchParams.get('type') || 'ALL';
  const band = searchParams.get('band') || 'ALL';
  const q = searchParams.get('q') || '';
  const flash = searchParams.get('flash') === '1';
  const sort = searchParams.get('sort') || 'popular';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const [localQ, setLocalQ] = useState(q);
  const [localMin, setLocalMin] = useState(minPrice);
  const [localMax, setLocalMax] = useState(maxPrice);

  useEffect(() => {
    setLocalQ(q);
  }, [q]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (type && type !== 'ALL') params.set('type', type);
    if (band && band !== 'ALL') params.set('band', band);
    if (q) params.set('q', q);
    if (flash) params.set('flash', '1');
    if (sort) params.set('sort', sort);
    if (minPrice) params.set('minPrice', String(Math.round(Number(minPrice) * (currency === 'JPY' ? 1 : 100))));
    if (maxPrice) params.set('maxPrice', String(Math.round(Number(maxPrice) * (currency === 'JPY' ? 1 : 100))));
    params.set('currency', currency);

    apiRequest<{ products: Product[] }>(`/api/products?${params.toString()}`, { siteCode })
      .then((res) => setProducts(res.products || []))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [type, band, q, flash, sort, minPrice, maxPrice, siteCode, currency]);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'ALL') next.delete(key);
    else next.set(key, val);
    setSearchParams(next);
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-[#FAFAFC] rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
        {/* Category Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {TYPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => updateParam('type', tab.id)}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-all ${
                  type === tab.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200/80 hover:border-slate-300'
                }`}
              >
                {isZh ? tab.labelZh : tab.labelEn}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateParam('q', localQ.trim());
            }}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={localQ}
                onChange={(e) => setLocalQ(e.target.value)}
                placeholder={isZh ? '筛选关键词（如 MyGO / 吧唧）...' : 'Filter keywords...'}
                className="w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-1.5 text-sm outline-none focus:border-slate-400"
              />
            </div>
            <button type="submit" className="px-4 py-1.5 rounded-full bg-[#E11D64] hover:bg-[#BE123C] text-white text-xs font-semibold">
              {isZh ? '筛选' : 'Filter'}
            </button>
          </form>
        </div>

        {/* Band Filter Strip with Official Mini Band Icons */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 text-xs">
          <span className="text-slate-400 font-semibold flex items-center gap-1 mr-1">
            <Music className="w-3.5 h-3.5 text-[#E11D64]" /> {isZh ? '乐队：' : 'Band:'}
          </span>
          <button
            type="button"
            onClick={() => updateParam('band', 'ALL')}
            className={`px-3 py-1 rounded-full font-semibold transition-colors ${
              band === 'ALL' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            {isZh ? '全部' : 'All'}
          </button>
          {BANG_BANDS.filter((b) => b.code !== 'ALL_BANDS').map((b) => (
            <button
              key={b.code}
              type="button"
              onClick={() => updateParam('band', b.code)}
              style={band === b.code ? { backgroundColor: b.color, color: '#fff', borderColor: 'transparent' } : undefined}
              className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full font-semibold border transition-all ${
                band === b.code ? 'shadow-sm' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
              }`}
            >
              {b.logoUrl && <img src={b.logoUrl} alt="" className="w-4 h-4 rounded-full object-cover" />}
              <span>{b.shortName}</span>
            </button>
          ))}
        </div>

        {/* Price Range + Flash + Sort */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-pink-100 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => updateParam('flash', flash ? '' : '1')}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border font-bold transition-colors ${
                flash
                  ? 'bg-pink-50 border-[#FF2E7E] text-[#FF2E7E]'
                  : 'bg-white border-slate-300 text-slate-600 hover:border-pink-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-[#FF2E7E]" />
              {isZh ? '仅看限时特惠' : 'Flash Deals Only'}
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">{isZh ? '价格区间' : 'Price'} ({currency}):</span>
              <input
                type="number"
                value={localMin}
                onChange={(e) => setLocalMin(e.target.value)}
                onBlur={() => updateParam('minPrice', localMin)}
                placeholder="Min"
                className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
              <span>-</span>
              <input
                type="number"
                value={localMax}
                onChange={(e) => setLocalMax(e.target.value)}
                onBlur={() => updateParam('maxPrice', localMax)}
                placeholder="Max"
                className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500">{isZh ? '排序：' : 'Sort:'}</span>
            <select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white font-semibold"
            >
              <option value="popular">{isZh ? '综合推荐' : 'Featured'}</option>
              <option value="sales">{isZh ? '销量最高' : 'Best Selling'}</option>
              <option value="price_asc">{isZh ? '价格从低到高' : 'Price: Low to High'}</option>
              <option value="price_desc">{isZh ? '价格从高到低' : 'Price: High to Low'}</option>
              <option value="newest">{isZh ? '最新上架' : 'Newest'}</option>
            </select>
            <span className="text-slate-400 ml-1">{isZh ? `共 ${products.length} 件` : `${products.length} items`}</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-80 rounded-2xl bg-pink-100/50 animate-pulse" />)}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-pink-100 p-12 text-center">
          <p className="text-slate-500 text-sm">没有找到符合条件的商品，试试切换乐队或清空筛选条件。</p>
          <button
            type="button"
            onClick={() => { setLocalMin(''); setLocalMax(''); setSearchParams(new URLSearchParams()); }}
            className="mt-4 px-5 py-2 rounded-full bg-[#FF2E7E] text-white text-xs font-bold"
          >
            重置全部筛选
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {products.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      )}
    </div>
  );
}
