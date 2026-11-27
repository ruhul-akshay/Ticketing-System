import asyncHandler from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import Client from '../models/Client.js';
import ReportHistory from '../models/ReportHistory.js';
import * as reportService from '../services/automatedReport.service.js';

// ── GET CONFIG (Global & Per-Client) ─────────────────────────────────────────
export const getReportConfig = asyncHandler(async (req, res) => {
  const globalSettings = await reportService.getGlobalReportSettings();

  const clients = await Client.find({ status: { $ne: 'deleted' } })
    .select('name companyShortName initials contactEmail automatedReports status')
    .sort({ name: 1 })
    .lean();

  const formattedClients = clients.map((c) => ({
    _id: c._id,
    name: c.name,
    companyShortName: c.companyShortName || c.initials || '',
    contactEmail: c.contactEmail || '',
    status: c.status,
    monthly: {
      enabled: c.automatedReports?.monthly?.enabled !== false,
      recipients: c.automatedReports?.monthly?.recipients || []
    },
    yearly: {
      enabled: c.automatedReports?.yearly?.enabled !== false,
      recipients: c.automatedReports?.yearly?.recipients || []
    }
  }));

  res.json({
    global: globalSettings,
    clients: formattedClients
  });
});

// ── UPDATE GLOBAL CONFIG ─────────────────────────────────────────────────────
export const updateGlobalConfig = asyncHandler(async (req, res) => {
  const { monthlyEnabled, yearlyEnabled } = req.body;
  const updated = await reportService.updateGlobalReportSettings({
    monthlyEnabled,
    yearlyEnabled
  });
  res.json({ success: true, settings: updated });
});

// ── UPDATE CLIENT CONFIG ─────────────────────────────────────────────────────
export const updateClientConfig = asyncHandler(async (req, res) => {
  const { clientId } = req.params;
  const { monthly, yearly } = req.body;

  const client = await Client.findById(clientId);
  if (!client) {
    throw new AppError('Client not found', 404);
  }

  if (!client.automatedReports) {
    client.automatedReports = {
      monthly: { enabled: true, recipients: [] },
      yearly: { enabled: true, recipients: [] }
    };
  }

  if (monthly) {
    if (monthly.enabled !== undefined) {
      client.automatedReports.monthly.enabled = Boolean(monthly.enabled);
    }
    if (Array.isArray(monthly.recipients)) {
      client.automatedReports.monthly.recipients = monthly.recipients
        .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
        .filter((e) => e.includes('@'));
    }
  }

  if (yearly) {
    if (yearly.enabled !== undefined) {
      client.automatedReports.yearly.enabled = Boolean(yearly.enabled);
    }
    if (Array.isArray(yearly.recipients)) {
      client.automatedReports.yearly.recipients = yearly.recipients
        .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
        .filter((e) => e.includes('@'));
    }
  }

  await client.save();

  res.json({
    success: true,
    client: {
      _id: client._id,
      name: client.name,
      automatedReports: client.automatedReports
    }
  });
});

// ── MANUAL TRIGGER REPORT GENERATION & SEND ──────────────────────────────────
export const triggerReport = asyncHandler(async (req, res) => {
  const {
    clientId,
    reportType, // 'monthly' | 'yearly'
    month,
    year,
    startYear,
    sendEmail = true,
    customRecipients = null
  } = req.body;

  if (!reportType || !['monthly', 'yearly'].includes(reportType)) {
    throw new AppError('Invalid reportType. Must be "monthly" or "yearly".', 400);
  }

  // Calculate Date Range based on parameters
  let range;
  if (reportType === 'monthly') {
    const targetYear = Number(year) || new Date().getFullYear();
    const targetMonth = Number(month) || (new Date().getMonth() + 1);
    range = reportService.getMonthDateRange(targetYear, targetMonth);
  } else {
    const targetStartYear = Number(startYear) || (new Date().getFullYear() - 1);
    range = reportService.getFinancialYearDateRange(targetStartYear);
  }

  const { startDate, endDate, reportPeriod, periodKey } = range;

  // If specific client selected
  if (clientId && clientId !== 'all') {
    const result = await reportService.generateAndSendReportForClient({
      clientId,
      reportType,
      startDate,
      endDate,
      reportPeriod,
      periodKey,
      isManual: true,
      sendEmail: Boolean(sendEmail),
      generatedBy: req.user._id,
      generatedByName: req.user.name || 'Super Admin',
      customRecipients
    });

    return res.json({
      success: true,
      reportPeriod,
      result
    });
  }

  // If all clients triggered
  const activeClients = await Client.find({ status: 'active' });
  const results = [];

  for (const client of activeClients) {
    try {
      const resItem = await reportService.generateAndSendReportForClient({
        clientId: client._id,
        reportType,
        startDate,
        endDate,
        reportPeriod,
        periodKey,
        isManual: true,
        sendEmail: Boolean(sendEmail),
        generatedBy: req.user._id,
        generatedByName: req.user.name || 'Super Admin'
      });
      results.push({ client: client.name, ...resItem });
    } catch (err) {
      results.push({ client: client.name, success: false, error: err.message });
    }
  }

  res.json({
    success: true,
    reportPeriod,
    totalProcessed: results.length,
    results
  });
});

