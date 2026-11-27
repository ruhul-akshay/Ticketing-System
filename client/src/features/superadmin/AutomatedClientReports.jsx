import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar, FileSpreadsheet, Send, Download, Mail, RefreshCw,
  CheckCircle2, XCircle, AlertCircle, Search, Settings2, Play,
  Clock, Shield, Building, Building2, Filter, ChevronRight, Edit3, X, Users, Eye, Sliders
} from 'lucide-react';
import { useAutomatedReportStore } from '../../store/useAutomatedReportStore';
import Badge from '../../components/ui/Badge';
import ReportViewerModal from '../../components/ui/ReportViewerModal';
import ReportVisibilityControl from './ReportVisibilityControl';

export default function AutomatedClientReports() {
  const {
    config,
    history,
    historyTotal,
    historyPage,
    historyTotalPages,
    isLoading,
    isHistoryLoading,
    fetchReportConfig,
    updateGlobalConfig,
    updateClientConfig,
    triggerReport,
    fetchReportHistory,
    downloadReportPreview,
    downloadHistoryReport,
    resendHistoryReport,
    fetchReportViewData,
    fetchHistoryReportViewData
  } = useAutomatedReportStore();

  // Active view inside Automated Reports: 'clients' | 'trigger' | 'history' | 'client-visibility' | 'consultant-visibility'
  const [subView, setSubView] = useState('clients');

  // Search & Filter States
  const [clientSearch, setClientSearch] = useState('');
  const [historyClientFilter, setHistoryClientFilter] = useState('all');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('all');
  const [actionMessage, setActionMessage] = useState(null); // { type: 'success'|'error', text: '' }

  // Manual Generator States
  const [selectedClientId, setSelectedClientId] = useState('');
  const [reportType, setReportType] = useState('monthly'); // 'monthly' | 'yearly'
  
  // Default to previous month
  const currentDate = new Date();
  const prevMonthDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
  const [selectedYear, setSelectedYear] = useState(prevMonthDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(prevMonthDate.getMonth() + 1);
  
  // Default to preceding FY start year
  const currentMonthIdx = currentDate.getMonth();
  const defaultFYStartYear = currentMonthIdx >= 3 ? currentDate.getFullYear() - 1 : currentDate.getFullYear() - 2;
  const [selectedStartYear, setSelectedStartYear] = useState(defaultFYStartYear);
  const [customEmails, setCustomEmails] = useState('');
  const [isTriggering, setIsTriggering] = useState(false);
  const [isPreviewDownloading, setIsPreviewDownloading] = useState(false);

  // Client Recipient Edit Modal
  const [editingClient, setEditingClient] = useState(null);
  const [editMonthlyEnabled, setEditMonthlyEnabled] = useState(true);
  const [editMonthlyRecipients, setEditMonthlyRecipients] = useState('');
  const [editYearlyEnabled, setEditYearlyEnabled] = useState(true);
  const [editYearlyRecipients, setEditYearlyRecipients] = useState('');
  const [isSavingClient, setIsSavingClient] = useState(false);

  // History Resend State
  const [resendingId, setResendingId] = useState(null);

  // On-Screen Report Viewer States
  const [viewerData, setViewerData] = useState(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isViewerLoading, setIsViewerLoading] = useState(false);

  useEffect(() => {
    fetchReportConfig().catch(() => {});
    fetchReportHistory({ page: 1, limit: 15 }).catch(() => {});
  }, [fetchReportConfig, fetchReportHistory]);

  const showNotification = (type, text) => {
    setActionMessage({ type, text });
    setTimeout(() => setActionMessage(null), 5000);
  };

  // ── Global Toggles ─────────────────────────────────────────────────────────
  const handleToggleGlobal = async (type) => {
    try {
      if (type === 'monthly') {
        const nextVal = !config.global.monthlyEnabled;
        await updateGlobalConfig({ monthlyEnabled: nextVal });
        showNotification('success', `Monthly Automated Reports ${nextVal ? 'ENABLED' : 'DISABLED'} globally.`);
      } else {
        const nextVal = !config.global.yearlyEnabled;
        await updateGlobalConfig({ yearlyEnabled: nextVal });
        showNotification('success', `Annual Financial Year Reports ${nextVal ? 'ENABLED' : 'DISABLED'} globally.`);
      }
    } catch (err) {
      showNotification('error', `Failed to update global setting: ${err.message}`);
    }
  };

  // ── Client Quick Toggle ────────────────────────────────────────────────────
  const handleToggleClientReport = async (client, type) => {
    try {
      const isCurrentlyEnabled = type === 'monthly' ? client.monthly.enabled : client.yearly.enabled;
      const nextVal = !isCurrentlyEnabled;
      
      const payload = type === 'monthly'
        ? { monthly: { enabled: nextVal } }
        : { yearly: { enabled: nextVal } };

      await updateClientConfig(client._id, payload);
      showNotification('success', `${type === 'monthly' ? 'Monthly' : 'Yearly'} report ${nextVal ? 'enabled' : 'disabled'} for ${client.name}.`);
    } catch (err) {
      showNotification('error', `Failed to update client: ${err.message}`);
    }
  };

  // ── Open Edit Client Modal ─────────────────────────────────────────────────
  const handleOpenEditClient = (client) => {
    setEditingClient(client);
    setEditMonthlyEnabled(client.monthly.enabled);
    setEditMonthlyRecipients(client.monthly.recipients.join(', '));
    setEditYearlyEnabled(client.yearly.enabled);
    setEditYearlyRecipients(client.yearly.recipients.join(', '));
  };

  const handleSaveClientConfig = async () => {
    if (!editingClient) return;
    setIsSavingClient(true);
    try {
      const monthlyArr = editMonthlyRecipients
        .split(',')
        .map(e => e.trim().toLowerCase())
        .filter(e => e.includes('@'));

      const yearlyArr = editYearlyRecipients
        .split(',')
        .map(e => e.trim().toLowerCase())
        .filter(e => e.includes('@'));

      await updateClientConfig(editingClient._id, {
        monthly: { enabled: editMonthlyEnabled, recipients: monthlyArr },
        yearly: { enabled: editYearlyEnabled, recipients: yearlyArr }
      });

      showNotification('success', `Updated automated report settings for ${editingClient.name}.`);
      setEditingClient(null);
    } catch (err) {
      showNotification('error', `Failed to save client settings: ${err.message}`);
    } finally {
      setIsSavingClient(false);
    }
  };

  // ── Manual Report Trigger & Download ───────────────────────────────────────
  const handleManualTrigger = async (sendEmail = true) => {
    if (!selectedClientId) {
      showNotification('error', 'Please select a client or choose "ALL CLIENTS".');
      return;
    }

    setIsTriggering(true);
    try {
      const emailList = customEmails
        ? customEmails.split(',').map(e => e.trim().toLowerCase()).filter(e => e.includes('@'))
        : [];

      const payload = {
        clientId: selectedClientId,
        reportType,
        year: selectedYear,
        month: selectedMonth,
        startYear: selectedStartYear,
        customEmails: emailList,
        sendEmail
      };

      const result = await triggerReport(payload);
      showNotification(
        'success',
        result.message || `Successfully generated and processed ${reportType} report.`
      );
      // Refresh history list
      fetchReportHistory({ page: 1, limit: 15 });
    } catch (err) {
      showNotification('error', `Report generation failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setIsTriggering(false);
    }
  };

  const handleDownloadPreview = async () => {
    if (!selectedClientId || selectedClientId === 'all') {
      showNotification('error', 'Please select a specific client to download Excel preview.');
      return;
    }

    setIsPreviewDownloading(true);
    try {
      const clientObj = config.clients.find(c => c._id === selectedClientId);
      const safeName = (clientObj?.name || 'Client').replace(/[^a-zA-Z0-9]/g, '_');
      const periodLabel = reportType === 'monthly'
        ? `${selectedYear}_${String(selectedMonth).padStart(2, '0')}`
        : `FY_${selectedStartYear}_${selectedStartYear + 1}`;
      
      const fileName = `Ticket_Report_${periodLabel}_${safeName}.xlsx`;

      await downloadReportPreview(
        {
          clientId: selectedClientId,
          reportType,
          year: selectedYear,
          month: selectedMonth,
          startYear: selectedStartYear
        },
        fileName
      );
      showNotification('success', `Downloaded ${fileName}`);
    } catch (err) {
      showNotification('error', `Failed to download preview: ${err.message}`);
    } finally {
      setIsPreviewDownloading(false);
    }
  };

  // ── On-Screen Live Report Preview ──────────────────────────────────────────
  const handleOpenLiveViewer = async () => {
    if (!selectedClientId || selectedClientId === 'all') {
      showNotification('error', 'Please select a specific client to view report on screen.');
      return;
    }
    setIsViewerLoading(true);
    setIsViewerOpen(true);
    setViewerData(null);
    try {
      const data = await fetchReportViewData({
        clientId: selectedClientId,
        reportType,
        year: selectedYear,
        month: selectedMonth,
        startYear: selectedStartYear
      });
      setViewerData(data);
    } catch (err) {
      showNotification('error', `Failed to load report preview: ${err.message}`);
      setIsViewerOpen(false);
    } finally {
      setIsViewerLoading(false);
    }
  };

  // ── On-Screen History Report Viewer ────────────────────────────────────────
  const handleOpenHistoryViewer = async (historyItem) => {
    setIsViewerLoading(true);
    setIsViewerOpen(true);
    setViewerData(null);
    try {
      const data = await fetchHistoryReportViewData(historyItem._id);
      setViewerData(data);
    } catch (err) {
      showNotification('error', `Failed to load historical report: ${err.message}`);
      setIsViewerOpen(false);
    } finally {
      setIsViewerLoading(false);
    }
  };

  // ── Resend From History ────────────────────────────────────────────────────
  const handleResendHistory = async (h) => {
    setResendingId(h._id);
    try {
      await resendHistoryReport(h._id);
      showNotification('success', `Report successfully resent for ${h.clientName} (${h.reportPeriod}).`);
    } catch (err) {
      showNotification('error', `Resend failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setResendingId(null);
    }
  };

  // Filtered Clients
  const filteredClients = useMemo(() => {
    if (!clientSearch) return config.clients;
    const q = clientSearch.toLowerCase();
    return config.clients.filter(c =>
      c.name.toLowerCase().includes(q) ||
      (c.companyShortName && c.companyShortName.toLowerCase().includes(q)) ||
      (c.contactEmail && c.contactEmail.toLowerCase().includes(q))
    );
  }, [config.clients, clientSearch]);

  const monthOptions = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];

  const yearOptions = [2024, 2025, 2026, 2027, 2028];

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {actionMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-xl flex items-center gap-3 text-sm font-semibold shadow-lg border ${
              actionMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-300'
            }`}
          >
            {actionMessage.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{actionMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Top Master Control Cards ────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Monthly Master Switch Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 shadow-sm relative overflow-hidden">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25 flex items-center justify-center shrink-0">
                <Calendar size={22} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Monthly Ticket Summary
                  <Badge variant={config.global.monthlyEnabled ? 'success' : 'danger'}>
                    {config.global.monthlyEnabled ? 'Active' : 'Disabled'}
                  </Badge>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Automated dispatch on the <strong>1st of every month</strong> for previous calendar month.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleGlobal('monthly')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                config.global.monthlyEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              title="Toggle Global Monthly Report"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  config.global.monthlyEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Columns: 12 Standard Ticket Fields</span>
            <span className="text-blue-600 dark:text-blue-400 font-semibold">Format: Excel (.xlsx)</span>
          </div>
        </div>

        {/* Annual FY Master Switch Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 shadow-sm relative overflow-hidden">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 border border-purple-200 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/25 flex items-center justify-center shrink-0">
                <Clock size={22} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Annual Report (Financial Year)
                  <Badge variant={config.global.yearlyEnabled ? 'success' : 'danger'}>
                    {config.global.yearlyEnabled ? 'Active' : 'Disabled'}
                  </Badge>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Automated dispatch on <strong>1st April every year</strong> (1st Apr to 31st Mar).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleGlobal('yearly')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                config.global.yearlyEnabled ? 'bg-purple-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              title="Toggle Global Financial Year Report"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  config.global.yearlyEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Indian Financial Year Cycle</span>
            <span className="text-purple-600 dark:text-purple-400 font-semibold">Format: Excel (.xlsx)</span>
          </div>
        </div>
      </div>

      {/* ── Sub Navigation Tabs (Separated Client & Consultant controls) ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('clients')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subView === 'clients'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/5'
            }`}
          >
            <Building size={15} />
            Client Configuration ({config.clients.length})
          </button>

          <button
            type="button"
            onClick={() => setSubView('trigger')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subView === 'trigger'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/5'
            }`}
          >
            <Play size={15} />
            Manual Generator & Trigger
          </button>

          <button
            type="button"
            onClick={() => {
              setSubView('history');
              fetchReportHistory({ page: 1, limit: 15 });
            }}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subView === 'history'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/5'
            }`}
          >
            <FileSpreadsheet size={15} />
            Delivery History & Log ({historyTotal})
          </button>

          <button
            type="button"
            onClick={() => setSubView('client-visibility')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subView === 'client-visibility'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/5'
            }`}
          >
            <Building2 size={15} />
            Client Reports (On / Off)
          </button>

          <button
            type="button"
            onClick={() => setSubView('consultant-visibility')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subView === 'consultant-visibility'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/5'
            }`}
          >
            <Users size={15} />
            Consultant Reports (On / Off)
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchReportConfig();
            fetchReportHistory();
            showNotification('success', 'Refreshed report settings & history.');
          }}
          className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/10 transition-all text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          title="Refresh"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin text-blue-500' : ''} />
          Refresh
        </button>
      </div>

      {/* ── VIEW 1: CLIENT CONFIGURATION TABLE ───────────────────────────── */}
      {subView === 'clients' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Search clients by name, code, or email..."
                className="w-full bg-white dark:bg-[#181f2b] border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors shadow-xs"
              />
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Showing {filteredClients.length} of {config.clients.length} clients
            </span>
          </div>

          <div className="bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4">Client Name</th>
                    <th className="py-3.5 px-4">Contact Email</th>
                    <th className="py-3.5 px-4 text-center">Monthly Report</th>
                    <th className="py-3.5 px-4 text-center">Yearly (FY) Report</th>
                    <th className="py-3.5 px-4">Custom Recipients</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5 text-slate-700 dark:text-slate-300">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-slate-400 font-semibold">
                        No clients found matching filter.
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((client) => {
                      const totalCustomEmails = (client.monthly.recipients.length || 0) + (client.yearly.recipients.length || 0);
                      return (
                        <tr key={client._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/25 transition-colors">
                          <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span>{client.name}</span>
                              {client.companyShortName && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20">
                                  {client.companyShortName}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                            {client.contactEmail || '—'}
                          </td>

                          {/* Monthly Toggle */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleClientReport(client, 'monthly')}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                client.monthly.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                              title={client.monthly.enabled ? 'Monthly Report Enabled' : 'Monthly Report Disabled'}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                  client.monthly.enabled ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Yearly Toggle */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleClientReport(client, 'yearly')}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                client.yearly.enabled ? 'bg-purple-600' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                              title={client.yearly.enabled ? 'Yearly Report Enabled' : 'Yearly Report Disabled'}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                  client.yearly.enabled ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Recipients count / pills */}
                          <td className="py-3.5 px-4">
                            {totalCustomEmails > 0 ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                                <Mail size={11} className="text-blue-500 dark:text-blue-400" />
                                {client.monthly.recipients.length} Monthly / {client.yearly.recipients.length} Yearly
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                                Default (Contact Email & Primary)
                              </span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenEditClient(client)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors text-xs font-semibold flex items-center gap-1 cursor-pointer border border-slate-200/60 dark:border-slate-700/60"
                                title="Configure recipients and settings"
                              >
                                <Edit3 size={12} />
                                Edit Config
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(client._id);
                                  setSubView('trigger');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white dark:bg-blue-600/20 dark:hover:bg-blue-600 dark:text-blue-400 dark:hover:text-white transition-all text-xs font-semibold flex items-center gap-1 cursor-pointer border border-blue-200 dark:border-blue-500/20"
                                title="Generate report for this client"
                              >
                                <Play size={12} />
                                Generate
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 2: MANUAL GENERATOR & TRIGGER ───────────────────────────── */}
      {subView === 'trigger' && (
        <div className="max-w-3xl bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Play size={18} className="text-blue-600 dark:text-blue-400" />
              Manual Ticket Report Generator
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Select a target client, report timeframe, and period to immediately download or dispatch the automated ticket report.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Target Client */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                Target Client
              </label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              >
                <option value="">-- Select Specific Client --</option>
                <option value="all">⚡ ALL ACTIVE CLIENTS (Batch Dispatch)</option>
                {config.clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.companyShortName ? `(${c.companyShortName})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Report Type */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                Report Type
              </label>
              <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setReportType('monthly')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    reportType === 'monthly'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Monthly Summary
                </button>
                <button
                  type="button"
                  onClick={() => setReportType('yearly')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    reportType === 'yearly'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Financial Year (FY)
                </button>
              </div>
            </div>
          </div>

          {/* Period Selectors */}
          {reportType === 'monthly' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  Select Month
                </label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                >
                  {monthOptions.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  Select Year
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                Select Indian Financial Year Cycle
              </label>
              <select
                value={selectedStartYear}
                onChange={(e) => setSelectedStartYear(Number(e.target.value))}
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    FY {y}–{String(y + 1).slice(-2)} (01-Apr-{y} to 31-Mar-{y + 1})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Custom Recipients Override */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Override Recipients (Optional)
            </label>
            <input
              type="text"
              value={customEmails}
              onChange={(e) => setCustomEmails(e.target.value)}
              placeholder="Leave blank to use client defaults, or enter comma-separated emails..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              If left blank, the email will be sent to the client's registered contact email & configured recipients.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-white/5">
            {selectedClientId && selectedClientId !== 'all' && (
              <>
                <button
                  type="button"
                  onClick={handleOpenLiveViewer}
                  disabled={isViewerLoading}
                  className="px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-600/15 dark:hover:bg-blue-600/25 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  title="View complete 12-column report on screen"
                >
                  <Eye size={14} className={isViewerLoading ? 'animate-spin' : ''} />
                  {isViewerLoading ? 'Loading Viewer...' : 'View Report'}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPreview}
                  disabled={isPreviewDownloading}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 border border-slate-200/80 dark:border-slate-700"
                >
                  <Download size={14} className={isPreviewDownloading ? 'animate-bounce' : ''} />
                  {isPreviewDownloading ? 'Preparing Excel...' : 'Download Excel (.xlsx)'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => handleManualTrigger(true)}
              disabled={isTriggering || !selectedClientId}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Send size={14} className={isTriggering ? 'animate-pulse' : ''} />
              {isTriggering
                ? 'Processing & Dispatching...'
                : selectedClientId === 'all'
                ? 'Generate & Dispatch To ALL Clients'
                : 'Generate & Email to Client'}
            </button>
          </div>
        </div>
      )}

      {/* ── VIEW 3: REPORT DELIVERY HISTORY & AUDIT LOG ───────────────────── */}
      {subView === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* Client Filter */}
              <select
                value={historyClientFilter}
                onChange={(e) => {
                  setHistoryClientFilter(e.target.value);
                  fetchReportHistory({ clientId: e.target.value, reportType: historyTypeFilter, page: 1 });
                }}
                className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Clients</option>
                {config.clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {/* Type Filter */}
              <select
                value={historyTypeFilter}
                onChange={(e) => {
                  setHistoryTypeFilter(e.target.value);
                  fetchReportHistory({ clientId: historyClientFilter, reportType: e.target.value, page: 1 });
                }}
                className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Report Types</option>
                <option value="monthly">Monthly Summary</option>
                <option value="yearly">Financial Year</option>
              </select>
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              Total Logged Reports: {historyTotal}
            </span>
          </div>

          <div className="bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4">Sr.</th>
                    <th className="py-3.5 px-4">Client Name</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Reporting Period</th>
                    <th className="py-3.5 px-4">Generation Date</th>
                    <th className="py-3.5 px-4">Recipients</th>
                    <th className="py-3.5 px-4 text-center">Tickets</th>
                    <th className="py-3.5 px-4 text-center">Delivery Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5 text-slate-700 dark:text-slate-300">
                  {isHistoryLoading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-12 text-slate-400">
                        <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-blue-500" />
                        Loading report history...
                      </td>
                    </tr>
                  ) : history.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-12 text-slate-400 font-semibold">
                        No report generation history recorded yet.
                      </td>
                    </tr>
                  ) : (
                    history.map((h, idx) => (
                      <tr key={h._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/25 transition-colors">
                        <td className="py-3.5 px-4 text-slate-400 font-mono">
                          {(historyPage - 1) * 15 + idx + 1}
                        </td>

                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                          {h.clientName || h.client?.name || 'Client'}
                        </td>

                        <td className="py-3.5 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            h.reportType === 'monthly'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20'
                              : 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20'
                          }`}>
                            {h.reportType}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-medium text-slate-800 dark:text-slate-200">
                          {h.reportPeriod}
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                          {new Date(h.generationDate).toLocaleDateString('en-GB')} {new Date(h.generationDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 max-w-[200px] truncate" title={h.recipients?.join(', ')}>
                          {h.recipients?.length > 0 ? h.recipients.join(', ') : '—'}
                        </td>

                        <td className="py-3.5 px-4 text-center font-bold text-slate-900 dark:text-white">
                          {h.ticketCount}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <Badge
                            variant={
                              h.deliveryStatus === 'Sent'
                                ? 'success'
                                : h.deliveryStatus === 'Failed'
                                ? 'danger'
                                : 'default'
                            }
                          >
                            {h.deliveryStatus}
                          </Badge>
                          {h.errorMessage && (
                            <p className="text-[10px] text-red-500 mt-0.5 max-w-[150px] truncate" title={h.errorMessage}>
                              {h.errorMessage}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenHistoryViewer(h)}
                              className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white dark:bg-blue-600/15 dark:hover:bg-blue-600 dark:text-blue-400 dark:hover:text-white transition-colors cursor-pointer"
                              title="View Report On-Screen"
                            >
                              <Eye size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadHistoryReport(h._id, h.fileName)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                              title="Download Excel File"
                            >
                              <Download size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleResendHistory(h)}
                              disabled={resendingId === h._id}
                              className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white dark:bg-blue-600/20 dark:hover:bg-blue-600 dark:text-blue-400 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                              title="Resend email to client"
                            >
                              <Send size={14} className={resendingId === h._id ? 'animate-spin' : ''} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {historyTotalPages > 1 && (
              <div className="p-3 border-t border-slate-200 dark:border-white/5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Page {historyPage} of {historyTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={historyPage <= 1}
                    onClick={() => fetchReportHistory({ clientId: historyClientFilter, reportType: historyTypeFilter, page: historyPage - 1 })}
                    className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-white disabled:opacity-40 border border-slate-200 dark:border-slate-700"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={historyPage >= historyTotalPages}
                    onClick={() => fetchReportHistory({ clientId: historyClientFilter, reportType: historyTypeFilter, page: historyPage + 1 })}
                    className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-white disabled:opacity-40 border border-slate-200 dark:border-slate-700"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── VIEW 4: CLIENT REPORT VISIBILITY (ON / OFF) ──────────────────── */}
      {(subView === 'client-visibility' || subView === 'visibility') && (
        <ReportVisibilityControl mode="client" />
      )}

      {/* ── VIEW 5: CONSULTANT REPORT VISIBILITY (ON / OFF) ──────────────── */}
      {subView === 'consultant-visibility' && (
        <ReportVisibilityControl mode="consultant" />
      )}

      {/* ── CLIENT RECIPIENTS & CONFIG EDIT MODAL ───────────────────────── */}
      <AnimatePresence>
        {editingClient && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Configure Automated Reports
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {editingClient.name} {editingClient.companyShortName ? `(${editingClient.companyShortName})` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4">
                {/* Registered Default Email Display */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 block mb-0.5 font-semibold">Registered Company Email:</span>
                  <span className="text-slate-900 dark:text-slate-200 font-mono font-bold">{editingClient.contactEmail || 'None registered'}</span>
                </div>

                {/* Monthly Configuration */}
                <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">Monthly Ticket Summary</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Delivered on the 1st of every month</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditMonthlyEnabled(!editMonthlyEnabled)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        editMonthlyEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          editMonthlyEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                      Monthly Email Recipients (Comma-separated)
                    </label>
                    <input
                      type="text"
                      value={editMonthlyRecipients}
                      onChange={(e) => setEditMonthlyRecipients(e.target.value)}
                      placeholder="e.g. accounts@client.com, it-support@client.com"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
                      Leave empty to use client contact email & primary contact.
                    </span>
                  </div>
                </div>

                {/* Annual FY Configuration */}
                <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">Annual Report (Financial Year)</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Delivered on 1st April annually</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditYearlyEnabled(!editYearlyEnabled)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        editYearlyEnabled ? 'bg-purple-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          editYearlyEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                      Yearly Email Recipients (Comma-separated)
                    </label>
                    <input
                      type="text"
                      value={editYearlyRecipients}
                      onChange={(e) => setEditYearlyRecipients(e.target.value)}
                      placeholder="e.g. director@client.com, it-head@client.com"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-purple-500"
                    />
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
                      Leave empty to use client contact email & primary contact.
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveClientConfig}
                  disabled={isSavingClient}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 disabled:opacity-50 shadow-sm"
                >
                  {isSavingClient ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── ON-SCREEN 12-COLUMN REPORT VIEWER MODAL ───────────────────────── */}
      <ReportViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        reportData={viewerData}
        isLoading={isViewerLoading}
        onDownload={() => {
          if (viewerData?._id) {
            downloadHistoryReport(viewerData._id, viewerData.fileName);
          } else {
            handleDownloadPreview();
          }
        }}
      />
    </div>
  );
}
