import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import LiveFeed from './pages/LiveFeed.jsx';
import Alerts from './pages/Alerts.jsx';
import AlertDetail from './pages/AlertDetail.jsx';
import TransactionPage from './pages/TransactionPage.jsx';
import AccountDetail from './pages/AccountDetail.jsx';
import Rules from './pages/Rules.jsx';
import Simulator from './pages/Simulator.jsx';
import Evaluation from './pages/Evaluation.jsx';

const ADMIN = ['admin'];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="live" element={<LiveFeed />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="alerts/:id" element={<AlertDetail />} />
        <Route path="transactions/:txnId" element={<TransactionPage />} />
        <Route path="accounts/:upiId" element={<AccountDetail />} />
        <Route path="evaluation" element={<Evaluation />} />
        <Route
          path="rules"
          element={
            <ProtectedRoute roles={ADMIN}>
              <Rules />
            </ProtectedRoute>
          }
        />
        <Route
          path="simulator"
          element={
            <ProtectedRoute roles={ADMIN}>
              <Simulator />
            </ProtectedRoute>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
