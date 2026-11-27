import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Clock, TrendingUp, Calendar, Download,
  History, CheckCircle2, AlertCircle, RefreshCw, Users, FileText, Sliders
} from 'lucide-react';
import { useSystemSettingStore, DEFAULT_REPORT_VISIBILITY } from '../../store/useSystemSettingStore';
import Badge from '../../components/ui/Badge';

/**
 * ReportVisibilityControl
 * @param {'all' | 'client' | 'consultant'} mode - controls which section is displayed.
 */
export default function ReportVisibilityControl({ mode = 'all' }) {
  const { settings, fetchSettings, updateReportVisibility, isLoading } = useSystemSettingStore();
  const visibility = settings?.reportVisibility || DEFAULT_REPORT_VISIBILITY;

  const [toastMessage, setToastMessage] = useState(null);
  const [updatingKey, setUpdatingKey] = useState(null);
  const [activeSection, setActiveSection] = useState(mode === 'consultant' ? 'consultant' : mode === 'client' ? 'client' : 'all');

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (mode === 'client') setActiveSection('client');
    else if (mode === 'consultant') setActiveSection('consultant');
  }, [mode]);

  const showToast = (type, text) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleToggle = async (key, currentVal, label) => {
    setUpdatingKey(key);
    const nextVal = !currentVal;
    try {
      const res = await updateReportVisibility({ [key]: nextVal });
      if (res?.success) {
        showToast('success', `${label} is now ${nextVal ? 'VISIBLE (Enabled)' : 'HIDDEN (Disabled)'}.`);
      } else {
        showToast('error', res?.message || 'Failed to update visibility setting');
      }
    } catch (err) {
      showToast('error', err.message || 'Error updating setting');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleBulkToggle = async (group, enable) => {
    const patch = {};
    if (group === 'client') {
      patch.clientReportsEnabled = enable;
      patch.clientReportMonthlyEnabled = enable;
      patch.clientReportYearlyEnabled = enable;
      patch.clientReportQuickEnabled = enable;
      patch.clientReportCustomEnabled = enable;
      patch.clientReportHistoryEnabled = enable;
    } else {
      patch.consultantReportsEnabled = enable;
      patch.consultantTicketSummaryEnabled = enable;
      patch.consultantCustomerWiseEnabled = enable;
      patch.consultantTimesheetDetailsEnabled = enable;
      patch.consultantTimesheetSummaryEnabled = enable;
    }

    try {
      const res = await updateReportVisibility(patch);
      if (res?.success) {
        showToast('success', `All ${group === 'client' ? 'Client' : 'Consultant'} reports are now ${enable ? 'VISIBLE' : 'HIDDEN'}.`);
      } else {
        showToast('error', res?.message || 'Bulk update failed');
      }
    } catch (err) {
      showToast('error', err.message || 'Bulk update error');
    }
  };

  // Client individual controls definition
  const clientControls = [
    {
      key: 'clientReportMonthlyEnabled',
      label: 'Monthwise Ticket Summary Report',
      description: 'Controls client access to the monthly ticket summary report across quick download, custom generator, and on-screen viewer.',
      icon: <Calendar size={18} className="text-blue-500 dark:text-blue-400" />
    },
    {
      key: 'clientReportYearlyEnabled',
      label: 'Annual Financial Year Report (01-Apr to 31-Mar)',
      description: 'Controls client access to the complete annual Indian financial year ticket summary report.',
      icon: <Clock size={18} className="text-purple-500 dark:text-purple-400" />
    },
    {
      key: 'clientReportQuickEnabled',
      label: '1-Click Quick Reports Grid',
      description: 'Shows or hides the 4 one-click download cards (Last Month, Month-to-Date, Preceding FY, Current FY) on the Client Portal.',
      icon: <Download size={18} className="text-emerald-500 dark:text-emerald-400" />
    },
    {
      key: 'clientReportCustomEnabled',
      label: 'Custom On-Demand Report Generator',
      description: 'Shows or hides the custom date picker and generation controls where clients choose a month or financial year cycle.',
      icon: <Sliders size={18} className="text-amber-500 dark:text-amber-400" />
    },
    {
      key: 'clientReportHistoryEnabled',
      label: 'Sent Report Delivery History',
      description: 'Shows or hides the audit table of previous report dispatches and delivery statuses in the Client Portal.',
      icon: <History size={18} className="text-indigo-500 dark:text-indigo-400" />
    }
  ];

  // Consultant individual controls definition
  const consultantControls = [
    {
      key: 'consultantTicketSummaryEnabled',
      label: 'Ticket Summary Report',
      description: 'Controls visibility of the "Ticket Summary Report" tab showing total tickets, resolution metrics, and ticket log for consultants.',
      icon: <FileText size={18} className="text-blue-500 dark:text-blue-400" />
    },
    {
      key: 'consultantCustomerWiseEnabled',
      label: 'Customer Wise Ticket Report',
      description: 'Controls visibility of the "Customer Wise Ticket Report" tab detailing company breakdowns and resolution rates.',
      icon: <Building2 size={18} className="text-emerald-500 dark:text-emerald-400" />
    },
    {
      key: 'consultantTimesheetDetailsEnabled',
      label: 'Timesheet Report Details',
      description: 'Controls visibility of the "Timesheet Report Details" tab showing detailed log dates, ticket titles, hours, and rates.',
      icon: <Clock size={18} className="text-purple-500 dark:text-purple-400" />
    },
    {
      key: 'consultantTimesheetSummaryEnabled',
      label: 'Timesheet Report Summary',
      description: 'Controls visibility of the "Timesheet Report Summary" tab aggregating total consulting hours and client timesheets.',
      icon: <TrendingUp size={18} className="text-amber-500 dark:text-amber-400" />
    }
  ];

  const showClient = mode === 'client' || (mode === 'all' && (activeSection === 'all' || activeSection === 'client'));
  const showConsultant = mode === 'consultant' || (mode === 'all' && (activeSection === 'all' || activeSection === 'consultant'));

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-xl flex items-center gap-3 text-sm font-semibold shadow-xl border ${
              toastMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-300'
            }`}
          >
            {toastMessage.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20">
              Super Admin Control
            </span>
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Sliders size={20} className="text-blue-600 dark:text-blue-400" />
            {mode === 'client'
              ? 'Client Reports Turn On / Off'
              : mode === 'consultant'
              ? 'Consultant Reports Turn On / Off'
              : 'Report Visibility & Access Switchboard'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed font-medium">
            {mode === 'client'
              ? 'Turn client report access on or off. Configure access to monthly, annual, quick grid, and custom reports for client portal users.'
              : mode === 'consultant'
              ? 'Turn consultant report access on or off. Control visibility of ticket summaries, customer breakdowns, and timesheet reports.'
              : 'Instantly show or hide report navigation menus and individual report tabs for Clients and Consultants.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              fetchSettings();
              showToast('success', 'Refreshed visibility settings');
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/10 transition-colors text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin text-blue-500' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Segmented Switcher when mode === 'all' */}
      {mode === 'all' && (
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 dark:bg-[#181f2b] rounded-2xl border border-slate-200 dark:border-white/5 w-fit">
          <button
            type="button"
            onClick={() => setActiveSection('all')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSection === 'all'
                ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders size={14} />
            All Reports
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('client')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSection === 'client'
                ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Building2 size={14} />
            Client Reports (Turn On / Off)
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('consultant')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSection === 'consultant'
                ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users size={14} />
            Consultant Reports (Turn On / Off)
          </button>
        </div>
      )}

      {/* ── SECTION 1: CLIENT PORTAL REPORTS ─────────────────────────────── */}
      {showClient && (
        <div className="bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 rounded-3xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20 flex items-center justify-center shrink-0">
                <Building2 size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Client Portal Reports
                  <Badge variant={visibility.clientReportsEnabled ? 'success' : 'danger'}>
                    {visibility.clientReportsEnabled ? 'Menu Visible' : 'Menu Hidden'}
                  </Badge>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Controls report visibility and accessibility for client organizations and client contact users.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkToggle('client', true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 dark:text-emerald-400 text-xs font-bold transition-colors cursor-pointer border border-emerald-200 dark:border-emerald-500/20"
              >
                Show All
              </button>
              <button
                type="button"
                onClick={() => handleBulkToggle('client', false)}
                className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:text-red-400 text-xs font-bold transition-colors cursor-pointer border border-rose-200 dark:border-red-500/20"
              >
                Hide All
              </button>
            </div>
          </div>

          {/* Client Master Toggle Card */}
          <div className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
            visibility.clientReportsEnabled
              ? 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30'
              : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800'
          }`}>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Client Reports Navigation Link (Sidebar)</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  visibility.clientReportsEnabled
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}>
                  Master Toggle
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                When disabled, the "Reports" option is completely removed from the Client Portal sidebar navigation.
              </p>
            </div>

            <button
              type="button"
              disabled={updatingKey === 'clientReportsEnabled'}
              onClick={() => handleToggle('clientReportsEnabled', visibility.clientReportsEnabled, 'Client Reports Master Navigation')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                visibility.clientReportsEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              title="Toggle Client Reports Menu"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  visibility.clientReportsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Client Individual Report Toggles */}
          <div className="space-y-3">
            <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block">
              Individual Client Report Controls
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {clientControls.map((ctrl) => {
                const isEnabled = visibility[ctrl.key] !== false;
                return (
                  <div
                    key={ctrl.key}
                    className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 ${
                      isEnabled
                        ? 'bg-slate-50/90 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
                        : 'bg-slate-50/40 dark:bg-slate-900/20 border-slate-200/60 dark:border-slate-800/40 opacity-70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shrink-0 mt-0.5">
                        {ctrl.icon}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{ctrl.label}</span>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                            isEnabled
                              ? 'text-emerald-700 bg-emerald-50 border border-emerald-200 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/20'
                              : 'text-slate-600 bg-slate-100 border border-slate-200 dark:text-slate-500 dark:bg-slate-800 dark:border-slate-700'
                          }`}>
                            {isEnabled ? 'Visible' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {ctrl.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={updatingKey === ctrl.key}
                      onClick={() => handleToggle(ctrl.key, isEnabled, ctrl.label)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none mt-1 ${
                        isEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title={`Toggle ${ctrl.label}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          isEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 2: CONSULTANT PORTAL REPORTS ──────────────────────────── */}
      {showConsultant && (
        <div className="bg-white dark:bg-[#111620]/80 border border-slate-200 dark:border-white/10 rounded-3xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 border border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20 flex items-center justify-center shrink-0">
                <Users size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Consultant Portal Reports
                  <Badge variant={visibility.consultantReportsEnabled ? 'success' : 'danger'}>
                    {visibility.consultantReportsEnabled ? 'Menu Visible' : 'Menu Hidden'}
                  </Badge>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Controls report visibility and accessibility for assigned consultants and technical staff.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkToggle('consultant', true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 dark:text-emerald-400 text-xs font-bold transition-colors cursor-pointer border border-emerald-200 dark:border-emerald-500/20"
              >
                Show All
              </button>
              <button
                type="button"
                onClick={() => handleBulkToggle('consultant', false)}
                className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:text-red-400 text-xs font-bold transition-colors cursor-pointer border border-rose-200 dark:border-red-500/20"
              >
                Hide All
              </button>
            </div>
          </div>

          {/* Consultant Master Toggle Card */}
          <div className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
            visibility.consultantReportsEnabled
              ? 'bg-purple-50/70 dark:bg-purple-950/20 border-purple-200 dark:border-purple-500/30'
              : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800'
          }`}>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Consultant Reports Navigation (Sidebar & Top Right Menu)</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  visibility.consultantReportsEnabled
                    ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}>
                  Master Toggle
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                When disabled, the "Reports" option is hidden from the Consultant sidebar and the top right profile dropdown menu.
              </p>
            </div>

            <button
              type="button"
              disabled={updatingKey === 'consultantReportsEnabled'}
              onClick={() => handleToggle('consultantReportsEnabled', visibility.consultantReportsEnabled, 'Consultant Reports Master Navigation')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                visibility.consultantReportsEnabled ? 'bg-purple-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              title="Toggle Consultant Reports Menu"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  visibility.consultantReportsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Consultant Individual Report Toggles */}
          <div className="space-y-3">
            <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block">
              Individual Consultant Report Tab Controls
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {consultantControls.map((ctrl) => {
                const isEnabled = visibility[ctrl.key] !== false;
                return (
                  <div
                    key={ctrl.key}
                    className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 ${
                      isEnabled
                        ? 'bg-slate-50/90 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
                        : 'bg-slate-50/40 dark:bg-slate-900/20 border-slate-200/60 dark:border-slate-800/40 opacity-70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shrink-0 mt-0.5">
                        {ctrl.icon}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{ctrl.label}</span>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                            isEnabled
                              ? 'text-emerald-700 bg-emerald-50 border border-emerald-200 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/20'
                              : 'text-slate-600 bg-slate-100 border border-slate-200 dark:text-slate-500 dark:bg-slate-800 dark:border-slate-700'
                          }`}>
                            {isEnabled ? 'Visible' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {ctrl.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={updatingKey === ctrl.key}
                      onClick={() => handleToggle(ctrl.key, isEnabled, ctrl.label)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none mt-1 ${
                        isEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title={`Toggle ${ctrl.label}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          isEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
