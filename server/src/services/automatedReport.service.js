import * as XLSX from 'xlsx';
import mongoose from 'mongoose';
import Client from '../models/Client.js';
import ClientUser from '../models/ClientUser.js';
import Ticket from '../models/Ticket.js';
import SystemSetting from '../models/SystemSetting.js';
import ReportHistory from '../models/ReportHistory.js';
import { sendMail } from '../email/transporter.js';
import { ticketSummaryReportTemplate } from '../email/templates/ticketSummaryReport.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/AppError.js';

// ── Date Formatting Helpers ──────────────────────────────────────────────────
export const formatDateDDMMYYYY = (date) => {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export const formatTimeHHMM = (date) => {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

export const formatDateTimeStr = (date) => {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  return `${formatDateDDMMYYYY(d)} ${formatTimeHHMM(d)}`;
};

// ── Period Range Generators ──────────────────────────────────────────────────

/**
 * Returns date range for a calendar month
 * @param {number} year e.g. 2026
 * @param {number} month 1 to 12
 */
export const getMonthDateRange = (year, month) => {
  const y = Number(year);
  const m = Number(month);
  const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
  const endDate = new Date(y, m, 0, 23, 59, 59, 999);
  
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = monthNames[m - 1] || `Month ${m}`;
  const reportPeriod = `${monthName} ${y}`;
  const periodKey = `monthly-${y}-${String(m).padStart(2, '0')}`;

  return { startDate, endDate, reportPeriod, periodKey, year: y, month: m };
};

/**
 * Returns previous calendar month date range relative to a given reference date
 */
export const getPreviousMonthDateRange = (refDate = new Date()) => {
  const d = new Date(refDate);
  // Subtract 1 month
  d.setDate(1); // Set to 1st to avoid overflow issues (e.g. March 31 -> Feb 28)
  d.setMonth(d.getMonth() - 1);
  return getMonthDateRange(d.getFullYear(), d.getMonth() + 1);
};

/**
 * Returns date range for an Indian Financial Year (1st April to 31st March)
 * @param {number} startYear e.g. 2025 for FY 2025-26
 */
export const getFinancialYearDateRange = (startYear) => {
  const y = Number(startYear);
  const endYear = y + 1;
  const startDate = new Date(y, 3, 1, 0, 0, 0, 0); // 1st April
  const endDate = new Date(endYear, 2, 31, 23, 59, 59, 999); // 31st March
  const shortEndYear = String(endYear).slice(-2);
  const reportPeriod = `FY ${y}–${shortEndYear} (01-Apr-${y} to 31-Mar-${endYear})`;
  const periodKey = `yearly-${y}-${endYear}`;

  return { startDate, endDate, reportPeriod, periodKey, startYear: y, endYear };
};

/**
 * Returns immediately preceding Indian Financial Year relative to a given date
 * (If today is 1st April 2027, preceding FY was 1st April 2026 to 31st March 2027)
 */
export const getPrecedingFinancialYearDateRange = (refDate = new Date()) => {
  const d = new Date(refDate);
  const currentYear = d.getFullYear();
  const currentMonth = d.getMonth(); // 0-indexed: Jan=0, Apr=3
  
  // If current month is April or later (month >= 3), preceding completed FY started last year
  // If current month is Jan/Feb/Mar (month < 3), preceding completed FY started 2 years ago
  const startYear = currentMonth >= 3 ? currentYear - 1 : currentYear - 2;
  return getFinancialYearDateRange(startYear);
};

// ── Original Consultant Resolver ─────────────────────────────────────────────
export const resolveOriginalAssignedConsultant = (ticket) => {
  if (Array.isArray(ticket.assignmentHistory) && ticket.assignmentHistory.length > 0) {
    // 1. Look for the first assignment where assignee is explicitly a consultant
    const firstConsultant = ticket.assignmentHistory.find(
      (h) => (h.assignedTo?.role === 'consultant' || h.forwardedTo?.role === 'consultant')
    );
    if (firstConsultant) {
      const c = firstConsultant.assignedTo?.role === 'consultant'
        ? firstConsultant.assignedTo
        : firstConsultant.forwardedTo;
      if (c?.name) return c.name;
    }

    // 2. Look for first assignment where assignee is not superadmin
    const nonAdmin = ticket.assignmentHistory.find(
      (h) => (h.action === 'initial_assignment' || h.action === 'assign') &&
             h.assignedTo?.role !== 'superadmin' &&
             h.assignedTo?.name
    );
    if (nonAdmin?.assignedTo?.name) return nonAdmin.assignedTo.name;

    // 3. First assignment entry with a valid name
    const firstAny = ticket.assignmentHistory.find(h => h.assignedTo?.name || h.forwardedTo?.name);
    if (firstAny) {
      return firstAny.assignedTo?.name || firstAny.forwardedTo?.name;
    }
  }

  // 4. Check assignedConsultants list
  if (Array.isArray(ticket.assignedConsultants) && ticket.assignedConsultants.length > 0) {
    const firstCc = ticket.assignedConsultants.find(c => c && c.name);
    if (firstCc?.name) return firstCc.name;
  }

  // 5. Check assignedTo
  if (ticket.assignedTo?.name) {
    return ticket.assignedTo.name;
  }

  return 'Unassigned';
};

// ── Reporter Name Resolver ───────────────────────────────────────────────────
export const resolveReporterName = (ticket) => {
  if (ticket.reporterName && typeof ticket.reporterName === 'string') {
    return ticket.reporterName;
  }
  if (ticket.clientUser?.name) return ticket.clientUser.name;
  if (ticket.createdBy?.name) return ticket.createdBy.name;
  return '—';
};

// ── Client Tickets Fetcher ───────────────────────────────────────────────────
export const getTicketsForClientPeriod = async (clientId, startDate, endDate) => {
  // Find all client user IDs associated with this client
  const clientUsers = await ClientUser.find({ client: clientId }).select('_id');
  const clientUserIds = clientUsers.map((u) => u._id);

  const query = {
    $and: [
      {
        createdAt: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
      },
      {
        $or: [
          { client: clientId },
          { createdBy: { $in: clientUserIds } },
          { clientUser: { $in: clientUserIds } }
        ]
      },
      // Client reports should not include private internal consultant-only tickets
      {
        $or: [
          { isInternal: false },
          { isInternal: { $exists: false } },
          { isInternal: true, isVisibleToClient: true }
        ]
      }
    ]
  };

  return await Ticket.find(query)
    .populate([
      { path: 'department', select: 'name' },
      { path: 'createdBy', select: 'name email role' },
      { path: 'clientUser', select: 'name email role' },
      { path: 'assignedTo', select: 'name email role' },
      { path: 'assignedConsultants', select: 'name email role' },
      { path: 'assignmentHistory.assignedTo', select: 'name email role' },
      { path: 'assignmentHistory.forwardedTo', select: 'name email role' }
    ])
    .sort({ createdAt: 1 }) // Sequential chronological order
    .lean();
};

// ── Structured Ticket Data Formatter (For View & Display) ─────────────────────
export const formatTicketReportData = (tickets = []) => {
  return tickets.map((t, idx) => {
    const rawPriority = t.priority || 'medium';
    const priority = rawPriority.charAt(0).toUpperCase() + rawPriority.slice(1);
    const rawStatus = t.status || 'open';
    const status = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);

    let resDateStr = '—';
    const isResolved = ['resolved', 'closed'].includes(rawStatus.toLowerCase());
    const resDateVal = t.actualResolutionDate || t.solvedAt || (isResolved ? t.updatedAt : null);
    if (isResolved && resDateVal) {
      resDateStr = formatDateDDMMYYYY(resDateVal);
    }

    return {
      srNo: idx + 1,
      ticketNumber: t.ticketNumber || '—',
      creationDate: formatDateDDMMYYYY(t.createdAt),
      creationTime: formatTimeHHMM(t.createdAt),
      rawCreatedAt: t.createdAt,
      department: t.department?.name || t.departmentName || '—',
      category: t.category || '—',
      subject: t.title || '—',
      priority,
      originalConsultant: resolveOriginalAssignedConsultant(t),
      status,
      resolutionDate: resDateStr,
      reporterName: resolveReporterName(t)
    };
  });
};

export const computeReportSummaryCounts = (tickets = []) => {
  const counts = {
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

  tickets.forEach((t) => {
    const s = (t.status || 'open').toLowerCase();
    if (s === 'open' || s === 'pending') counts.open++;
    else if (s === 'assigned') counts.assigned++;
    else if (s === 'resolved') counts.resolved++;
    else if (s === 'closed') counts.closed++;
    else if (s === 'hold' || s === 'on hold') counts.hold++;

    const p = (t.priority || 'medium').toLowerCase();
    if (p === 'critical') counts.critical++;
    else if (p === 'high') counts.high++;
    else if (p === 'medium') counts.medium++;
    else if (p === 'low') counts.low++;
  });

  return counts;
};

// ── Excel Report Generator (.xlsx) ───────────────────────────────────────────
export const generateReportWorkbook = ({
  client,
  reportType, // 'monthly' | 'yearly' | 'manual'
  reportPeriod,
  generationDate = new Date(),
  tickets = []
}) => {
  const reportTypeTitle = reportType === 'monthly'
    ? 'TICKET SUMMARY REPORT — MONTHWISE'
    : (reportType === 'yearly' ? 'TICKET REPORT — YEARWISE (FINANCIAL YEAR)' : 'TICKET SUMMARY REPORT');

  const generationStr = formatDateTimeStr(generationDate);
  const clientDisplayName = client ? `${client.name || 'Client'}${client.companyShortName ? ` (${client.companyShortName})` : ''}` : 'Client';

  // Build Sheet Data Array of Arrays (AOA)
  const aoa = [
    ['AKSHAY SOFTWARE TECHNOLOGIES PRIVATE LIMITED'],
    [reportTypeTitle],
    ['Client Organization:', clientDisplayName, '', '', '', '', 'Reporting Period:', reportPeriod, '', '', '', ''],
    ['Generated Timestamp:', generationStr, '', '', '', '', 'Total Ticket Records:', tickets.length, '', '', '', ''],
    [], // Blank separation row
    [
      'Sr. No.',
      'Ticket No.',
      'Creation Date',
      'Creation Time',
      'Dept',
      'Category',
      'Subject',
      'Priority',
      'Original Assigned Consultant',
      'Status',
      'Resolution Date',
      'Reporter Name'
    ]
  ];

  // Populate formatted ticket rows
  const formattedRows = formatTicketReportData(tickets);
  formattedRows.forEach((row) => {
    aoa.push([
      row.srNo,
      row.ticketNumber,
      row.creationDate,
      row.creationTime,
      row.department,
      row.category,
      row.subject,
      row.priority,
      row.originalConsultant,
      row.status,
      row.resolutionDate,
      row.reporterName
    ]);
  });

  // Summary Metrics Section at bottom
  const summaryCounts = computeReportSummaryCounts(tickets);
  const summaryHeaderRowIdx = aoa.length + 1; // 0-indexed row for summary header

  aoa.push([]); // blank separation row
  aoa.push(['EXECUTIVE METRICS & SUMMARY']);
  aoa.push(['Total Tickets Logged', summaryCounts.total]);
  aoa.push(['Open & Pending Tickets', summaryCounts.open]);
  aoa.push(['Assigned Tickets', summaryCounts.assigned]);
  aoa.push(['Resolved & Closed Tickets', summaryCounts.resolved + summaryCounts.closed]);
  aoa.push(['On Hold Tickets', summaryCounts.hold]);
  aoa.push(['Critical Priority Tickets', summaryCounts.critical]);
  aoa.push(['High Priority Tickets', summaryCounts.high]);
  aoa.push(['Medium & Low Priority Tickets', summaryCounts.medium + summaryCounts.low]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Set professional column widths
  ws['!cols'] = [
    { wch: 9 },  // Sr. No.
    { wch: 19 }, // Ticket No.
    { wch: 16 }, // Creation Date
    { wch: 15 }, // Creation Time
    { wch: 22 }, // Dept
    { wch: 22 }, // Category
    { wch: 42 }, // Subject
    { wch: 14 }, // Priority
    { wch: 28 }, // Original Assigned Consultant
    { wch: 16 }, // Status
    { wch: 22 }, // Resolution Date
    { wch: 24 }  // Reporter Name
  ];

  // Professional Merged Cells Header
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }, // Row 1: Company Title merged across A-L
    { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } }, // Row 2: Report Type merged across A-L
    { s: { r: 2, c: 1 }, e: { r: 2, c: 5 } },  // Row 3: Client Name merged B3:F3
    { s: { r: 2, c: 7 }, e: { r: 2, c: 11 } }, // Row 3: Period merged H3:L3
    { s: { r: 3, c: 1 }, e: { r: 3, c: 5 } },  // Row 4: Generation Date merged B4:F4
    { s: { r: 3, c: 7 }, e: { r: 3, c: 11 } }, // Row 4: Total Tickets merged H4:L4
    { s: { r: summaryHeaderRowIdx, c: 0 }, e: { r: summaryHeaderRowIdx, c: 3 } } // Executive Summary Title merged A:D
  ];

  // Auto-Filter: Add Excel filter dropdowns on Row 6 (headers)
  const lastTicketRow = 6 + Math.max(tickets.length, 1);
  ws['!autofilter'] = { ref: `A6:L${lastTicketRow}` };

  // Freeze Panes: Lock top 6 rows so header is sticky while scrolling
  ws['!views'] = [{ state: 'frozen', ySplit: 6, xSplit: 0, activeCell: 'A7' }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Ticket Summary');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  // Generate safe filename e.g. Ticket_Report_October_2026_Fristam.xlsx
  const safeClientShort = ((client && (client.companyShortName || client.initials || client.name)) || 'Client')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  const safePeriod = reportPeriod.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `Ticket_Report_${safePeriod}_${safeClientShort}.xlsx`;

  return { buffer, fileName };
};

// ── Client Report Recipients Resolver ────────────────────────────────────────
export const resolveClientRecipients = async (client, reportType) => {
  const recipients = new Set();

  // 1. Check custom configured recipients on client
  const customRecipients = client.automatedReports?.[reportType]?.recipients;
  if (Array.isArray(customRecipients)) {
    customRecipients.forEach(email => {
      if (typeof email === 'string' && email.includes('@')) {
        recipients.add(email.trim().toLowerCase());
      }
    });
  }

  // 2. If no custom recipients specified, use registered client contact email
  if (recipients.size === 0 && client.contactEmail && client.contactEmail.includes('@')) {
    recipients.add(client.contactEmail.trim().toLowerCase());
  }

  // 3. Include primary contact user for this client
  const primaryContacts = await ClientUser.find({
    client: client._id,
    isPrimaryContact: true,
    status: 'active'
  }).select('email');

  primaryContacts.forEach(u => {
    if (u.email && u.email.includes('@')) {
      recipients.add(u.email.trim().toLowerCase());
    }
  });

  // 4. Fallback: If still no recipient, pick active client users
  if (recipients.size === 0) {
    const activeUsers = await ClientUser.find({
      client: client._id,
      status: 'active'
    }).select('email').limit(2);
    activeUsers.forEach(u => {
      if (u.email && u.email.includes('@')) {
        recipients.add(u.email.trim().toLowerCase());
      }
    });
  }

  return Array.from(recipients);
};

// ── Global Settings Helper ───────────────────────────────────────────────────
export const getGlobalReportSettings = async () => {
  const monthlySetting = await SystemSetting.findOne({ key: 'automatedReports_monthly_enabled' });
  const yearlySetting = await SystemSetting.findOne({ key: 'automatedReports_yearly_enabled' });

  return {
    monthlyEnabled: monthlySetting ? monthlySetting.value !== false : true,
    yearlyEnabled: yearlySetting ? yearlySetting.value !== false : true
  };
};

export const updateGlobalReportSettings = async ({ monthlyEnabled, yearlyEnabled }) => {
  if (monthlyEnabled !== undefined) {
    await SystemSetting.findOneAndUpdate(
      { key: 'automatedReports_monthly_enabled' },
      { value: Boolean(monthlyEnabled) },
      { upsert: true, new: true }
    );
  }
  if (yearlyEnabled !== undefined) {
    await SystemSetting.findOneAndUpdate(
      { key: 'automatedReports_yearly_enabled' },
      { value: Boolean(yearlyEnabled) },
      { upsert: true, new: true }
    );
  }
  return await getGlobalReportSettings();
};

// ── Single Client Report Pipeline ────────────────────────────────────────────
export const generateAndSendReportForClient = async ({
  clientId,
  reportType, // 'monthly' | 'yearly' | 'manual'
  startDate,
  endDate,
  reportPeriod,
  periodKey,
  isManual = false,
  sendEmail = true,
  generatedBy = null,
  generatedByName = 'Automated System',
  customRecipients = null
}) => {
  const client = await Client.findById(clientId);
  if (!client) {
    throw new AppError('Client not found', 404);
  }

  // If automated, check client-level enabled switch
  if (!isManual) {
    const isClientEnabled = client.automatedReports?.[reportType]?.enabled !== false;
    if (!isClientEnabled) {
      logger.info(`[Report Scheduler] Skipping client ${client.name}: ${reportType} report disabled for client.`);
      return { skipped: true, reason: 'Client disabled report' };
    }

    // Duplicate guard: Prevent duplicate sending for the same period
    const existingSent = await ReportHistory.findOne({
      client: client._id,
      periodKey,
      deliveryStatus: 'Sent'
    });
    if (existingSent) {
      logger.info(`[Report Scheduler] Duplicate prevented for client ${client.name}: already sent for ${periodKey}`);
      return { skipped: true, reason: 'Already delivered for this period' };
    }
  }

  // 1. Fetch tickets for period
  const tickets = await getTicketsForClientPeriod(client._id, startDate, endDate);

  // 2. Generate Excel Buffer
  const { buffer, fileName } = generateReportWorkbook({
    client,
    reportType,
    reportPeriod,
    generationDate: new Date(),
    tickets
  });

  // 3. Resolve Recipients
  let recipients = [];
  if (Array.isArray(customRecipients) && customRecipients.length > 0) {
    recipients = customRecipients.filter(e => typeof e === 'string' && e.includes('@'));
  } else {
    recipients = await resolveClientRecipients(client, reportType);
  }

  let deliveryStatus = sendEmail ? (recipients.length > 0 ? 'Sent' : 'Failed') : 'Generated Only';
  let errorMessage = sendEmail && recipients.length === 0 ? 'No valid recipient email addresses configured for this client.' : null;

  // 4. Send Email (if requested)
  if (sendEmail && recipients.length > 0) {
    try {
      const emailHtml = ticketSummaryReportTemplate({
        client,
        reportType,
        reportPeriod,
        ticketCount: tickets.length,
        fileName,
        generationDate: new Date(),
        clientShortName: client.companyShortName || client.name
      });

      const emailSubject = `📊 [ASTPL] ${reportType === 'yearly' ? 'Annual Ticket Report' : 'Ticket Summary Report'} — ${reportPeriod}`;

      await sendMail({
        to: recipients,
        subject: emailSubject,
        html: emailHtml,
        attachments: [
          {
            filename: fileName,
            content: buffer,
            contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          }
        ],
        clientShortName: client.companyShortName || client.name
      });

      logger.info(`✅ Report emailed successfully to client ${client.name} (${recipients.join(', ')})`);
    } catch (err) {
      logger.error(`❌ Failed to send report email to client ${client.name}: ${err.message}`);
      deliveryStatus = 'Failed';
      errorMessage = err.message;
    }
  }

  // 5. Record in ReportHistory
  const historyRecord = await ReportHistory.create({
    client: client._id,
    clientName: client.name,
    reportType,
    reportPeriod,
    periodKey,
    startDate,
    endDate,
    generationDate: new Date(),
    generatedBy,
    generatedByName,
    recipients,
    ticketCount: tickets.length,
    deliveryStatus,
    errorMessage,
    fileName,
    fileData: buffer // Stored for on-demand download from history
  });

  return {
    success: deliveryStatus === 'Sent' || deliveryStatus === 'Generated Only',
    reportHistoryId: historyRecord._id,
    ticketCount: tickets.length,
    recipients,
    fileName,
    deliveryStatus,
    errorMessage,
    buffer
  };
};

// ── Batch Monthly Automated Job ──────────────────────────────────────────────
export const runMonthlyAutomatedReports = async () => {
  logger.info('🚀 [Report Scheduler] Starting Monthly Automated Ticket Summary job...');

  const globalSettings = await getGlobalReportSettings();
  if (!globalSettings.monthlyEnabled) {
    logger.info('⏸️ [Report Scheduler] Monthly automated reports globally DISABLED in system settings. Skipping.');
    return { skipped: true, reason: 'Globally disabled' };
  }

  const { startDate, endDate, reportPeriod, periodKey } = getPreviousMonthDateRange(new Date());
  logger.info(`📅 [Report Scheduler] Target Month: ${reportPeriod} (${periodKey}) [${startDate.toISOString()} to ${endDate.toISOString()}]`);

  const activeClients = await Client.find({ status: 'active' });
  logger.info(`📋 [Report Scheduler] Found ${activeClients.length} active client(s) to process.`);

  const results = [];
  for (const client of activeClients) {
    try {
      const res = await generateAndSendReportForClient({
        clientId: client._id,
        reportType: 'monthly',
        startDate,
        endDate,
        reportPeriod,
        periodKey,
        isManual: false,
        sendEmail: true,
        generatedByName: 'Monthly Automated Scheduler'
      });
      results.push({ client: client.name, ...res });
    } catch (err) {
      logger.error(`❌ [Report Scheduler] Error processing monthly report for client ${client.name}: ${err.message}`);
      results.push({ client: client.name, success: false, error: err.message });
    }
  }

  logger.info(`🏁 [Report Scheduler] Monthly automated reports job completed. Processed ${results.length} client(s).`);
  return { completed: true, reportPeriod, periodKey, results };
};

// ── Batch Yearly (FY) Automated Job ──────────────────────────────────────────
export const runYearlyAutomatedReports = async () => {
  logger.info('🚀 [Report Scheduler] Starting Annual Financial Year Automated Ticket Summary job...');

  const globalSettings = await getGlobalReportSettings();
  if (!globalSettings.yearlyEnabled) {
    logger.info('⏸️ [Report Scheduler] Yearly automated reports globally DISABLED in system settings. Skipping.');
    return { skipped: true, reason: 'Globally disabled' };
  }

  const { startDate, endDate, reportPeriod, periodKey } = getPrecedingFinancialYearDateRange(new Date());
  logger.info(`📅 [Report Scheduler] Target Financial Year: ${reportPeriod} (${periodKey}) [${startDate.toISOString()} to ${endDate.toISOString()}]`);

  const activeClients = await Client.find({ status: 'active' });
  logger.info(`📋 [Report Scheduler] Found ${activeClients.length} active client(s) to process.`);

  const results = [];
  for (const client of activeClients) {
    try {
      const res = await generateAndSendReportForClient({
        clientId: client._id,
        reportType: 'yearly',
        startDate,
        endDate,
        reportPeriod,
        periodKey,
        isManual: false,
        sendEmail: true,
        generatedByName: 'Annual FY Automated Scheduler'
      });
      results.push({ client: client.name, ...res });
    } catch (err) {
      logger.error(`❌ [Report Scheduler] Error processing yearly report for client ${client.name}: ${err.message}`);
      results.push({ client: client.name, success: false, error: err.message });
    }
  }

  logger.info(`🏁 [Report Scheduler] Yearly automated reports job completed. Processed ${results.length} client(s).`);
  return { completed: true, reportPeriod, periodKey, results };
};
