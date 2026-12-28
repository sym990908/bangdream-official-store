import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function CartPage() {
  const { cartItems, user, setAuthModalOpen, refreshCart, loc, fmt, skuPrice, t, notify } = useStore();
  const navigate = useNavigate();

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800">请先登录以查看您的购物车</h2>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold"
        >
          立即登录 / 注册
        </button>
      </div>
    );
  }

  const invalidItems = cartItems.filter((i) => !i.isValid);
  const selectedValid = cartItems.filter((i) => i.isValid && i.selected);
  const subtotal = selectedValid.reduce((acc, it) => acc + (it.sku ? skuPrice(it.sku) * it.quantity : 0), 0);

  const updateItem = async (id: string, body: any) => {
    try {
      await apiRequest(`/api/cart/${id}`, { method: 'PATCH', body });
      await refreshCart();
    } catch (e: any) {
      notify(e.message || '更新失败', 'error');
    }
  };

  const removeItem = async (id: string) => {
    await apiRequest(`/api/cart/${id}`, { method: 'DELETE' });
    await refreshCart();
  };

  const cleanInvalid = async () => {
    const res = await apiRequest('/api/cart/clean-invalid', { method: 'POST' });
    await refreshCart();
    notify(`已清理 ${res.removed} 件失效商品`, 'info');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-slate-900">{t('cart.title')} ({cartItems.length})</h1>
        {invalidItems.length > 0 && (
          <button
            type="button"
            onClick={cleanInvalid}
            className="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200"
          >
            {t('cart.cleanInvalid')} ({invalidItems.length})
          </button>
        )}
      </div>

      {cartItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-14 text-center space-y-4">
          <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-500">{t('cart.empty')}</p>
          <Link to="/catalog" className="inline-block px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold">
            去逛逛商城
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            {cartItems.map((it) => {
              const unit = it.sku ? skuPrice(it.sku) : 0;
              return (
                <div
                  key={it.id}
                  className={`bg-white rounded-2xl border p-4 flex items-center gap-4 ${
                    it.isValid ? 'border-slate-200 shadow-card' : 'border-rose-200 bg-rose-50/40 opacity-80'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!it.isValid}
                    checked={Boolean(it.selected)}
                    onChange={(e) => updateItem(it.id, { selected: e.target.checked })}
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                  <img
                    src={it.product?.images?.[0] || '/assets/prod-virtual-gems.svg'}
                    alt=""
                    className="w-20 h-20 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <Link to={`/product/${it.product?.slug || ''}`} className="text-sm font-bold text-slate-900 hover:text-blue-600 line-clamp-1">
                      {it.product ? loc(it.product.title) : '失效商品'}
                    </Link>
                    <div className="text-xs text-slate-500 mt-0.5">{it.sku ? loc(it.sku.name) : '-'}</div>
                    {!it.isValid ? (
                      <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-rose-600">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {it.invalidReason || t('cart.invalid')}
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-base font-extrabold text-orange-600 tabular-nums">{fmt(unit)}</span>
                        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                          <button type="button" onClick={() => updateItem(it.id, { quantity: Math.max(1, it.quantity - 1) })} className="p-1.5 hover:bg-slate-100">
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-bold tabular-nums">{it.quantity}</span>
                          <button type="button" onClick={() => updateItem(it.id, { quantity: it.quantity + 1 })} className="p-1.5 hover:bg-slate-100">
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={() => removeItem(it.id)} className="text-slate-400 hover:text-rose-600 p-1.5">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4 sticky top-28">
            <h2 className="text-base font-extrabold text-slate-900">结算汇总</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>已选有效商品</span>
                <span className="font-bold">{selectedValid.reduce((a, b) => a + b.quantity, 0)} 件</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>商品总额（不含优惠与税费）</span>
                <span className="font-extrabold text-orange-600 text-lg tabular-nums">{fmt(subtotal)}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={selectedValid.length === 0}
              onClick={() => navigate('/checkout?fromCart=1')}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-bold shadow-md"
            >
              {t('cart.checkout')} ({selectedValid.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
