import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileSpreadsheet, Download, Calendar, Clock, RefreshCw,
  CheckCircle2, AlertCircle, Mail, ShieldCheck, ArrowRight, FileText, Eye, ShieldAlert
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAutomatedReportStore } from '../../store/useAutomatedReportStore';
import { useSystemSettingStore } from '../../store/useSystemSettingStore';
import Badge from '../../components/ui/Badge';
import ReportViewerModal from '../../components/ui/ReportViewerModal';

export default function ClientReports() {
  const { user } = useAuthStore();
  const {
    history,
    historyTotal,
    historyPage,
    historyTotalPages,
    isHistoryLoading,
    fetchReportHistory,
    downloadReportPreview,
    downloadHistoryReport,
    fetchReportViewData,
    fetchHistoryReportViewData
  } = useAutomatedReportStore();

  const [activeReportType, setActiveReportType] = useState('monthly'); // 'monthly' | 'yearly'
  
  // Date pickers for on-demand generation
  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const [selectedYear, setSelectedYear] = useState(prevMonthDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(prevMonthDate.getMonth() + 1);

  const currentMonthIdx = now.getMonth();
  const defaultFYStartYear = currentMonthIdx >= 3 ? now.getFullYear() - 1 : now.getFullYear() - 2;
  const [selectedStartYear, setSelectedStartYear] = useState(defaultFYStartYear);

  const [isDownloading, setIsDownloading] = useState(false);
  const [quickDownloading, setQuickDownloading] = useState(null); // identifier of card being downloaded
  const [toast, setToast] = useState(null);

  const { settings, fetchSettings } = useSystemSettingStore();
  const visibility = settings?.reportVisibility || {};

  const isReportsEnabled = visibility.clientReportsEnabled !== false;
  const isMonthlyEnabled = visibility.clientReportMonthlyEnabled !== false;
  const isYearlyEnabled = visibility.clientReportYearlyEnabled !== false;
  const isQuickEnabled = visibility.clientReportQuickEnabled !== false;
  const isCustomEnabled = visibility.clientReportCustomEnabled !== false;
  const isHistoryEnabled = visibility.clientReportHistoryEnabled !== false;

  // On-screen Report Viewer States
  const [viewerData, setViewerData] = useState(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isViewerLoading, setIsViewerLoading] = useState(false);

  const clientName = user?.clientName || 'Your Organization';

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (!isMonthlyEnabled && isYearlyEnabled && activeReportType === 'monthly') {
      setActiveReportType('yearly');
    } else if (isMonthlyEnabled && !isYearlyEnabled && activeReportType === 'yearly') {
      setActiveReportType('monthly');
    }
  }, [isMonthlyEnabled, isYearlyEnabled, activeReportType]);

  useEffect(() => {
    if (isHistoryEnabled) {
      fetchReportHistory({ page: 1, limit: 10 }).catch(() => {});
    }
  }, [fetchReportHistory, isHistoryEnabled]);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const handleDownloadCustom = async () => {
    setIsDownloading(true);
    try {
      const periodLabel = activeReportType === 'monthly'
        ? `${selectedYear}_${String(selectedMonth).padStart(2, '0')}`
        : `FY_${selectedStartYear}_${selectedStartYear + 1}`;
      
      const safeName = (user?.clientName || 'Client').replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `Ticket_Report_${periodLabel}_${safeName}.xlsx`;

      await downloadReportPreview(
        {
          reportType: activeReportType,
          year: selectedYear,
          month: selectedMonth,
          startYear: selectedStartYear
        },
        fileName
      );

      showToast('success', `Report successfully downloaded: ${fileName}`);
    } catch (err) {
      showToast('error', `Download failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleQuickDownload = async (type, params, cardId, defaultFileName) => {
    setQuickDownloading(cardId);
    try {
      const safeName = (user?.clientName || 'Client').replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = defaultFileName.replace('{client}', safeName);

      await downloadReportPreview(
        {
          reportType: type,
          ...params
        },
        fileName
      );
      showToast('success', `Report downloaded: ${fileName}`);
    } catch (err) {
      showToast('error', `Download failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setQuickDownloading(null);
    }
  };

  const handleOpenLiveViewer = async (type, params) => {
    setIsViewerLoading(true);
    setIsViewerOpen(true);
    setViewerData(null);
    try {
      const data = await fetchReportViewData({
        reportType: type,
        ...params
      });
      setViewerData(data);
    } catch (err) {
      showToast('error', `Failed to load report preview: ${err.message}`);
      setIsViewerOpen(false);
    } finally {
      setIsViewerLoading(false);
    }
  };

  const handleOpenHistoryViewer = async (historyId) => {
    setIsViewerLoading(true);
    setIsViewerOpen(true);
    setViewerData(null);
    try {
      const data = await fetchHistoryReportViewData(historyId);
      setViewerData(data);
    } catch (err) {
      showToast('error', `Failed to load history report: ${err.message}`);
      setIsViewerOpen(false);
    } finally {
      setIsViewerLoading(false);
    }
  };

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
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Toast Alert */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-2xl flex items-center gap-3 text-sm font-semibold shadow-xl border ${
              toast.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                : 'bg-red-500/10 border-red-500/25 text-red-400'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
              Client Portal Reports
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Automated Ticket Reports
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Access transparent, audit-ready ticket summaries generated automatically for <strong>{clientName}</strong>.
          </p>
        </div>

        {isReportsEnabled && isHistoryEnabled && (
          <button
            type="button"
            onClick={() => {
              fetchReportHistory({ page: 1, limit: 10 });
              showToast('success', 'History refreshed');
            }}
            className="self-start md:self-auto px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 transition-colors text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw size={14} className={isHistoryLoading ? 'animate-spin' : ''} />
            Refresh Data
          </button>
        )}
      </div>

      {!isReportsEnabled ? (
        <div className="py-20 text-center bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-white/5 p-8 max-w-lg mx-auto shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mx-auto mb-4">
            <ShieldAlert size={32} />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white">
            Reports Portal Deactivated
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            Report generation has been temporarily deactivated by the Super Administrator. Please contact your system administrator if you require ticket reports.
          </p>
        </div>
      ) : (
        <>
          {/* ── SCHEDULE INFORMATION NOTICE BOX ─────────────────────────────── */}
          {(isMonthlyEnabled || isYearlyEnabled) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {isMonthlyEnabled && (
                <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-500/[0.07] to-indigo-500/[0.04] border border-blue-500/20 shadow-sm relative overflow-hidden">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-500 dark:text-blue-400 shrink-0">
                      <Calendar size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        Monthly Ticket Summary Report
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
                          Automated
                        </span>
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        Automatically generated on the <strong>1st of every month</strong> for all tickets created during the previous calendar month. Delivered directly to your registered company email.
                      </p>
                      <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        <ShieldCheck size={14} />
                        <span>12 Standard Audit Columns &bull; Microsoft Excel (.xlsx)</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isYearlyEnabled && (
                <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-500/[0.07] to-pink-500/[0.04] border border-purple-500/20 shadow-sm relative overflow-hidden">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/25 flex items-center justify-center text-purple-500 dark:text-purple-400 shrink-0">
                      <Clock size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        Annual Financial Year Report
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-purple-500/10 text-purple-500 border border-purple-500/20">
                          Automated
                        </span>
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        Automatically generated on <strong>1st April every year</strong> covering the entire completed Indian financial year (1st April to 31st March).
                      </p>
                      <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                        <ShieldCheck size={14} />
                        <span>Annual Consolidation &bull; Microsoft Excel (.xlsx)</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── 1-CLICK QUICK DOWNLOAD CARDS ────────────────────────────────── */}
          {isQuickEnabled && (isMonthlyEnabled || isYearlyEnabled) && (
            <div>
              <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-3.5 flex items-center gap-2">
                <Download size={14} />
                1-Click Quick Reports
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Card 1: Previous Month */}
                {isMonthlyEnabled && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/5 shadow-sm hover:border-blue-500/40 transition-all flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-blue-500 uppercase tracking-wider block mb-1">
                        Last Month
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {monthOptions.find(m => m.value === prevMonthDate.getMonth() + 1)?.label} {prevMonthDate.getFullYear()}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Completed calendar month ticket summary.
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLiveViewer('monthly', {
                            year: prevMonthDate.getFullYear(),
                            month: prevMonthDate.getMonth() + 1
                          })
                        }
                        className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        title="View on screen"
                      >
                        <Eye size={13} />
                        View
                      </button>
                      <button
                        type="button"
                        disabled={quickDownloading === 'prev-month'}
                        onClick={() =>
                          handleQuickDownload(
                            'monthly',
                            { year: prevMonthDate.getFullYear(), month: prevMonthDate.getMonth() + 1 },
                            'prev-month',
                            `Ticket_Report_PreviousMonth_{client}.xlsx`
                          )
                        }
                        className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Download size={13} className={quickDownloading === 'prev-month' ? 'animate-bounce' : ''} />
                        {quickDownloading === 'prev-month' ? '...' : 'Excel'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Card 2: Current Month-to-Date */}
                {isMonthlyEnabled && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/5 shadow-sm hover:border-blue-500/40 transition-all flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-blue-500 uppercase tracking-wider block mb-1">
                        Month-to-Date
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {monthOptions.find(m => m.value === now.getMonth() + 1)?.label} {now.getFullYear()}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Current month tickets up to today.
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLiveViewer('monthly', {
                            year: now.getFullYear(),
                            month: now.getMonth() + 1
                          })
                        }
                        className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        title="View on screen"
                      >
                        <Eye size={13} />
                        View
                      </button>
                      <button
                        type="button"
                        disabled={quickDownloading === 'curr-month'}
                        onClick={() =>
                          handleQuickDownload(
                            'monthly',
                            { year: now.getFullYear(), month: now.getMonth() + 1 },
                            'curr-month',
                            `Ticket_Report_MonthToDate_{client}.xlsx`
                          )
                        }
                        className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Download size={13} className={quickDownloading === 'curr-month' ? 'animate-bounce' : ''} />
                        {quickDownloading === 'curr-month' ? '...' : 'Excel'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Card 3: Preceding FY */}
                {isYearlyEnabled && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/5 shadow-sm hover:border-purple-500/40 transition-all flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-purple-500 uppercase tracking-wider block mb-1">
                        Full Financial Year
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        FY {defaultFYStartYear}–{String(defaultFYStartYear + 1).slice(-2)}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Preceding financial year (01-Apr to 31-Mar).
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLiveViewer('yearly', {
                            startYear: defaultFYStartYear
                          })
                        }
                        className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        title="View on screen"
                      >
                        <Eye size={13} />
                        View
                      </button>
                      <button
                        type="button"
                        disabled={quickDownloading === 'prev-fy'}
                        onClick={() =>
                          handleQuickDownload(
                            'yearly',
                            { startYear: defaultFYStartYear },
                            'prev-fy',
                            `Ticket_Report_FY_${defaultFYStartYear}_${defaultFYStartYear + 1}_{client}.xlsx`
                          )
                        }
                        className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Download size={13} className={quickDownloading === 'prev-fy' ? 'animate-bounce' : ''} />
                        {quickDownloading === 'prev-fy' ? '...' : 'Excel'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Card 4: Current FY-to-Date */}
                {isYearlyEnabled && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/5 shadow-sm hover:border-purple-500/40 transition-all flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-purple-500 uppercase tracking-wider block mb-1">
                        FY-to-Date
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        FY {defaultFYStartYear + 1}–{String(defaultFYStartYear + 2).slice(-2)}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Current financial year tickets up to date.
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLiveViewer('yearly', {
                            startYear: defaultFYStartYear + 1
                          })
                        }
                        className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        title="View on screen"
                      >
                        <Eye size={13} />
                        View
                      </button>
                      <button
                        type="button"
                        disabled={quickDownloading === 'curr-fy'}
                        onClick={() =>
                          handleQuickDownload(
                            'yearly',
                            { startYear: defaultFYStartYear + 1 },
                            'curr-fy',
                            `Ticket_Report_CurrentFY_{client}.xlsx`
                          )
                        }
                        className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Download size={13} className={quickDownloading === 'curr-fy' ? 'animate-bounce' : ''} />
                        {quickDownloading === 'curr-fy' ? '...' : 'Excel'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

      {/* ── ON-DEMAND CUSTOM REPORT GENERATOR ───────────────────────────── */}
      {isCustomEnabled && (isMonthlyEnabled || isYearlyEnabled) && (
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/5 rounded-2xl p-6 shadow-sm">
          <div className="max-w-2xl">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Custom Report Generator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generate and download a tailored ticket report for any calendar month or financial year cycle.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            {/* Report Type Selector */}
            {isMonthlyEnabled && isYearlyEnabled ? (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Report Category
                </label>
                <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveReportType('monthly')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      activeReportType === 'monthly'
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Monthwise
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveReportType('yearly')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      activeReportType === 'yearly'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Financial Year
                  </button>
                </div>
              </div>
            ) : isMonthlyEnabled ? (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Report Category
                </label>
                <div className="py-2 px-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-500 text-xs font-bold">
                  Monthwise Ticket Summary
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Report Category
                </label>
                <div className="py-2 px-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-500 text-xs font-bold">
                  Annual Financial Year Report
                </div>
              </div>
            )}

            {/* Period Dropdowns */}
            {activeReportType === 'monthly' ? (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Month
                  </label>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  >
                    {monthOptions.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Financial Year Cycle
                </label>
                <select
                  value={selectedStartYear}
                  onChange={(e) => setSelectedStartYear(Number(e.target.value))}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      FY {y}–{String(y + 1).slice(-2)} (01-Apr-{y} to 31-Mar-{y + 1})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/5 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isViewerLoading}
              onClick={() =>
                handleOpenLiveViewer(activeReportType, {
                  year: selectedYear,
                  month: selectedMonth,
                  startYear: selectedStartYear
                })
              }
              className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              title="View complete 12-column report on screen"
            >
              <Eye size={14} className={isViewerLoading ? 'animate-spin' : ''} />
              {isViewerLoading ? 'Loading Viewer...' : 'View Report'}
            </button>

            <button
              type="button"
              disabled={isDownloading}
              onClick={handleDownloadCustom}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Download size={14} className={isDownloading ? 'animate-bounce' : ''} />
              {isDownloading ? 'Generating Excel Document...' : 'Download Report (.xlsx)'}
            </button>
          </div>
        </div>
      )}

      {/* ── REPORT HISTORY TABLE ────────────────────────────────────────── */}
      {isHistoryEnabled && (
        <div>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <FileSpreadsheet size={14} />
              Sent Report History
            </h2>
            <span className="text-xs text-slate-500">
              Total Logged Reports: {historyTotal}
            </span>
          </div>

          <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/5 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Sr.</th>
                    <th className="py-3 px-4">Report Type</th>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4">Generation Date</th>
                    <th className="py-3 px-4 text-center">Ticket Count</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {isHistoryLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-500">
                        <RefreshCw size={18} className="animate-spin mx-auto mb-2 text-blue-500" />
                        Loading report history...
                      </td>
                    </tr>
                  ) : history.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-500">
                        No report delivery history recorded yet for your organization.
                      </td>
                    </tr>
                  ) : (
                    history.map((h, idx) => (
                      <tr key={h._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors">
                        <td className="py-3 px-4 text-slate-400 font-mono">
                          {(historyPage - 1) * 10 + idx + 1}
                        </td>

                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            h.reportType === 'monthly'
                              ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20'
                              : 'bg-purple-500/10 text-purple-500 border border-purple-500/20'
                          }`}>
                            {h.reportType}
                          </span>
                        </td>

                        <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                          {h.reportPeriod}
                        </td>

                        <td className="py-3 px-4 text-slate-500">
                          {new Date(h.generationDate).toLocaleDateString('en-GB')} {new Date(h.generationDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>

                        <td className="py-3 px-4 text-center font-bold text-slate-900 dark:text-white">
                          {h.ticketCount}
                        </td>

                        <td className="py-3 px-4 text-center">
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
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenHistoryViewer(h._id)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="View Report On-Screen"
                            >
                              <Eye size={12} />
                              View
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadHistoryReport(h._id, h.fileName)}
                              className="px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="Download Excel File"
                            >
                              <Download size={12} />
                              Download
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
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Page {historyPage} of {historyTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={historyPage <= 1}
                    onClick={() => fetchReportHistory({ page: historyPage - 1 })}
                    className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={historyPage >= historyTotalPages}
                    onClick={() => fetchReportHistory({ page: historyPage + 1 })}
                    className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      </>
    )}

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
            handleDownloadCustom();
          }
        }}
      />
    </div>
  );
}
