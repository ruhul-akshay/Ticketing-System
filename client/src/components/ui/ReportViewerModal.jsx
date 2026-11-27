import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Download, Search, Filter, Calendar, Building, FileSpreadsheet,
  CheckCircle2, AlertTriangle, Clock, RefreshCw, ChevronLeft, ChevronRight, User
} from 'lucide-react';
import Badge from './Badge';

export default function ReportViewerModal({
  isOpen = false,
  onClose,
  reportData, // { client, reportType, reportPeriod, generationDate, tickets, summaryCounts, fileName, deliveryStatus }
  onDownload,
  isLoading = false
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [page, setPage] = useState(1);
  const rowsPerPage = 15;

  const tickets = reportData?.tickets || [];
  const clientName = reportData?.client?.name || 'Client';
  const clientShort = reportData?.client?.companyShortName || '';
  const reportPeriod = reportData?.reportPeriod || 'Reporting Period';
  const reportType = reportData?.reportType || 'monthly';
  const summaryCounts = reportData?.summaryCounts || {
    total: tickets.length,
    open: 0,
    assigned: 0,
    resolved: 0,
    closed: 0,
    hold: 0,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0
  };

  // Filter tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      // Search
      const q = searchTerm.toLowerCase().trim();
      const matchSearch = !q ||
        t.ticketNumber?.toLowerCase().includes(q) ||
        t.subject?.toLowerCase().includes(q) ||
        t.department?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q) ||
        t.originalConsultant?.toLowerCase().includes(q) ||
        t.reporterName?.toLowerCase().includes(q);

      // Status
      const matchStatus = statusFilter === 'all' || t.status?.toLowerCase() === statusFilter.toLowerCase();

      // Priority
      const matchPriority = priorityFilter === 'all' || t.priority?.toLowerCase() === priorityFilter.toLowerCase();

      return matchSearch && matchStatus && matchPriority;
    });
  }, [tickets, searchTerm, statusFilter, priorityFilter]);

  // Paginated tickets
  const totalFiltered = filteredTickets.length;
  const totalPages = Math.ceil(totalFiltered / rowsPerPage) || 1;
  const paginatedTickets = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredTickets.slice(start, start + rowsPerPage);
  }, [filteredTickets, page, rowsPerPage]);

  const getPriorityBadgeVariant = (priority) => {
    const p = (priority || '').toLowerCase();
    if (p === 'critical') return 'danger';
    if (p === 'high') return 'warning';
    if (p === 'medium') return 'default';
    return 'info';
  };

  const getStatusBadgeVariant = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'resolved' || s === 'closed') return 'success';
    if (s === 'assigned' || s === 'in progress') return 'info';
    if (s === 'hold' || s === 'on hold') return 'warning';
    return 'default';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        className="w-full max-w-7xl max-h-[92vh] bg-white dark:bg-[#0b0f19] border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* ── MODAL HEADER ─────────────────────────────────────────────── */}
        <div className="px-6 py-4.5 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111622] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/10 dark:bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  {reportType === 'yearly' ? 'Annual Financial Year Report' : 'Ticket Summary Report'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25">
                  {reportPeriod}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                <span>{clientName} {clientShort ? `(${clientShort})` : ''}</span>
                <span>&bull;</span>
                <span>Total: {tickets.length} Ticket{tickets.length !== 1 ? 's' : ''}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
                title="Download as Excel spreadsheet"
              >
                <Download size={14} />
                Download Excel (.xlsx)
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-200/60 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              title="Close modal"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── METRICS SUMMARY STRIP ─────────────────────────────────────── */}
        <div className="px-6 py-3 bg-slate-100/70 dark:bg-[#131b2c] border-b border-slate-200 dark:border-white/5 flex flex-wrap items-center gap-3 text-xs shrink-0 overflow-x-auto">
          <div className="px-3 py-1 rounded-xl bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 flex items-center gap-2 font-bold">
            <span className="text-slate-400 uppercase text-[10px]">Total Logged</span>
            <span className="text-slate-900 dark:text-white font-black text-sm">{summaryCounts.total}</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 flex items-center gap-2 font-bold">
            <span className="text-blue-500 uppercase text-[10px]">Open / Pending</span>
            <span className="text-blue-600 dark:text-blue-400 font-black text-sm">{summaryCounts.open}</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 flex items-center gap-2 font-bold">
            <span className="text-indigo-500 uppercase text-[10px]">Assigned</span>
            <span className="text-indigo-600 dark:text-indigo-400 font-black text-sm">{summaryCounts.assigned}</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 flex items-center gap-2 font-bold">
            <span className="text-emerald-500 uppercase text-[10px]">Resolved / Closed</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm">{summaryCounts.resolved + summaryCounts.closed}</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 flex items-center gap-2 font-bold">
            <span className="text-amber-500 uppercase text-[10px]">On Hold</span>
            <span className="text-amber-600 dark:text-amber-400 font-black text-sm">{summaryCounts.hold}</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 flex items-center gap-2 font-bold">
            <span className="text-red-500 uppercase text-[10px]">Critical / High</span>
            <span className="text-red-600 dark:text-red-400 font-black text-sm">{summaryCounts.critical + summaryCounts.high}</span>
          </div>
        </div>

        {/* ── SEARCH & FILTER CONTROLS ──────────────────────────────────── */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-white/5 bg-white dark:bg-[#0b0f19] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 flex-1 min-w-[240px] max-w-md">
            <div className="relative w-full">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ticket no, subject, dept, consultant, reporter..."
                className="w-full bg-slate-100 dark:bg-[#161f30] border border-slate-200 dark:border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-slate-100 dark:bg-[#161f30] border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="assigned">Assigned</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="hold">On Hold</option>
            </select>

            {/* Priority Filter */}
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              className="bg-slate-100 dark:bg-[#161f30] border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {/* ── TABLE VIEW ────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-auto custom-scrollbar relative">
          {isLoading ? (
            <div className="py-24 text-center">
              <RefreshCw size={24} className="animate-spin text-blue-500 mx-auto mb-3" />
              <p className="text-xs font-bold text-slate-500 uppercase tracking-widest animate-pulse">
                Loading report records...
              </p>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="py-24 text-center text-slate-400">
              <FileSpreadsheet size={36} className="mx-auto mb-2 opacity-40 text-blue-500" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-400">No ticket records found</p>
              <p className="text-xs text-slate-500 mt-1">Try adjusting your search or filters.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-[#151c2c] border-b border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-3.5 text-center whitespace-nowrap">Sr. No.</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Ticket No.</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Creation Date</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Creation Time</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Dept</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 min-w-[200px]">Subject</th>
                  <th className="py-3 px-3 text-center">Priority</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Original Assigned Consultant</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Resolution Date</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Reporter Name</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-800 dark:text-slate-200">
                {paginatedTickets.map((t) => (
                  <tr key={t.srNo} className="hover:bg-slate-50 dark:hover:bg-slate-800/25 transition-colors">
                    {/* Sr. No. */}
                    <td className="py-3 px-3.5 text-center font-mono text-slate-400">
                      {t.srNo}
                    </td>

                    {/* Ticket No */}
                    <td className="py-3 px-3.5 font-bold font-mono text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      {t.ticketNumber}
                    </td>

                    {/* Creation Date */}
                    <td className="py-3 px-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {t.creationDate}
                    </td>

                    {/* Creation Time */}
                    <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap">
                      {t.creationTime}
                    </td>

                    {/* Dept */}
                    <td className="py-3 px-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium">
                      {t.department}
                    </td>

                    {/* Category */}
                    <td className="py-3 px-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {t.category}
                    </td>

                    {/* Subject */}
                    <td className="py-3 px-4 max-w-xs font-semibold text-slate-900 dark:text-white" title={t.subject}>
                      <span className="line-clamp-2">{t.subject}</span>
                    </td>

                    {/* Priority */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <Badge variant={getPriorityBadgeVariant(t.priority)}>
                        {t.priority}
                      </Badge>
                    </td>

                    {/* Original Consultant */}
                    <td className="py-3 px-3.5 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {t.originalConsultant}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <Badge variant={getStatusBadgeVariant(t.status)}>
                        {t.status}
                      </Badge>
                    </td>

                    {/* Resolution Date */}
                    <td className="py-3 px-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap font-mono text-[11px]">
                      {t.resolutionDate}
                    </td>

                    {/* Reporter Name */}
                    <td className="py-3 px-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium">
                      {t.reporterName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* ── MODAL FOOTER & PAGINATION ─────────────────────────────────── */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111622] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
          <div>
            Showing <strong>{filteredTickets.length > 0 ? (page - 1) * rowsPerPage + 1 : 0}</strong> to{' '}
            <strong>{Math.min(page * rowsPerPage, totalFiltered)}</strong> of <strong>{totalFiltered}</strong> tickets
            {totalFiltered !== tickets.length && ` (filtered from ${tickets.length})`}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg bg-slate-200/60 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition-colors cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="font-semibold text-slate-700 dark:text-slate-300 px-2">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg bg-slate-200/60 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition-colors cursor-pointer"
              title="Next Page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
