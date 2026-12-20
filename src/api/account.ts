import type { Alert, Drawing, Interval, Order, OrderSide, OrderType, Portfolio, TradeIdea, User } from '../types';
import { api } from './http';

export const me = () => api<{ user: User | null }>('/api/auth/me').then((r) => r.user);

export const login = (email: string, password: string) =>
  api<{ user: User }>('/api/auth/login', { method: 'POST', json: { email, password } }).then((r) => r.user);

export const register = (name: string, email: string, password: string) =>
  api<{ user: User }>('/api/auth/register', { method: 'POST', json: { name, email, password } }).then((r) => r.user);

export const guest = () => api<{ user: User }>('/api/auth/guest', { method: 'POST' }).then((r) => r.user);

export const upgrade = (name: string, email: string, password: string) =>
  api<{ user: User }>('/api/auth/upgrade', { method: 'POST', json: { name, email, password } }).then((r) => r.user);

export const logout = () => api<void>('/api/auth/logout', { method: 'POST' });

export const getSettings = <T>() => api<{ settings: T | null }>('/api/me/settings').then((r) => r.settings);

export const putSettings = (settings: unknown) => api<void>('/api/me/settings', { method: 'PUT', json: { settings } });

export const getDrawings = (key: string) =>
  api<{ drawings: Drawing[] }>(`/api/me/drawings/${encodeURIComponent(key)}`).then((r) => r.drawings);

export const putDrawings = (key: string, drawings: Drawing[]) =>
  api<void>(`/api/me/drawings/${encodeURIComponent(key)}`, { method: 'PUT', json: { drawings } });

export const listAlerts = () => api<{ alerts: Alert[] }>('/api/alerts').then((r) => r.alerts);

export const createAlert = (input: { symbol: string; price: number; condition?: 'above' | 'below'; note?: string }) =>
  api<{ alert: Alert }>('/api/alerts', { method: 'POST', json: input }).then((r) => r.alert);

export const deleteAlert = (id: number) => api<void>(`/api/alerts/${id}`, { method: 'DELETE' });

export const clearTriggeredAlerts = () => api<void>('/api/alerts/triggered', { method: 'DELETE' });

export const getPortfolio = () => api<Portfolio>('/api/trading/portfolio');

export const placeOrder = (input: {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  qty: number;
  price?: number;
  stopPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
}) => api<{ order: Order; portfolio: Portfolio }>('/api/trading/orders', { method: 'POST', json: input });

export const cancelOrder = (id: number) => api<Portfolio>(`/api/trading/orders/${id}`, { method: 'DELETE' });

export const resetAccount = () => api<Portfolio>('/api/trading/reset', { method: 'POST' });

export const listIdeas = (symbol?: string) =>
  api<{ ideas: TradeIdea[] }>(symbol ? `/api/ideas?symbol=${encodeURIComponent(symbol)}` : '/api/ideas').then((r) => r.ideas);

export const createIdea = (input: {
  symbol: string;
  interval: Interval;
  bias: 'long' | 'short' | 'neutral';
  title: string;
  body: string;
  entryPrice?: number;
  targetPrice?: number;
  stopPrice?: number;
}) => api<{ idea: TradeIdea }>('/api/ideas', { method: 'POST', json: input }).then((r) => r.idea);

export const deleteIdea = (id: number) => api<void>(`/api/ideas/${id}`, { method: 'DELETE' });