// ── ON-DEMAND EXCEL DOWNLOAD PREVIEW ─────────────────────────────────────────
export const downloadReportPreview = asyncHandler(async (req, res) => {
  let { clientId, reportType, month, year, startYear } = req.query;

  // Authorization check for client users
  const isSuperAdmin = ['superadmin', 'super admin'].includes((req.user.role || '').toLowerCase());
  if (!isSuperAdmin) {
    // Client user can only download for their own company
    if (!req.user.client) {
      throw new AppError('Access denied: You are not associated with any client company.', 403);
    }
    clientId = String(req.user.client._id || req.user.client);
  }

  if (!clientId) {
    throw new AppError('Client ID is required.', 400);
  }

  const client = await Client.findById(clientId);
  if (!client) {
    throw new AppError('Client not found.', 404);
  }

  let range;
  if (reportType === 'yearly') {
    const targetStartYear = Number(startYear) || (new Date().getFullYear() - 1);
    range = reportService.getFinancialYearDateRange(targetStartYear);
  } else {
    // Default to monthly
    reportType = 'monthly';
    const targetYear = Number(year) || new Date().getFullYear();
    const targetMonth = Number(month) || (new Date().getMonth() + 1);
    range = reportService.getMonthDateRange(targetYear, targetMonth);
  }

  const { startDate, endDate, reportPeriod } = range;
  const tickets = await reportService.getTicketsForClientPeriod(client._id, startDate, endDate);

  const { buffer, fileName } = reportService.generateReportWorkbook({
    client,
    reportType,
    reportPeriod,
    generationDate: new Date(),
    tickets
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
  res.send(buffer);
});

// ── GET LIVE / ON-DEMAND REPORT VIEW DATA (JSON FOR UI PREVIEW) ──────────────
export const getReportViewData = asyncHandler(async (req, res) => {
  let { clientId, reportType, month, year, startYear } = req.query;

  const isSuperAdmin = ['superadmin', 'super admin'].includes((req.user.role || '').toLowerCase());
  if (!isSuperAdmin) {
    if (!req.user.client) {
      throw new AppError('Access denied: You are not associated with any client company.', 403);
    }
    clientId = String(req.user.client._id || req.user.client);
  }

  if (!clientId || clientId === 'all') {
    throw new AppError('Please select a specific client company to view report data.', 400);
  }

  const client = await Client.findById(clientId);
  if (!client) {
    throw new AppError('Client not found.', 404);
  }

  let range;
  if (reportType === 'yearly') {
    const targetStartYear = Number(startYear) || (new Date().getFullYear() - 1);
    range = reportService.getFinancialYearDateRange(targetStartYear);
  } else {
    reportType = 'monthly';
    const targetYear = Number(year) || new Date().getFullYear();
    const targetMonth = Number(month) || (new Date().getMonth() + 1);
    range = reportService.getMonthDateRange(targetYear, targetMonth);
  }

  const { startDate, endDate, reportPeriod } = range;
  const tickets = await reportService.getTicketsForClientPeriod(client._id, startDate, endDate);
  const formattedTickets = reportService.formatTicketReportData(tickets);
  const summaryCounts = reportService.computeReportSummaryCounts(tickets);

  res.json({
    client: {
      _id: client._id,
      name: client.name,
      companyShortName: client.companyShortName || client.initials || ''
    },
    reportType,
    reportPeriod,
    generationDate: new Date(),
    ticketCount: tickets.length,
    summaryCounts,
    tickets: formattedTickets
  });
});

// ── GET HISTORICAL REPORT VIEW DATA (JSON FOR MODAL VIEW) ────────────────────
export const getHistoryReportViewData = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const history = await ReportHistory.findById(id).populate('client', 'name companyShortName initials contactEmail');
  if (!history) {
    throw new AppError('Report record not found.', 404);
  }

  const isSuperAdmin = ['superadmin', 'super admin'].includes((req.user.role || '').toLowerCase());
  if (!isSuperAdmin) {
    const userClientId = String(req.user.client?._id || req.user.client || '');
    if (!userClientId || String(history.client?._id || history.client) !== userClientId) {
      throw new AppError('Access denied: You do not have permission to view this report.', 403);
    }
  }

  const client = history.client;
  const tickets = await reportService.getTicketsForClientPeriod(client._id || history.client, history.startDate, history.endDate);
  const formattedTickets = reportService.formatTicketReportData(tickets);
  const summaryCounts = reportService.computeReportSummaryCounts(tickets);

  res.json({
    reportId: history._id,
    client: {
      _id: client?._id || history.client,
      name: history.clientName || client?.name || 'Client',
      companyShortName: client?.companyShortName || client?.initials || ''
    },
    reportType: history.reportType,
    reportPeriod: history.reportPeriod,
    generationDate: history.generationDate,
    ticketCount: history.ticketCount || tickets.length,
    deliveryStatus: history.deliveryStatus,
    recipients: history.recipients,
    errorMessage: history.errorMessage,
    fileName: history.fileName,
    summaryCounts,
    tickets: formattedTickets
  });
});

