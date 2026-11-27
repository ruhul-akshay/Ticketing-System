import { runMonthlyAutomatedReports, runYearlyAutomatedReports } from '../services/automatedReport.service.js';
import { logger } from '../utils/logger.js';

let _schedulerInterval = null;

/**
 * Checks if automated reports are due today and executes them.
 * Guaranteed idempotent due to ReportHistory periodKey duplicate checks.
 */
export const checkAndRunDueReports = async () => {
  try {
    const now = new Date();
    const dayOfMonth = now.getDate();
    const month = now.getMonth(); // 0-indexed: 0=Jan, 3=Apr, etc.

    // 1. Check Monthly Report: Due on 1st of every month
    if (dayOfMonth === 1) {
      logger.info('🔔 [Report Scheduler] 1st of month detected — checking monthly ticket reports...');
      await runMonthlyAutomatedReports();
    }

    // 2. Check Annual FY Report: Due on 1st April (month === 3 && dayOfMonth === 1)
    if (month === 3 && dayOfMonth === 1) {
      logger.info('🔔 [Report Scheduler] 1st of April detected — checking annual financial year ticket reports...');
      await runYearlyAutomatedReports();
    }
  } catch (err) {
    logger.error(`❌ [Report Scheduler] Unexpected error during schedule check: ${err.message}`, {
      stack: err.stack
    });
  }
};

/**
 * Initializes the report scheduler.
 * Runs an initial check shortly after startup, then checks periodically.
 */
export const initReportScheduler = () => {
  logger.info('⏱️ [Report Scheduler] Initializing automated client report scheduler...');

  // Run initial check 20 seconds after server boot to allow MongoDB to settle
  setTimeout(() => {
    checkAndRunDueReports().catch((err) =>
      logger.error(`[Report Scheduler] Initial run error: ${err.message}`)
    );
  }, 20_000);

  // Periodic check every 30 minutes
  const CHECK_INTERVAL_MS = 30 * 60 * 1000;
  _schedulerInterval = setInterval(() => {
    checkAndRunDueReports().catch((err) =>
      logger.error(`[Report Scheduler] Interval run error: ${err.message}`)
    );
  }, CHECK_INTERVAL_MS);

  // Don't keep Node process alive solely for this interval
  if (_schedulerInterval.unref) {
    _schedulerInterval.unref();
  }

  logger.info('✅ [Report Scheduler] Automated client report scheduler active.');
};

export const stopReportScheduler = () => {
  if (_schedulerInterval) {
    clearInterval(_schedulerInterval);
    _schedulerInterval = null;
    logger.info('🛑 [Report Scheduler] Scheduler stopped.');
  }
};
