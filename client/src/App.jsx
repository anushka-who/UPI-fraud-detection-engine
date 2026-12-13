import { useEffect, useState } from 'react';
import axios from 'axios';

// Phase 0 placeholder: proves the client can reach the API through the Vite proxy.
export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_API_BASE_URL || ''}/api/health`)
      .then((res) => setHealth(res.data))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">UPI Fraud Detection Engine</h1>
      <p className="mt-1 text-sm text-slate-500">Synthetic data only. Phase 0 scaffold.</p>
      <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-medium text-slate-500">API health</h2>
        {error && <p className="mt-2 text-red-600">Cannot reach API: {error}</p>}
        {!error && !health && <p className="mt-2">Checking...</p>}
        {health && (
          <p className="mt-2" data-testid="health">
            API: {health.status} · Database: {health.db}
          </p>
        )}
      </div>
    </main>
  );
}
