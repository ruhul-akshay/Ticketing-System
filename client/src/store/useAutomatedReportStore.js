import { create } from 'zustand';
import api from '../api/mockAxios';

export const useAutomatedReportStore = create((set, get) => ({
  config: {
    global: { monthlyEnabled: true, yearlyEnabled: true },
    clients: []
  },
  history: [],
  historyTotal: 0,
  historyPage: 1,
  historyTotalPages: 1,
  isLoading: false,
  isHistoryLoading: false,
  error: null,

  fetchReportConfig: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.get('/automated-reports/config');
      set({ config: res.data, isLoading: false });
      return res.data;
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      set({ error: msg, isLoading: false });
      throw err;
    }
  },

  updateGlobalConfig: async ({ monthlyEnabled, yearlyEnabled }) => {
    try {
      const res = await api.put('/automated-reports/config/global', { monthlyEnabled, yearlyEnabled });
      set((state) => ({
        config: {
          ...state.config,
          global: res.data.settings
        }
      }));
      return res.data;
    } catch (err) {
      throw err;
    }
  },

  updateClientConfig: async (clientId, { monthly, yearly }) => {
    try {
      const res = await api.put(`/automated-reports/config/client/${clientId}`, { monthly, yearly });
      set((state) => ({
        config: {
          ...state.config,
          clients: state.config.clients.map((c) =>
            c._id === clientId
              ? {
                  ...c,
                  monthly: monthly
                    ? {
                        enabled: monthly.enabled !== undefined ? monthly.enabled : c.monthly.enabled,
                        recipients: monthly.recipients || c.monthly.recipients
                      }
                    : c.monthly,
                  yearly: yearly
                    ? {
                        enabled: yearly.enabled !== undefined ? yearly.enabled : c.yearly.enabled,
                        recipients: yearly.recipients || c.yearly.recipients
                      }
                    : c.yearly
                }
              : c
          )
        }
      }));
      return res.data;
    } catch (err) {
      throw err;
    }
  },

  triggerReport: async (payload) => {
    try {
      const res = await api.post('/automated-reports/trigger', payload);
      return res.data;
    } catch (err) {
      throw err;
    }
  },

  fetchReportHistory: async ({ clientId = 'all', reportType = 'all', page = 1, limit = 20 } = {}) => {
    set({ isHistoryLoading: true });
    try {
      const params = { clientId, reportType, page, limit };
      const res = await api.get('/automated-reports/history', { params });
      set({
        history: res.data.reports || [],
        historyTotal: res.data.total || 0,
        historyPage: res.data.page || 1,
        historyTotalPages: res.data.totalPages || 1,
        isHistoryLoading: false
      });
      return res.data;
    } catch (err) {
      set({ isHistoryLoading: false });
      throw err;
    }
  },

  fetchReportViewData: async (params) => {
    try {
      const res = await api.get('/automated-reports/view-data', { params });
      return res.data;
    } catch (err) {
      console.error('Fetch view data error:', err);
      throw err;
    }
  },

  fetchHistoryReportViewData: async (historyId) => {
    try {
      const res = await api.get(`/automated-reports/history/${historyId}/view-data`);
      return res.data;
    } catch (err) {
      console.error('Fetch history view data error:', err);
      throw err;
    }
  },

  downloadReportPreview: async (params, suggestedFileName = 'Ticket_Report.xlsx') => {
    try {
      const res = await api.get('/automated-reports/download-preview', {
        params,
        responseType: 'blob'
      });
      
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = suggestedFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return true;
    } catch (err) {
      console.error('Download preview error:', err);
      throw err;
    }
  },

  downloadHistoryReport: async (historyId, fileName = 'Ticket_Report.xlsx') => {
    try {
      const res = await api.get(`/automated-reports/history/${historyId}/download`, {
        responseType: 'blob'
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return true;
    } catch (err) {
      console.error('Download history error:', err);
      throw err;
    }
  },

  resendHistoryReport: async (historyId, customRecipients = null) => {
    try {
      const res = await api.post(`/automated-reports/history/${historyId}/resend`, { customRecipients });
      // Refresh history entry locally
      set((state) => ({
        history: state.history.map((h) =>
          h._id === historyId
            ? { ...h, deliveryStatus: 'Sent', errorMessage: null, recipients: res.data.recipients || h.recipients }
            : h
        )
      }));
      return res.data;
    } catch (err) {
      throw err;
    }
  }
}));