// ── GET REPORT HISTORY ───────────────────────────────────────────────────────
export const getReportHistory = asyncHandler(async (req, res) => {
  const { clientId, reportType, page = 1, limit = 20 } = req.query;

  const isSuperAdmin = ['superadmin', 'super admin'].includes((req.user.role || '').toLowerCase());
  const query = {};

  if (!isSuperAdmin) {
    // Non-superadmin: Restrict to their own client
    if (!req.user.client) {
      return res.json({ reports: [], total: 0, page: 1, totalPages: 0 });
    }
    query.client = req.user.client._id || req.user.client;
  } else if (clientId && clientId !== 'all') {
    query.client = clientId;
  }

  if (reportType && reportType !== 'all') {
    query.reportType = reportType;
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [reports, total] = await Promise.all([
    ReportHistory.find(query)
      .populate('client', 'name companyShortName contactEmail')
      .populate('generatedBy', 'name email role')
      .select('-fileData') // Exclude heavy buffer from table listing
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    ReportHistory.countDocuments(query)
  ]);

  res.json({
    reports,
    total,
    page: Number(page),
    totalPages: Math.ceil(total / Number(limit))
  });
});

// ── DOWNLOAD STORED REPORT FROM HISTORY ───────────────────────────────────────
export const downloadHistoryReport = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const history = await ReportHistory.findById(id).select('+fileData');
  if (!history) {
    throw new AppError('Report record not found.', 404);
  }

  // Authorization check
  const isSuperAdmin = ['superadmin', 'super admin'].includes((req.user.role || '').toLowerCase());
  if (!isSuperAdmin) {
    const userClientId = String(req.user.client?._id || req.user.client || '');
    if (!userClientId || String(history.client) !== userClientId) {
      throw new AppError('Access denied: You do not have permission to download this report.', 403);
    }
  }

  let buffer = history.fileData;

  // If buffer was not saved in DB for any reason, regenerate it on the fly
  if (!buffer || buffer.length === 0) {
    const client = await Client.findById(history.client);
    if (!client) throw new AppError('Client associated with report not found.', 404);
    const tickets = await reportService.getTicketsForClientPeriod(client._id, history.startDate, history.endDate);
    const gen = reportService.generateReportWorkbook({
      client,
      reportType: history.reportType,
      reportPeriod: history.reportPeriod,
      generationDate: history.generationDate,
      tickets
    });
    buffer = gen.buffer;
  }

  const safeFileName = encodeURIComponent(history.fileName || 'Ticket_Report.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
  res.send(buffer);
});

// ── RESEND REPORT FROM HISTORY ───────────────────────────────────────────────
export const resendHistoryReport = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { customRecipients } = req.body;

  const history = await ReportHistory.findById(id).select('+fileData');
  if (!history) {
    throw new AppError('Report record not found.', 404);
  }

  const client = await Client.findById(history.client);
  if (!client) {
    throw new AppError('Client associated with report not found.', 404);
  }

  // Resolve recipients
  let recipients = [];
  if (Array.isArray(customRecipients) && customRecipients.length > 0) {
    recipients = customRecipients.filter((e) => typeof e === 'string' && e.includes('@'));
  } else if (history.recipients && history.recipients.length > 0) {
    recipients = history.recipients;
  } else {
    recipients = await reportService.resolveClientRecipients(client, history.reportType);
  }

  if (recipients.length === 0) {
    throw new AppError('No recipient email addresses found for this client.', 400);
  }

  // Ensure buffer exists
  let buffer = history.fileData;
  if (!buffer || buffer.length === 0) {
    const tickets = await reportService.getTicketsForClientPeriod(client._id, history.startDate, history.endDate);
    const gen = reportService.generateReportWorkbook({
      client,
      reportType: history.reportType,
      reportPeriod: history.reportPeriod,
      generationDate: history.generationDate,
      tickets
    });
    buffer = gen.buffer;
    history.fileData = buffer;
  }

  const emailHtml = ticketSummaryReportTemplate({
    client,
    reportType: history.reportType,
    reportPeriod: history.reportPeriod,
    ticketCount: history.ticketCount,
    fileName: history.fileName,
    generationDate: history.generationDate,
    clientShortName: client.companyShortName || client.name
  });

  const emailSubject = `📊 [ASTPL] ${history.reportType === 'yearly' ? 'Annual Ticket Report' : 'Ticket Summary Report'} — ${history.reportPeriod}`;

  await sendMail({
    to: recipients,
    subject: emailSubject,
    html: emailHtml,
    attachments: [
      {
        filename: history.fileName,
        content: buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }
    ],
    clientShortName: client.companyShortName || client.name
  });

  history.deliveryStatus = 'Sent';
  history.errorMessage = null;
  history.recipients = recipients;
  history.retryCount = (history.retryCount || 0) + 1;
  await history.save();

  res.json({
    success: true,
    message: `Report successfully resent to ${recipients.join(', ')}`,
    recipients
  });
});
