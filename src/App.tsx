import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import { useSession } from './lib/auth';
import { AdminStoresPage } from './pages/AdminStores';
import { AdminUsersPage } from './pages/AdminUsers';
import { ItemsPage } from './pages/billing/Items';
import { SalesTypesPage } from './pages/billing/SalesTypes';
import { TenderTypesPage } from './pages/billing/TenderTypes';
import { TransactionsPage } from './pages/billing/Transactions';
import { LoginPage } from './pages/Login';

export function App() {
  const { data: user, isLoading, error } = useSession();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 text-slate-500" role="status">
        <Spinner size={22} /> Loading…
      </div>
    );
  }
  if (error) return <p className="p-8 text-red-700 dark:text-red-400">Cannot reach the server: {(error as Error).message}</p>;
  if (!user) return <LoginPage />;
  return (
    <Routes>
      <Route element={<Layout user={user} />}>
        <Route index element={<TenderTypesPage />} />
        <Route path="sales-types" element={<SalesTypesPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="items" element={<ItemsPage />} />
        {user.role === 'admin' && <Route path="admin/users" element={<AdminUsersPage currentUserId={user.id} />} />}
        {user.role === 'admin' && <Route path="admin/stores" element={<AdminStoresPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
