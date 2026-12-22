// ============================================
// Configuración de entorno — ConexCoffee
// ============================================
// La API de producción es fija; /api conserva el proxy local en desarrollo.
// ============================================

export const API_BASE_URL = import.meta.env.DEV
  ? '/api'
  : 'https://api.conexcoffee.co/api';

export const IS_DEMO_MODE = false;

export const HAS_API = Boolean(API_BASE_URL);
export const APP_NAME = import.meta.env.VITE_APP_NAME || 'ConexCoffee';
export const PAYMENT_PUBLIC_KEY = import.meta.env.VITE_PAYMENT_PUBLIC_KEY || '';
export const KEEPALIVE_ENABLED = import.meta.env.VITE_ENABLE_KEEPALIVE === 'true';
