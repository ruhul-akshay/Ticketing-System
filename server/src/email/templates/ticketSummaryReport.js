import { emailWrapper, getClientUrl } from '../layout.js';
import { ctaButton, signOff } from '../components.js';

/**
 * HTML Email Template for Automated Ticket Summary Report
 * Delivered to Client with .xlsx attachment
 */
export const ticketSummaryReportTemplate = ({
  client,
  reportType, // 'monthly' | 'yearly' | 'manual'
  reportPeriod, // e.g. "October 2026" or "FY 2025-26"
  ticketCount = 0,
  fileName = '',
  generationDate = new Date(),
  clientShortName = ''
}) => {
  const isMonthly = reportType === 'monthly';
  const reportTypeName = isMonthly ? 'Monthly Ticket Summary Report' : 'Annual Financial Year Ticket Report';
  const periodLabel = isMonthly ? 'Billing Month' : 'Financial Year';

  const formattedDate = new Date(generationDate).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const body = `
    <!-- Report Title Banner -->
    <div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border-radius:12px;padding:24px;margin-bottom:24px;border:1px solid #334155;">
      <div style="display:inline-block;padding:4px 10px;background:rgba(59,130,246,0.15);border:1px solid rgba(59,130,246,0.3);border-radius:6px;margin-bottom:12px;">
        <span style="color:#60a5fa;font-size:10px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;">
          AUTOMATED CLIENT REPORT
        </span>
      </div>
      <h2 style="color:#ffffff;font-size:20px;font-weight:800;margin:0 0 6px 0;letter-spacing:-0.02em;">
        ${reportTypeName}
      </h2>
      <p style="color:#94a3b8;font-size:13px;margin:0;font-weight:500;">
        ${client.name} &bull; ${reportPeriod}
      </p>
    </div>

    <!-- Intro Greeting -->
    <p style="font-size:15px;color:#1e293b;margin:0 0 16px 0;line-height:1.6;">
      Dear <strong>${client.name}</strong> Team,
    </p>

    <p style="font-size:14px;color:#475569;margin:0 0 24px 0;line-height:1.7;">
      Please find attached your official <strong>${reportTypeName}</strong> for the period <strong>${reportPeriod}</strong>. 
      This report contains a complete and transparent breakdown of all support tickets logged under your organization, 
      including resolution timelines, assigned consultants, and status details.
    </p>

    <!-- Key Metrics Grid -->
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
      <tr>
        <td width="32%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;text-align:center;">
          <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:4px;">
            Total Tickets
          </div>
          <div style="color:#0f172a;font-size:24px;font-weight:900;">
            ${ticketCount}
          </div>
        </td>
        <td width="2%">&nbsp;</td>
        <td width="32%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;text-align:center;">
          <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:4px;">
            ${periodLabel}
          </div>
          <div style="color:#2563eb;font-size:13px;font-weight:800;margin-top:5px;">
            ${reportPeriod}
          </div>
        </td>
        <td width="2%">&nbsp;</td>
        <td width="32%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;text-align:center;">
          <div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:4px;">
            Generated Date
          </div>
          <div style="color:#0f172a;font-size:13px;font-weight:800;margin-top:5px;">
            ${formattedDate}
          </div>
        </td>
      </tr>
    </table>

    <!-- Attachment Notice Box -->
    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:16px;margin-bottom:24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td width="36" style="vertical-align:top;">
            <span style="font-size:22px;">📊</span>
          </td>
          <td style="vertical-align:middle;">
            <div style="color:#166534;font-size:13px;font-weight:800;margin-bottom:2px;">
              Attachment: ${fileName || 'Ticket_Summary_Report.xlsx'}
            </div>
            <div style="color:#15803d;font-size:12px;line-height:1.5;">
              The comprehensive ticket spreadsheet (.xlsx) is attached directly to this email. You may open it in Microsoft Excel, Google Sheets, or any compatible application.
            </div>
          </td>
        </tr>
      </table>
    </div>

    <!-- Portal Link Button -->
    <div style="text-align:center;margin:28px 0;">
      ${ctaButton(getClientUrl(), 'Access Client Support Portal', 'blue')}
    </div>

    <!-- Sign-off -->
    ${signOff()}
  `;

  return emailWrapper(body);
};
