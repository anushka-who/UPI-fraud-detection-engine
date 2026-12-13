import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const get = (url, params) => api.get(url, { params }).then((r) => r.data);

// Stats (dashboard refreshes itself so the numbers move while the simulator runs)
export const useOverview = () =>
  useQuery({
    queryKey: ['overview'],
    queryFn: () => get('/stats/overview'),
    refetchInterval: 8000,
  });
export const useTimeseries = (interval) =>
  useQuery({
    queryKey: ['timeseries', interval],
    queryFn: () => get('/stats/timeseries', { interval }),
    refetchInterval: 15000,
  });
export const useTopRisky = () =>
  useQuery({
    queryKey: ['top-risky'],
    queryFn: () => get('/stats/top-risky-accounts'),
    refetchInterval: 15000,
  });
export const useEvaluation = () =>
  useQuery({
    queryKey: ['evaluation'],
    queryFn: () => get('/stats/evaluation'),
    refetchInterval: 15000,
  });

// Transactions
export const useTransactions = (params, options = {}) =>
  useQuery({
    queryKey: ['transactions', params],
    queryFn: () => get('/transactions', params),
    placeholderData: (prev) => prev,
    ...options,
  });
export const useTransaction = (txnId) =>
  useQuery({
    queryKey: ['transaction', txnId],
    queryFn: () => get(`/transactions/${txnId}`),
    enabled: Boolean(txnId),
  });

// Alerts
export const useAlerts = (params) =>
  useQuery({
    queryKey: ['alerts', params],
    queryFn: () => get('/alerts', params),
    placeholderData: (prev) => prev,
    refetchInterval: 10000,
  });
export const useAlert = (id) =>
  useQuery({ queryKey: ['alert', id], queryFn: () => get(`/alerts/${id}`), enabled: Boolean(id) });

export function usePatchAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }) => api.patch(`/alerts/${id}`, body).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['alert'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      qc.invalidateQueries({ queryKey: ['account'] });
    },
  });
}

// Accounts
export const useAccount = (upiId) =>
  useQuery({
    queryKey: ['account', upiId],
    queryFn: () => get(`/accounts/${encodeURIComponent(upiId)}`),
    enabled: Boolean(upiId),
  });

// Rules and settings
export const useRules = () => useQuery({ queryKey: ['rules'], queryFn: () => get('/rules') });
export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => get('/settings') });

export function useUpdateRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, ...body }) => api.put(`/rules/${key}`, body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });
}
export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.put('/settings', body).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });
}

// Simulator
export const useSimulatorStatus = () =>
  useQuery({
    queryKey: ['simulator'],
    queryFn: () => get('/simulator/status'),
    refetchInterval: 2000,
  });

export function useSimulatorAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }) =>
      api({ method, url: path, data: body }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['simulator'] }),
  });
}
