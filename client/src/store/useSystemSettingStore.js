import { create } from 'zustand';
import api from '../api/mockAxios';

export const DEFAULT_REPORT_VISIBILITY = {
  // Client Portal Controls
  clientReportsEnabled: true,
  clientReportMonthlyEnabled: true,
  clientReportYearlyEnabled: true,
  clientReportQuickEnabled: true,
  clientReportCustomEnabled: true,
  clientReportHistoryEnabled: true,

  // Consultant Portal Controls
  consultantReportsEnabled: true,
  consultantTicketSummaryEnabled: true,
  consultantCustomerWiseEnabled: true,
  consultantTimesheetDetailsEnabled: true,
  consultantTimesheetSummaryEnabled: true
};

export const useSystemSettingStore = create((set, get) => ({
  settings: {
    showBillingToConsultants: false,
    reportVisibility: { ...DEFAULT_REPORT_VISIBILITY }
  },
  isLoading: false,
  error: null,

  fetchSettings: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.get('/system-settings');
      if (response.data && response.data.success) {
        const fetched = response.data.settings || {};
        const mergedVisibility = {
          ...DEFAULT_REPORT_VISIBILITY,
          ...(fetched.reportVisibility || {})
        };
        set({ 
          settings: {
            ...fetched,
            reportVisibility: mergedVisibility
          }, 
          isLoading: false 
        });
      } else {
        set({ isLoading: false });
      }
    } catch (error) {
      console.error('Failed to fetch system settings:', error);
      set({ error: error.response?.data?.message || 'Failed to fetch settings', isLoading: false });
    }
  },

  updateSetting: async (key, value) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.post('/system-settings', { key, value });
      if (response.data && response.data.success) {
        set((state) => ({
          settings: {
            ...state.settings,
            [key]: value
          },
          isLoading: false
        }));
        return { success: true };
      }
      return { success: false, message: response.data?.message || 'Failed to update setting' };
    } catch (error) {
      console.error('Failed to update system setting:', error);
      const msg = error.response?.data?.message || 'Failed to update system setting';
      set({ error: msg, isLoading: false });
      return { success: false, message: msg };
    }
  },

  updateReportVisibility: async (patch) => {
    const current = get().settings?.reportVisibility || DEFAULT_REPORT_VISIBILITY;
    const merged = { ...current, ...patch };
    return await get().updateSetting('reportVisibility', merged);
  }
}));
