import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { StoreLayout } from './components/StoreLayout';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CouponsPage } from './pages/CouponsPage';
import { RedeemPage } from './pages/RedeemPage';
import { AccountPage } from './pages/AccountPage';
import { AdminLayout } from './admin/AdminLayout';
import { AdminDashboard, AdminProducts } from './admin/modules/DashboardAndProducts';
import { AdminFinance, AdminGames, AdminOrders } from './admin/modules/OrdersFinanceGames';
import { AdminLogistics, AdminMarketing, AdminUsers } from './admin/modules/MarketingUsersLogistics';
import {
  AdminDecoration,
  AdminI18nCompliance,
  AdminSystem,
  AdminTickets,
} from './admin/modules/DecorationTicketsI18nSystem';

export function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <Routes>
          {/* C-End Storefront Routes */}
          <Route element={<StoreLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/product/:slug" element={<ProductDetailPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/coupons" element={<CouponsPage />} />
            <Route path="/redeem" element={<RedeemPage />} />
            <Route path="/account" element={<AccountPage />} />
          </Route>

          {/* B-End Operations Admin Portal (12 Modules) */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="games" element={<AdminGames />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="finance" element={<AdminFinance />} />
            <Route path="marketing" element={<AdminMarketing />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="logistics" element={<AdminLogistics />} />
            <Route path="decoration" element={<AdminDecoration />} />
            <Route path="tickets" element={<AdminTickets />} />
            <Route path="compliance" element={<AdminI18nCompliance />} />
            <Route path="system" element={<AdminSystem />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </StoreProvider>
    </BrowserRouter>
  );
}

export default App;
