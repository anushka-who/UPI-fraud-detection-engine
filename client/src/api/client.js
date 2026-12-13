import axios from 'axios';

export const TOKEN_KEY = 'upi_fraud_token';
export const API_BASE = `${import.meta.env.VITE_API_BASE_URL || ''}/api`;

export const api = axios.create({ baseURL: API_BASE, timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// An expired or revoked token anywhere should send the user back to the login page.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLogin = err.config?.url?.includes('/auth/login');
    if (err.response?.status === 401 && !isLogin) window.dispatchEvent(new Event('auth:expired'));
    return Promise.reject(err);
  },
);

export const errorMessage = (err) =>
  err?.response?.data?.error?.message || err?.message || 'Something went wrong';
