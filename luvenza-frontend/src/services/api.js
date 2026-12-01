import axios from "axios";
import { apiBaseUrl } from './apiBase.mjs';

const api = axios.create({
  baseURL: apiBaseUrl(import.meta.env.VITE_API_URL || 'http://localhost:5000/api'),
  headers: { "Content-Type": "application/json" }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("stylefit_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("stylefit_token");
      localStorage.removeItem("stylefit_user");
      if (window.location.pathname !== "/login") window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (error) =>
  error.response?.data?.message || error.response?.data?.error || error.message || "Something went wrong.";

export default api;
