import React, { useRef, useEffect } from 'react';
import { extractPastedImages } from '../../features/consultant/detail/TicketConversation';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { X, Clock, AlertCircle, Building2, Tag, CheckCircle, Download, File, Star, Send, MessageSquare, UploadCloud, Radio, Shield, User, Settings, Trash2, ChevronDown, Eye, Lock, ExternalLink, Bot, UserCheck, ArrowRight, Calendar, Activity, Pencil } from 'lucide-react';
import api, { API_BASE_URL } from '../../api/mockAxios';
import { extractDocxText } from '../../utils/docxPreview';
import { useTicketStore } from '../../store/useTicketStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useConsultantStore } from '../../store/useConsultantStore';
import { formatDateTime, formatRelativeTime } from '../../utils/formatters';
import { resolveConsultantInfo } from '../../features/consultant/detail/TicketWorkLogsSection';
import TicketStatusBadge from './TicketStatusBadge';
import * as XLSX from 'xlsx';

const formatHoursToHM = (hoursVal) => {
  const totalMinutes = Math.round(Number(hoursVal || 0) * 60);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs > 0 && mins > 0) {
    return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} and ${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }
  if (hrs > 0) {
    return `${hrs} ${hrs === 1 ? 'hour' : 'hours'}`;
  }
  if (mins > 0) {
    return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }
  return '0 hours';
};

const formatCompactHM = (hoursVal) => {
  const totalMinutes = Math.round(Number(hoursVal || 0) * 60);
  if (totalMinutes <= 0) return '0m';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
};

const parseCSV = (text) => {
  if (!text) return [];
  const lines = [];
  let row = [""];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i+1];
    if (char === '"') {
      if (inQuotes && next === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push("");
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        i++;
      }
      lines.push(row);
      row = [""];
    } else {
      row[row.length - 1] += char;
    }
  }
  if (row.length > 1 || row[0] !== "") {
    lines.push(row);
  }
  return lines;
};

const renderCSVTable = (text) => {
  const rows = parseCSV(text);
  if (rows.length === 0) return <p className="text-slate-500">Empty CSV file</p>;
  return (
    <div className="w-full h-full overflow-auto bg-[#111620] border border-white/5 rounded-2xl custom-scrollbar shadow-inner text-left">
      <table className="w-full border-collapse text-[13px]">
        <thead className="sticky top-0 z-10 border-b border-white/10 text-slate-300 font-bold uppercase tracking-wider text-[11px]">
          <tr>
            {rows[0].map((cell, idx) => (
              <th key={idx} className="p-4 text-left whitespace-nowrap border-r border-white/5 bg-[#181f2b] text-slate-300">{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-slate-300">
          {rows.slice(1).map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-white/[0.02] transition-colors border-b border-white/5">
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="p-4 min-w-[150px] whitespace-normal break-words border-r border-white/5" title={cell}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const renderExcelTable = (excelData) => {
  if (!excelData || excelData.length === 0) return <p className="text-slate-500">Empty Excel sheet</p>;
  return (
    <div className="w-full h-full overflow-auto bg-[#111620] border border-white/5 rounded-2xl custom-scrollbar shadow-inner text-left">
      <table className="w-full border-collapse text-[13px]">
        <thead className="sticky top-0 z-10 border-b border-white/10 text-slate-300 font-bold uppercase tracking-wider text-[11px]">
          <tr>
            {excelData[0].map((cell, idx) => (
              <th key={idx} className="p-4 text-left whitespace-nowrap border-r border-white/5 bg-[#181f2b] text-slate-300">{cell !== undefined && cell !== null ? String(cell) : ''}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-slate-300">
          {excelData.slice(1).map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-white/[0.02] transition-colors border-b border-white/5">
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="p-4 min-w-[150px] whitespace-normal break-words border-r border-white/5" title={cell !== undefined && cell !== null ? String(cell) : ''}>
                  {cell !== undefined && cell !== null ? String(cell) : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};


const getPriorityColor = (priority) => {
  switch (priority) {
    case 'High': case 'Critical': return 'text-red-400';
    case 'Medium': return 'text-yellow-400';
    case 'Low': return 'text-emerald-400';
    default: return 'text-gray-400';
  }
};

export default function TicketViewerModal({ ticket: initialTicket, isOpen = true, onClose }) {
  const liveTicket = useTicketStore((state) => {
    if (!initialTicket) return null;
    const raw = initialTicket.ticket ? initialTicket.ticket : initialTicket;
    const targetId = String(raw.id || raw._id || raw.original?._id || '');
    const targetNum = String(raw.ticketNumber || '');

    const found = state.tickets.find((t) => {
      const tid = String(t.id || t._id || t.original?._id || '');
      const tnum = String(t.ticketNumber || '');
      return (
        (targetId && (tid === targetId || tnum === targetId)) ||
        (targetNum && (tid === targetNum || tnum === targetNum))
      );
    });

    return found || raw;
  });

  const { fetchTickets } = useTicketStore();
  const refreshTicket = useTicketStore(state => state.refreshTicket);
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [previewFile, setPreviewFile] = React.useState(null); // { url, filename, mimeType, textContent }

  // Feedback form for resolved tickets (for the ticket owner)
  const [showFeedbackForm, setShowFeedbackForm] = React.useState(false);
  const [rating, setRating] = React.useState(0);
  const [hoverRating, setHoverRating] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const { consultants, fetchConsultants, isLoading: consultantsLoading } = useConsultantStore();
  const { assignTicket, forwardTicket, deleteTicket, updateTicketStatus, updateWorkLog, deleteWorkLog } = useTicketStore();
  
  const [selectedConsultantId, setSelectedConsultantId] = React.useState('');
  const [assignRemarks, setAssignRemarks] = React.useState('');
  const [isAssigning, setIsAssigning] = React.useState(false);
  const [ccConsultantIds, setCcConsultantIds] = React.useState([]);
  const [assignCcDropdownOpen, setAssignCcDropdownOpen] = React.useState(false);

  const [selectedForwardConsultantId, setSelectedForwardConsultantId] = React.useState('');
  const [forwardRemarks, setForwardRemarks] = React.useState('');
  const [isForwarding, setIsForwarding] = React.useState(false);
  const [forwardCcConsultantIds, setForwardCcConsultantIds] = React.useState([]);
  const [forwardCcDropdownOpen, setForwardCcDropdownOpen] = React.useState(false);
  const [forwardCcEmails, setForwardCcEmails] = React.useState('');

  const [activeConsoleTab, setActiveConsoleTab] = React.useState('assign'); // 'assign' | 'forward' | 'status' | 'worklog'
  const [solutionText, setSolutionText] = React.useState('');
  const [workLogHoursInput, setWorkLogHoursInput] = React.useState('');
  const [workLogMinutesInput, setWorkLogMinutesInput] = React.useState('');
  const [workLogDate, setWorkLogDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [statusInput, setStatusInput] = React.useState('');

  // Editing existing work log state
  const [editingModalLogId, setEditingModalLogId] = React.useState(null);
  const [editModalDate, setEditModalDate] = React.useState('');
  const [editModalHours, setEditModalHours] = React.useState('');
  const [editModalMinutes, setEditModalMinutes] = React.useState('');

  const handleStartEditModalLog = (log, logKey) => {
    setEditingModalLogId(logKey);
    const dStr = log.date ? new Date(log.date).toISOString().slice(0, 10) : '';
    setEditModalDate(dStr);
    const totalMins = Math.round((log.hours || 0) * 60);
    setEditModalHours(Math.floor(totalMins / 60).toString());
    setEditModalMinutes((totalMins % 60).toString());
  };

  const handleSaveEditModalLog = async (logKey) => {
    try {
      const totalHours = Number(editModalHours || 0) + (Number(editModalMinutes || 0) / 60);
      if (totalHours < 0) return alert('Hours cannot be negative.');
      const rawId = ticket._id || ticket.id || ticket.original?._id;
      await updateWorkLog(rawId, logKey, { date: editModalDate, hours: totalHours });
      await fetchTickets({ force: true });
      setEditingModalLogId(null);
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to update work log entry');
    }
  };

  const handleDeleteModalLog = async (logKey, logHours) => {
    if (!window.confirm(`Are you sure you want to delete this work log entry of ${formatCompactHM(logHours)}?`)) return;
    try {
      const rawId = ticket._id || ticket.id || ticket.original?._id;
      await deleteWorkLog(rawId, logKey);
      await fetchTickets({ force: true });
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to delete work log entry');
    }
  };

  // Conversation input state
  const [replyText, setReplyText] = React.useState('');
  const [replyFiles, setReplyFiles] = React.useState([]);
  const [isInternal, setIsInternal] = React.useState(false);
  const [pasteFlash, setPasteFlash] = React.useState(false);
  const replyFileRef = useRef(null);
  const replyTextareaRef = useRef(null);

  // Native DOM paste listener for reply textarea (bypasses React synthetic events)
  const setReplyFilesRef = useRef(setReplyFiles);
  useEffect(() => { setReplyFilesRef.current = setReplyFiles; }, [setReplyFiles]);

  useEffect(() => {
    const onPasteNative = (e) => {
      const images = extractPastedImages(e);
      if (images.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setReplyFilesRef.current((prev) => [...prev, ...images]);
        setPasteFlash(true);
        setTimeout(() => setPasteFlash(false), 1200);
        console.log('[TicketViewerModal Paste] Captured', images.length, 'screenshot(s)');
      }
    };

    const textarea = replyTextareaRef.current;
    if (textarea) textarea.addEventListener('paste', onPasteNative);
    // Also listen on document for when modal is open
    document.addEventListener('paste', onPasteNative);

    return () => {
      if (textarea) textarea.removeEventListener('paste', onPasteNative);
      document.removeEventListener('paste', onPasteNative);
    };
  }, []);

  const ticket = liveTicket || {};

  const handleDownloadTicketDetails = () => {
    const clientName = ticket.clientName || ticket.original?.createdBy?.clientName || ticket.original?.createdBy?.client?.name || 'Self/Internal';
    const reportText = `==================================================
TICKET DETAILS REPORT
==================================================
Generated on: ${new Date().toLocaleString()}

1. BASIC DETAILS
--------------------------------------------------
Ticket Number:  ${ticket.ticketNumber || ticket.id || '—'}
Title:          ${ticket.title || '—'}
Status:         ${ticket.status || '—'}
Priority:       ${ticket.priority || '—'}
Category:       ${ticket.category || '—'}
Reason:         ${ticket.reason || '—'}
Created At:     ${ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : '—'}
Updated At:     ${ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleString() : '—'}

2. CREATOR & ASSIGNEE DETAILS
--------------------------------------------------
Submitted By:   ${ticket.createdBy?.name || ticket.createdBy || '—'}
Email:          ${ticket.createdBy?.email || '—'}
Client:         ${clientName}
Department:     ${ticket.department?.name || ticket.department || '—'}
Assigned To:    ${ticket.assignedTo?.name || ticket.original?.assignedTo?.name || 'Unassigned'}
Email:          ${ticket.assignedTo?.email || ticket.original?.assignedTo?.email || '—'}

3. ISSUE DESCRIPTION
--------------------------------------------------
${ticket.description || 'No description provided.'}

4. FINAL SOLUTION / RESOLUTION
--------------------------------------------------
${ticket.original?.solution || ticket.solution || 'No solution recorded yet.'}

5. REMARKS / CONVERSATION HISTORY
--------------------------------------------------
${(ticket.original?.remarks || []).filter(r => !isClientRole || !r.isInternal).map((remark, idx) => {
  const sender = remark.addedBy?.name || 'System';
  const role = remark.addedBy?.role || 'Staff';
  const dateStr = remark.addedAt ? new Date(remark.addedAt).toLocaleString() : '—';
  const text = remark.text || '';
  const fileList = (remark.attachments || []).map(att => att.originalName || att.filename).join(', ');
  const filesInfo = fileList ? `\nAttachments: ${fileList}` : '';
  return `[${dateStr}] ${sender} (${role}):\n"${text}"${filesInfo}\n`;
}).join('\n--------------------------------------------------\n') || 'No remarks recorded.'}

6. ASSIGNMENT & ROUTING HISTORY
--------------------------------------------------
${(ticket.assignmentHistory || []).map((history, idx) => {
  const dateStr = history.actionDate ? new Date(history.actionDate).toLocaleString() : '—';
  const action = history.action === 'initial_assignment' ? 'Auto Assign' : history.action === 'assign' ? 'Assign' : 'Forward';
  const remarks = (!isClientRole && history.remarks) ? `\nRemarks: "${history.remarks}"` : '';
  if (history.action === 'initial_assignment') {
    return `[${dateStr}] Auto Assigned to Super Admin: ${history.assignedTo?.name || 'Super Admin'}${remarks}`;
  } else if (history.action === 'assign') {
    return `[${dateStr}] Assigned by ${history.assignedBy?.name || 'Super Admin'} to ${history.assignedTo?.name || 'Consultant'}${remarks}`;
  } else {
    return `[${dateStr}] Forwarded by ${history.forwardedBy?.name || 'Consultant'} to ${history.forwardedTo?.name || 'Consultant'}${remarks}`;
  }
}).join('\n--------------------------------------------------\n') || 'No assignment history recorded.'}
==================================================`;

    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ticket_${ticket.ticketNumber || 'Details'}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  const userRoleLower = user?.role?.toLowerCase()?.replace(/\s+/g, '') || '';
  const isCurrentSuperAdmin = userRoleLower === 'superadmin';
  const isCurrentConsultant = userRoleLower === 'consultant' || userRoleLower === 'admin' || isCurrentSuperAdmin;
  const isClientRole = user && (user.role === 'User' || user.role === 'user' || userRoleLower === 'user' || user.role === 'Client User' || userRoleLower === 'clientuser');
  const canViewWorkEffort = Boolean(user && !isClientRole && (isCurrentSuperAdmin || isCurrentConsultant));
  const isSameClient = isClientRole && user.client && (ticket.createdBy?.client?._id === user.client || ticket.createdBy?.client === user.client || ticket.clientName === user.clientName);
  const isOwner = ticket.creatorId && user && isClientRole && (ticket.creatorId === user.id || ticket.creatorId === user._id || (user.isPrimaryContact && isSameClient));
  const hasNoFeedback = !ticket.original?.feedback?.rating;
  const isResolved = ticket.status?.toLowerCase() === 'resolved';
  const rawTicketId = ticket.original?._id || ticket.id;

  const grandTotalHours = React.useMemo(() => {
    const logs = ticket.workLogs || ticket.original?.workLogs || [];
    return logs.reduce((sum, log) => sum + (Number(log.hours) || 0), 0);
  }, [ticket.workLogs, ticket.original?.workLogs]);

  const memberEfforts = React.useMemo(() => {
    const logs = ticket.workLogs || ticket.original?.workLogs || [];
    const map = {};
    logs.forEach((log) => {
      const info = resolveConsultantInfo(log.addedBy, ticket, consultants, user);
      const groupKey = info.name || info.id;

      if (!map[groupKey]) {
        map[groupKey] = {
          id: info.id,
          name: info.name,
          email: info.email,
          role: info.role,
          totalHours: 0,
          entriesCount: 0
        };
      }
      map[groupKey].totalHours += Number(log.hours || 0);
      map[groupKey].entriesCount += 1;
    });
    return Object.values(map);
  }, [ticket.workLogs, ticket.original?.workLogs, ticket, consultants, user]);

  React.useEffect(() => {
    if (!isOpen || !liveTicket) return;

    const interval = setInterval(() => {
      fetchTickets().catch(err => console.error('Error polling tickets:', err));
    }, 4000); // Poll every 4 seconds

    return () => clearInterval(interval);
  }, [isOpen, liveTicket?.id, fetchTickets]);

  // Reset/sync state when the ticket changes or modal opens
  React.useEffect(() => {
    if (isOpen && liveTicket) {
      const isLiveClientRole = user && (user.role === 'User' || user.role === 'user' || user.role === 'Client User' || user?.role?.toLowerCase() === 'client user' || user?.role?.toLowerCase() === 'clientuser');
      const isLiveSameClient = isLiveClientRole && user.client && (liveTicket.createdBy?.client?._id === user.client || liveTicket.createdBy?.client === user.client || liveTicket.clientName === user.clientName);
      const liveIsOwner = isLiveClientRole && (liveTicket.creatorId === user?.id || liveTicket.creatorId === user?._id || (user.isPrimaryContact && isLiveSameClient));
      setShowFeedbackForm(false);
      setRating(0);
      setHoverRating(0);
      setComment('');
      setIsSubmitting(false);
      setReplyText('');
      setReplyFiles([]);
      setStatusInput(liveTicket.status || 'Open');
      setSolutionText(liveTicket.original?.solution || '');
      setActiveConsoleTab(isCurrentSuperAdmin ? 'assign' : 'forward');

      // Mark ticket as opened for current user (decreases unread ticket notification badge)
      const ticketId = liveTicket.id || liveTicket._id || liveTicket.original?._id;
      const openedByList = (liveTicket.openedBy || liveTicket.original?.openedBy || []).map(id => id.toString());
      const userId = (user?.id || user?._id)?.toString();
      if (ticketId && userId && !openedByList.includes(userId)) {
        useTicketStore.getState().markTicketAsOpened(ticketId);
      }

      if (isCurrentConsultant || isCurrentSuperAdmin) {
        fetchConsultants().catch(err => console.error('Error fetching consultants:', err));
      }
    }
  }, [liveTicket?.id, isOpen, user]);

  const handleSubmitFeedback = async () => {
    if (rating === 0) return alert('Please select a rating');
    setIsSubmitting(true);
    try {
      const ticketId = ticket.original?._id || ticket.id;
      await api.post(`/tickets/${ticketId}/feedback`, { rating, comment });
      
      // Update local state before closing for immediate feedback
      setShowFeedbackForm(false);
      await fetchTickets();
      
      // Show success briefly or just close
      onClose();
    } catch (err) {
      console.error('Feedback Error:', err);
      const msg = err.response?.data?.message || 'Failed to submit feedback. Please try again.';
      alert(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendRemark = async () => {
    const text = replyText.trim();
    const files = replyFiles;
    if (!text && files.length === 0) return;

    setIsSubmitting(true);
    try {
      const ticketId = ticket.id || ticket._id || ticket.original?._id;
      if (!ticketId) throw new Error('Ticket ID not found');
      await useTicketStore.getState().updateTicketStatus(ticketId, ticket.status, text, null, [], [], files, isInternal);
      setReplyText('');
      setReplyFiles([]);
      setIsInternal(false);
      if (replyFileRef.current) replyFileRef.current.value = '';
      await fetchTickets();
    } catch (err) {
      console.error('Send remark error:', err);
      alert(err?.response?.data?.message || 'Failed to send message. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateLifecycleStatus = async () => {
    if (!statusInput) return alert('Please select a status.');
    setIsSubmitting(true);
    try {
      await updateTicketStatus(ticket.id, statusInput, null, solutionText || null, []);
      alert('Ticket status updated successfully!');
      await fetchTickets();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddWorkLogHours = async () => {
    const hrsVal = Number(workLogHoursInput || 0);
    const minsVal = Number(workLogMinutesInput || 0);
    if (hrsVal < 0 || minsVal < 0 || (hrsVal === 0 && minsVal === 0)) {
      return alert('Please enter a valid amount of time.');
    }
    const hours = hrsVal + (minsVal / 60);
    const rawId = ticket.id || ticket._id || ticket.original?._id;

    // Reset inputs immediately
    setWorkLogHoursInput('');
    setWorkLogMinutesInput('');

    // Instant local store update for 0 delay
    const newLog = {
      date: workLogDate,
      hours,
      addedBy: { _id: user?._id || user?.id, name: user?.name, email: user?.email, role: user?.role }
    };
    useTicketStore.setState((state) => ({
      tickets: state.tickets.map((t) =>
        t.id === rawId
          ? { ...t, workLogs: [...(t.workLogs || []), newLog] }
          : t
      )
    }));

    setIsSubmitting(true);
    try {
      const logs = [{ date: workLogDate, hours }];
      await updateTicketStatus(rawId, ticket.status, null, null, logs);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log effort.');
      await fetchTickets({ force: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTicket = async () => {
    if (window.confirm('WARNING: Are you sure you want to completely erase this ticket from existence? This action is irreversible.')) {
      try {
        await deleteTicket(ticket.id);
        alert('Ticket deleted successfully.');
        onClose();
      } catch (err) {
        alert(err.response?.data?.message || 'Failed to delete ticket.');
      }
    }
  };

  const handleDownloadAttachment = async (e, ticketId, attachmentId, filename) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      const token = sessionStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/tickets/${ticketId}/attachment/${attachmentId}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }, 5000);
    } catch (err) {
      console.error('Error downloading file:', err);
      alert('Failed to download file'); 
    }
  };

  const handleViewAttachment = async (e, ticketId, attachmentId, filename, mimeType) => {
    e.stopPropagation(); e.preventDefault();
    try {
      const token = sessionStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/tickets/${ticketId}/view/${attachmentId}`, { headers: { 'Authorization': `Bearer ${token}` } });
      if (!response.ok) throw new Error('Failed to load file preview');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      
      let textContent = '';
      let excelData = null;
      
      const fileLower = filename.toLowerCase();
      const isExcel = fileLower.endsWith('.xlsx') || fileLower.endsWith('.xls') || 
                      mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
                      mimeType === 'application/vnd.ms-excel';
      const isCSV = fileLower.endsWith('.csv') || mimeType === 'text/csv';
      const isDocx = fileLower.endsWith('.docx') || 
                     mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      
      if (isExcel) {
        const arrayBuffer = await blob.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        excelData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      } else if (isDocx) {
        const arrayBuffer = await blob.arrayBuffer();
        textContent = await extractDocxText(arrayBuffer);
      } else if (isCSV || mimeType?.startsWith('text/') || fileLower.endsWith('.json') || fileLower.endsWith('.txt')) {
        textContent = await blob.text();
      }
      
      setPreviewFile({ url, filename, mimeType, textContent, excelData });
    } catch (err) {
      console.error('Preview error:', err);
      alert('Failed to view file');
    }
  };

  return (
    <AnimatePresence>
      {(isOpen && (initialTicket || liveTicket)) ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 font-sans">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-[#020617]/80 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 30 }}
          transition={{ type: "spring", duration: 0.6, bounce: 0.3 }}
          className="bg-white dark:bg-[#111620] border border-slate-200 dark:border-white/10 w-full max-w-2xl rounded-[2rem] shadow-[0_10px_50px_rgba(0,0,0,0.15)] dark:shadow-[0_0_80px_rgba(0,0,0,0.6)] overflow-hidden relative z-10 flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="px-6 sm:px-8 py-5 border-b border-slate-200 dark:border-white/5 bg-slate-50/90 dark:bg-[#181f2b]/50 backdrop-blur-xl flex justify-between items-start sticky top-0 z-20">
            <div>
              <div className="flex items-center gap-3 mb-2.5">
                <span className="text-[12px] font-bold text-slate-500 uppercase tracking-widest">{ticket.ticketNumber || ticket.id}</span>
                <TicketStatusBadge status={ticket.status} size="md" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight pr-8">{ticket.title}</h2>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 absolute right-4 sm:right-6 top-5">
              {isCurrentConsultant && ticket.status !== 'Resolved' && (
                <button 
                  onClick={() => {
                    setActiveConsoleTab('forward');
                    setTimeout(() => {
                      const bodyEl = document.querySelector('.overflow-y-auto.relative.scroll-smooth');
                      if (bodyEl) bodyEl.scrollTop = bodyEl.scrollHeight;
                    }, 50);
                  }} 
                  className="p-2 bg-slate-100 hover:bg-amber-500/20 dark:bg-white/5 dark:hover:bg-amber-500/20 text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 rounded-xl transition-all border border-slate-200 dark:border-white/5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider shadow-sm cursor-pointer"
                  title="Forward Ticket"
                >
                  <Send size={13} />
                  <span className="hidden sm:inline">Forward</span>
                </button>
              )}
              {(isCurrentConsultant || isCurrentSuperAdmin) && (
                <button
                  onClick={() => {
                    const tid = ticket.ticketNumber || ticket.id || ticket._id;
                    const roleStr = (user?.role || '').toLowerCase().replace(/\s+/g, '');
                    let targetPath = `/my-tickets?ticketId=${tid}`;
                    if (roleStr === 'superadmin' || roleStr === 'super_admin') {
                      targetPath = `/super-admin/tickets?ticketId=${tid}`;
                    } else if (roleStr === 'consultant' || roleStr === 'admin') {
                      targetPath = `/consultant/tickets?ticketId=${tid}`;
                    }
                    onClose();
                    navigate(targetPath);
                  }}
                  className="p-2 bg-slate-100 hover:bg-violet-500/20 dark:bg-white/5 dark:hover:bg-violet-500/20 text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 rounded-xl transition-all border border-slate-200 dark:border-white/5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider shadow-sm cursor-pointer"
                  title="Open Full Ticket Panel"
                >
                  <ExternalLink size={13} />
                  <span className="hidden sm:inline">Open Ticket</span>
                </button>
              )}
              <button 
                onClick={handleDownloadTicketDetails}
                className="p-2 bg-slate-100 hover:bg-blue-500/20 dark:bg-white/5 dark:hover:bg-blue-500/20 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-xl transition-all border border-slate-200 dark:border-white/5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider shadow-sm cursor-pointer"
                title="Download Ticket Details"
              >
                <Download size={13} />
                <span className="hidden sm:inline">Download</span>
              </button>
              <button 
                onClick={onClose} 
                className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors border border-slate-200 dark:border-white/5 flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 sm:p-8 overflow-y-auto relative scroll-smooth flex-1" style={{ scrollbarWidth: 'thin', scrollbarColor: '#94a3b8 transparent' }}>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-blue-600/5 blur-[100px] pointer-events-none" />
            
            {/* Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 relative z-10">
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><AlertCircle size={12} /> Priority</span>
                <span className={`text-[13px] font-black tracking-wide uppercase ${getPriorityColor(ticket.priority)}`}>{ticket.priority}</span>
              </div>
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Building2 size={12} className="text-blue-500 dark:text-blue-400" /> Client</span>
                <span className="text-[13px] font-bold text-slate-900 dark:text-white tracking-wide truncate w-full" title={ticket.clientName || ticket.original?.createdBy?.clientName || ticket.original?.createdBy?.client?.name || 'Self/Internal'}>
                  {ticket.clientName || ticket.original?.createdBy?.clientName || ticket.original?.createdBy?.client?.name || 'Self/Internal'}
                </span>
              </div>
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><User size={12} className="text-purple-500 dark:text-purple-400" /> Assigned To</span>
                <span
                  className="text-[13px] font-bold text-slate-900 dark:text-white tracking-wide truncate w-full"
                  title={(() => {
                    const consultants = ticket.original?.assignedConsultants || ticket.assignedConsultants;
                    if (Array.isArray(consultants) && consultants.length > 0) {
                      return consultants.map(c => typeof c === 'object' ? (c.name || 'Consultant') : c).join(', ');
                    }
                    return ticket.assignedTo?.name || ticket.original?.assignedTo?.name || 'Unassigned';
                  })()}
                >
                  {(() => {
                    const consultants = ticket.original?.assignedConsultants || ticket.assignedConsultants;
                    if (Array.isArray(consultants) && consultants.length > 0) {
                      return consultants.map(c => typeof c === 'object' ? (c.name || 'Consultant') : c).join(', ');
                    }
                    return ticket.assignedTo?.name || ticket.original?.assignedTo?.name || 'Unassigned';
                  })()}
                </span>
              </div>
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Clock size={12} className="text-emerald-500 dark:text-emerald-400" /> Effort Logging</span>
                <span className="text-[13px] font-black text-emerald-600 dark:text-emerald-400 tracking-wide tabular-nums">{formatCompactHM(grandTotalHours)}</span>
              </div>
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Building2 size={12} /> Dept</span>
                <span className="text-[13px] font-bold text-slate-900 dark:text-white tracking-wide truncate w-full">
                  {typeof ticket.department === 'object' ? (ticket.department?.name || 'General') : (ticket.department || 'General')}
                </span>
              </div>
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Tag size={12} /> Category</span>
                <span className="text-[13px] font-bold text-slate-900 dark:text-white tracking-wide truncate w-full">{ticket.original?.category || 'General'}</span>
              </div>
              <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm col-span-2">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Clock size={12} /> Created</span>
                <span className="text-[12px] font-bold text-slate-900 dark:text-white tracking-wide">
                  {new Date(ticket.createdAt).toLocaleDateString()} {new Date(ticket.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {isResolved && (
                <div className="bg-slate-100/80 dark:bg-[#1d2633]/50 border border-emerald-500/30 dark:border-emerald-500/20 p-3 sm:p-3.5 rounded-xl flex flex-col gap-1 items-start shadow-sm col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-500 uppercase tracking-widest flex items-center gap-1.5"><CheckCircle size={12} /> Solved</span>
                  <span className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400 tracking-wide">
                    {ticket.original?.solvedAt || ticket.original?.actualResolutionDate ? (
                      <>
                        {new Date(ticket.original.solvedAt || ticket.original.actualResolutionDate).toLocaleDateString()}
                      </>
                    ) : (
                      'N/A'
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Consultant Work & Effort Summary (Visible to Super Admin & Consultants only, hidden from Client Users) */}
            {canViewWorkEffort && (
              <div className="mb-6 relative z-10 w-full bg-slate-100/90 dark:bg-[#1d2633]/60 border border-emerald-500/30 dark:border-emerald-500/20 p-4 sm:p-5 rounded-[1.2rem] space-y-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Activity size={15} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider truncate">
                        Work & Effort Breakdown
                      </h4>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                        Consultants who worked on this ticket & hours logged
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/30 whitespace-nowrap shrink-0">
                    Total: {formatCompactHM(grandTotalHours)}
                  </span>
                </div>

                {memberEfforts.length > 0 ? (
                  <div className="space-y-3">
                    {/* Consultant breakdown cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {memberEfforts.map((member) => {
                        const pct =
                          grandTotalHours > 0
                            ? Math.round((member.totalHours / grandTotalHours) * 100)
                            : 0;

                        return (
                          <div
                            key={member.id || member.name}
                            className="p-3 bg-white dark:bg-black/30 border border-slate-200 dark:border-white/5 rounded-xl space-y-2 shadow-sm"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm">
                                  {member.name[0]?.toUpperCase() || 'U'}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {member.name}
                                  </p>
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                                    {member.role || 'Consultant'}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right shrink-0 flex flex-col items-end">
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums px-2 py-0.5 bg-emerald-500/10 rounded-md border border-emerald-500/20 whitespace-nowrap">
                                  {formatCompactHM(member.totalHours)}
                                </span>
                                <span className="text-[9px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                                  {pct}% of total
                                </span>
                              </div>
                            </div>

                            <div className="w-full h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                                style={{ width: `${Math.max(pct, 5)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Itemized Work Logs History */}
                    {(ticket.workLogs || ticket.original?.workLogs || []).length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-white/5">
                        <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2">
                          Itemized Work Log History ({(ticket.workLogs || ticket.original?.workLogs || []).length} entries)
                        </span>
                        <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar pr-1">
                          {(ticket.workLogs || ticket.original?.workLogs || []).map((log, lIdx) => {
                            const info = resolveConsultantInfo(log.addedBy, ticket, consultants, user);
                            const logKey = log._id || log.id || lIdx;
                            const isEditing = editingModalLogId === logKey;

                            const logUserId = String(log.addedBy?._id || log.addedBy?.id || log.addedBy || '');
                            const currentUserId = String(user?._id || user?.id || '');
                            const currentRoleLower = (user?.role || '').toLowerCase().replace(/\s+/g, '');
                            const isOwnLog =
                              (currentUserId && logUserId && currentUserId === logUserId) ||
                              (user?.name && info.name === user.name) ||
                              currentRoleLower === 'superadmin' ||
                              currentRoleLower === 'admin';

                            if (isEditing) {
                              return (
                                <div
                                  key={logKey}
                                  className="flex flex-wrap items-center gap-1.5 p-2 bg-emerald-500/10 rounded-lg text-xs border border-emerald-500/30"
                                >
                                  <input
                                    type="date"
                                    value={editModalDate}
                                    onChange={(e) => setEditModalDate(e.target.value)}
                                    className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 rounded px-1.5 py-0.5 text-xs font-bold text-slate-800 dark:text-white"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="Hrs"
                                    value={editModalHours}
                                    onChange={(e) => setEditModalHours(e.target.value)}
                                    className="w-12 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 rounded px-1.5 py-0.5 text-xs font-bold text-right text-slate-800 dark:text-white"
                                  />
                                  <span className="text-[10px] text-slate-400 font-bold">h</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="59"
                                    placeholder="Mins"
                                    value={editModalMinutes}
                                    onChange={(e) => setEditModalMinutes(e.target.value)}
                                    className="w-12 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 rounded px-1.5 py-0.5 text-xs font-bold text-right text-slate-800 dark:text-white"
                                  />
                                  <span className="text-[10px] text-slate-400 font-bold">m</span>
                                  <div className="flex items-center gap-1 ml-auto">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEditModalLog(logKey)}
                                      className="p-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
                                      title="Save"
                                    >
                                      <CheckCircle size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingModalLogId(null)}
                                      className="p-1 bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-600 dark:text-slate-300 rounded cursor-pointer"
                                      title="Cancel"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={logKey}
                                className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-black/20 rounded-lg text-xs border border-slate-200 dark:border-white/5 shadow-sm"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium shrink-0">
                                    {log.date ? new Date(log.date).toLocaleDateString('en-GB') : '—'}
                                  </span>
                                  <span className="font-bold text-slate-900 dark:text-white truncate">{info.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="font-black text-emerald-600 dark:text-emerald-400 text-xs shrink-0 whitespace-nowrap bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                    {formatCompactHM(log.hours)}
                                  </span>
                                  {isOwnLog && (
                                    <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-white/10">
                                      <button
                                        type="button"
                                        onClick={() => handleStartEditModalLog(log, logKey)}
                                        className="p-1 text-slate-400 hover:text-blue-500 rounded transition-all cursor-pointer"
                                        title="Edit your time entry"
                                      >
                                        <Pencil size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteModalLog(logKey, log.hours)}
                                        className="p-1 text-slate-400 hover:text-red-500 rounded transition-all cursor-pointer"
                                        title="Delete your time entry"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 bg-white dark:bg-black/20 rounded-xl border border-slate-200 dark:border-white/5 flex items-center justify-between text-xs shadow-sm">
                    <div className="flex items-center gap-2">
                      <User size={14} className="text-slate-400" />
                      <span className="text-slate-700 dark:text-slate-300 font-bold">
                        Assigned to: <span className="text-slate-900 dark:text-white">{ticket.assignedTo?.name || ticket.original?.assignedTo?.name || ticket.assignee || 'Unassigned'}</span>
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 italic">
                      0 hours logged so far
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Description */}
            <div className="relative z-10 mb-8">
              <h3 className="text-[13px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-3">Description</h3>
              <div className="bg-slate-100/80 dark:bg-[#1d2633] border border-slate-200 dark:border-white/5 p-6 rounded-2xl text-[14px] text-slate-800 dark:text-slate-300 leading-relaxed font-medium shadow-sm whitespace-pre-wrap">
                {ticket.description}
              </div>
            </div>

            {/* User Attachments */}
            <div className="relative z-10 mb-8">
              <h3 className="text-[13px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-3">User Attachments</h3>
              {(!ticket.attachments?.length && !ticket.original?.attachments?.length) ? (
                <div className="bg-slate-100/70 dark:bg-[#1d2633]/50 border border-slate-200 dark:border-white/5 p-4 rounded-xl text-center text-slate-500 text-[13px] font-medium italic shadow-sm">
                  No user attachments provided
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {(ticket.attachments?.length > 0 ? ticket.attachments : (ticket.original?.attachments || [])).map((file) => (
                    <div key={file._id} className="bg-slate-100/90 dark:bg-[#1d2633] border border-slate-200 dark:border-white/5 p-4 rounded-xl flex items-center justify-between shadow-sm">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="p-2 bg-blue-500/10 rounded-lg shrink-0">
                          <File size={16} className="text-blue-500 dark:text-blue-400" />
                        </div>
                        <span className="text-[14px] font-medium text-slate-800 dark:text-slate-200 truncate">{file.originalName || file.filename}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button 
                          onClick={(e) => handleViewAttachment(e, rawTicketId, file._id, file.originalName || file.filename, file.mimeType || file.contentType)}
                          className="p-2 bg-white dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors border border-slate-200 dark:border-white/5 cursor-pointer"
                          title="View Attachment"
                        >
                          <Eye size={16} />
                        </button>
                        <button 
                          onClick={(e) => handleDownloadAttachment(e, rawTicketId, file._id, file.originalName || file.filename)}
                          className="p-2 bg-white dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors border border-slate-200 dark:border-white/5 cursor-pointer"
                          title="Download Attachment"
                        >
                          <Download size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Final Technical Solution & Knowledge Base Attachments */}
            {(ticket.original?.solution || ticket.solution || ticket.adminAttachments?.length > 0 || ticket.original?.adminAttachments?.length > 0) && (
              <div className="relative z-10 mb-8">
                <h3 className="text-[13px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                  <CheckCircle size={15} /> Final Technical Solution & Knowledge Base Attachments
                </h3>
                <div className="bg-slate-100/90 dark:bg-[#1d2633] border border-emerald-500/30 dark:border-emerald-500/20 p-6 rounded-2xl space-y-4 shadow-sm">
                  {(ticket.original?.solution || ticket.solution) ? (
                    <div className="text-[14px] text-slate-800 dark:text-slate-200 leading-relaxed font-semibold whitespace-pre-wrap">
                      {ticket.original?.solution || ticket.solution}
                    </div>
                  ) : (
                    <p className="text-[13px] text-slate-500 italic">No solution text recorded.</p>
                  )}
                  
                  {/* Knowledge Base Attachments inside Solution */}
                  {(ticket.adminAttachments?.length > 0 || ticket.original?.adminAttachments?.length > 0) && (
                    <div className="border-t border-slate-200 dark:border-white/5 pt-4">
                      <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Knowledge Base Attachments</h4>
                      <div className="flex flex-col gap-2">
                        {(ticket.adminAttachments?.length > 0 ? ticket.adminAttachments : (ticket.original?.adminAttachments || [])).map((file) => (
                          <div key={file._id} className="bg-white dark:bg-black/25 border border-slate-200 dark:border-white/5 p-3 rounded-xl flex items-center justify-between shadow-sm">
                            <div className="flex items-center gap-3 overflow-hidden">
                              <div className="p-2 bg-emerald-500/10 rounded-lg shrink-0">
                                <File size={14} className="text-emerald-600 dark:text-emerald-400" />
                              </div>
                              <span className="text-[13px] font-medium text-slate-800 dark:text-slate-200 truncate">{file.originalName || file.filename}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span 
                                onClick={(e) => handleViewAttachment(e, rawTicketId, file._id, file.originalName || file.filename, file.mimeType || file.contentType)}
                                className="p-2 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-emerald-600 dark:text-emerald-400 rounded-lg transition-colors border border-emerald-500/30 dark:border-emerald-500/20 cursor-pointer flex items-center justify-center"
                                title="View Attachment"
                              >
                                <Eye size={14} />
                              </span>
                              <span 
                                onClick={(e) => handleDownloadAttachment(e, rawTicketId, file._id, file.originalName || file.filename)}
                                className="p-2 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-emerald-600 dark:text-emerald-400 rounded-lg transition-colors border border-emerald-500/30 dark:border-emerald-500/20 cursor-pointer flex items-center justify-center"
                                title="Download Attachment"
                              >
                                <Download size={14} />
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Supporting Documents */}
            <div className="relative z-10 mb-8">
              <h3 className="text-[13px] font-bold text-slate-400 uppercase tracking-widest mb-3">Supporting Documents</h3>
              {(!ticket.supportingDocuments?.length && !ticket.original?.supportingDocuments?.length) ? (
                <div className="bg-[#1d2633]/50 border border-purple-500/5 p-4 rounded-xl text-center text-slate-500 text-[13px] font-medium italic shadow-inner">
                  No supporting documents provided
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {(ticket.supportingDocuments?.length > 0 ? ticket.supportingDocuments : (ticket.original?.supportingDocuments || [])).map((file) => (
                    <div key={file._id} className="bg-[#1d2633] border border-purple-500/10 p-4 rounded-xl flex items-center justify-between shadow-inner">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="p-2 bg-purple-500/10 rounded-lg shrink-0">
                          <File size={16} className="text-purple-400" />
                        </div>
                        <span className="text-[14px] font-medium text-slate-200 truncate">{file.originalName || file.filename}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button 
                          onClick={(e) => handleViewAttachment(e, rawTicketId, file._id, file.originalName || file.filename, file.mimeType || file.contentType)}
                          className="p-2 bg-white/5 hover:bg-white/10 text-purple-400 hover:text-white rounded-lg transition-colors border border-purple-500/20 cursor-pointer"
                          title="View Supporting Document"
                        >
                          <Eye size={16} />
                        </button>
                        <button 
                          onClick={(e) => handleDownloadAttachment(e, rawTicketId, file._id, file.originalName || file.filename)}
                          className="p-2 bg-white/5 hover:bg-white/10 text-purple-400 hover:text-white rounded-lg transition-colors border border-purple-500/20 cursor-pointer"
                          title="Download Supporting Document"
                        >
                          <Download size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Reason */}
            {ticket.original?.reason && (
              <div className="relative z-10 mb-8">
                 <h3 className="text-[13px] font-bold text-slate-400 uppercase tracking-widest mb-3">Reported Reason</h3>
                 <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-blue-500/20 bg-blue-500/10 text-blue-400 text-[13px] font-bold tracking-wide">
                    <AlertCircle size={16} /> {ticket.original.reason}
                 </div>
              </div>
            )}

            {/* Assignment & Forwarding History */}
            <div className="relative z-10 mb-8 bg-slate-100/60 dark:bg-[#1e293b]/40 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-white/5 shadow-inner space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-bold text-slate-800 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
                  <Clock size={15} className="text-blue-500" /> Assignment & Forwarding History
                </h3>
                <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                  {ticket.assignmentHistory?.length || 0} Events
                </span>
              </div>

              {(!ticket.assignmentHistory || ticket.assignmentHistory.length === 0) ? (
                <p className="text-[13px] text-slate-500 italic py-2">No assignment history logged.</p>
              ) : (
                <div className="relative border-l-2 border-slate-200 dark:border-white/10 pl-6 ml-3 space-y-6">
                  {[...ticket.assignmentHistory]
                    .sort((a, b) => new Date(b.actionDate || 0) - new Date(a.actionDate || 0))
                    .map((item, index) => {
                      const isInitial = item.action === 'initial_assignment';
                      const isAssign = item.action === 'assign';
                      const isForward = item.action === 'forward';

                      const actor = isForward ? item.forwardedBy : isAssign ? item.assignedBy : null;
                      const target = isForward ? item.forwardedTo : item.assignedTo;

                      return (
                        <div key={index} className="relative group">
                          {/* Dot Icon Indicator */}
                          <div
                            className={`absolute -left-[37px] top-1 w-6 h-6 rounded-full border-2 flex items-center justify-center text-white shadow-md ${
                              isForward
                                ? 'bg-amber-500 border-white dark:border-[#111620]'
                                : isAssign
                                ? 'bg-purple-600 border-white dark:border-[#111620]'
                                : 'bg-blue-600 border-white dark:border-[#111620]'
                            }`}
                          >
                            {isForward ? <Send size={10} /> : isAssign ? <UserCheck size={10} /> : <Bot size={10} />}
                          </div>

                          <div className="bg-white dark:bg-[#111620]/90 border border-slate-200/80 dark:border-white/5 rounded-2xl p-4 shadow-sm space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-white/5 pb-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
                                  isForward
                                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                    : isAssign
                                    ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                }`}
                              >
                                {isForward ? (
                                  <>
                                    <Send size={10} /> Ticket Forwarded
                                  </>
                                ) : isAssign ? (
                                  <>
                                    <UserCheck size={10} /> Admin Assignment
                                  </>
                                ) : (
                                  <>
                                    <Bot size={10} /> Auto-Assignment
                                  </>
                                )}
                              </span>

                              {/* Prominent Date & Time */}
                              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
                                <Calendar size={13} className="text-blue-500" />
                                <span className="font-bold text-slate-700 dark:text-slate-200">
                                  {item.actionDate ? formatDateTime(item.actionDate) : 'Unknown Date'}
                                </span>
                                {item.actionDate && (
                                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-md">
                                    {formatRelativeTime(item.actionDate)}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Participants */}
                            <div className="flex flex-wrap items-center gap-3 text-xs">
                              {actor && (
                                <div className="flex items-center gap-1.5 p-1.5 sm:p-2 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5">
                                  <User size={13} className="text-slate-400" />
                                  <div>
                                    <span className="text-[9px] uppercase font-bold text-slate-400 block">From</span>
                                    <span className="font-bold text-slate-800 dark:text-white">
                                      {actor?.name || 'Staff'}
                                    </span>
                                  </div>
                                </div>
                              )}

                              {actor && target && <ArrowRight size={14} className="text-slate-400 shrink-0" />}

                              {target && (
                                <div className="flex items-center gap-1.5 p-1.5 sm:p-2 rounded-xl bg-blue-50/50 dark:bg-blue-500/[0.04] border border-blue-500/10">
                                  <UserCheck size={13} className="text-blue-500" />
                                  <div>
                                    <span className="text-[9px] uppercase font-bold text-blue-500 block">
                                      {isForward ? 'Forwarded To' : 'Assigned To'}
                                    </span>
                                    <span className="font-bold text-slate-900 dark:text-white">
                                      {target?.name || 'Consultant'}
                                    </span>
                                    {target?.email && (
                                      <span className="text-[10px] text-slate-400 block font-normal">
                                        {target.email}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>

                            {!isClientRole && item.remarks && (
                              <div className="p-2.5 bg-amber-500/[0.04] dark:bg-amber-500/[0.06] border border-amber-500/20 rounded-xl">
                                <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 block mb-0.5">
                                  Instructions / Remarks:
                                </span>
                                <p className="text-xs text-slate-700 dark:text-slate-300 font-medium italic">
                                  "{item.remarks}"
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Super Admin / Consultant Ticket Operations Console */}
            {isCurrentConsultant && ticket.status !== 'Resolved' && (
              <div className="relative z-10 mb-8 bg-slate-50 dark:bg-[#181f2b]/95 p-6 rounded-[2rem] border border-slate-200 dark:border-blue-500/20 shadow-xl space-y-6">
                <h3 className="text-[14px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-widest flex items-center gap-2 border-b border-slate-200 dark:border-white/5 pb-3">
                  <Shield size={16} /> {isCurrentSuperAdmin ? 'Super Admin Control Console' : 'Consultant Operations Console'}
                </h3>
                
                {/* Tab controls */}
                <div className="flex flex-wrap gap-2 bg-slate-200/50 dark:bg-[#111620] p-1.5 rounded-2xl border border-slate-200/60 dark:border-white/5">
                  {isCurrentSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setActiveConsoleTab('assign')}
                      className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${activeConsoleTab === 'assign' ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5'}`}
                    >
                      <User size={14} /> Assign
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveConsoleTab('forward')}
                    className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${activeConsoleTab === 'forward' ? 'bg-amber-600 text-white shadow-lg shadow-amber-500/20' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5'}`}
                  >
                    <Send size={14} /> Forward
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveConsoleTab('status')}
                    className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${activeConsoleTab === 'status' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5'}`}
                  >
                    <Settings size={14} /> Status
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveConsoleTab('worklog')}
                    className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${activeConsoleTab === 'worklog' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5'}`}
                  >
                    <Clock size={14} /> Log Hours
                  </button>
                  {isCurrentSuperAdmin && (
                    <button
                      type="button"
                      onClick={handleDeleteTicket}
                      className="py-2.5 px-4 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all bg-red-600/10 hover:bg-red-600 text-red-400 hover:text-white flex items-center justify-center gap-2"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  )}
                </div>

                {/* Tab content panel */}
                <div className="bg-white dark:bg-[#111620] p-5 rounded-2xl border border-slate-200 dark:border-white/5 min-h-[180px] flex flex-col justify-between shadow-inner">
                  {activeConsoleTab === 'assign' && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-[12px] font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-purple-500 rounded-full"></span> Manual Assignment
                        </h4>
                        <p className="text-[10px] text-slate-500 font-medium">Assign or update the primary consultant key for this ticket scope.</p>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Select Consultant</label>
                          <select
                            value={selectedConsultantId}
                            onChange={(e) => setSelectedConsultantId(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-3.5 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-purple-500/50 shadow-inner cursor-pointer w-full disabled:opacity-60"
                            disabled={consultantsLoading && consultants.length === 0}
                          >
                            <option value="">
                              {consultantsLoading && consultants.length === 0 ? 'Loading consultants...' : '-- Choose Consultant --'}
                            </option>
                            {consultants.filter(c => c.status === 'active').map(consultant => (
                              <option key={consultant._id || consultant.id} value={consultant._id || consultant.id}>
                                {consultant.name} ({consultant.email})
                              </option>
                            ))}
                          </select>
                        </div>
 
                        <div className="flex flex-col gap-1.5 relative">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">CC Consultants (Optional)</label>
                          <div 
                            onClick={() => setAssignCcDropdownOpen(!assignCcDropdownOpen)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-3.5 py-2.5 text-slate-850 dark:text-white text-[12px] font-bold flex justify-between items-center cursor-pointer select-none shadow-inner"
                          >
                            <span className="truncate">
                              {ccConsultantIds.length === 0 
                                ? '-- Choose CCs --' 
                                : `${ccConsultantIds.length} Selected`}
                            </span>
                            <ChevronDown size={14} className={`text-slate-400 transition-transform ${assignCcDropdownOpen ? 'rotate-180' : ''}`} />
                          </div>
                          {assignCcDropdownOpen && (
                            <div className="absolute top-[100%] left-0 right-0 mt-1 bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-white/10 rounded-xl max-h-[120px] overflow-y-auto p-2.5 z-20 space-y-1.5 shadow-xl custom-scrollbar">
                              {consultants.filter(c => c.status === 'active' && String(c._id || c.id) !== String(selectedConsultantId)).map(c => {
                                const isChecked = ccConsultantIds.includes(c._id || c.id);
                                return (
                                  <label 
                                    key={c._id || c.id} 
                                    className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer select-none text-[11px]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        setCcConsultantIds(prev => prev.includes(c._id || c.id) ? prev.filter(id => id !== (c._id || c.id)) : [...prev, (c._id || c.id)]);
                                      }}
                                      className="rounded text-purple-600 focus:ring-0 cursor-pointer"
                                    />
                                    <span className="truncate text-slate-700 dark:text-slate-200">{c.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Remarks / Directives</label>
                          <textarea
                            placeholder="Add assignment instructions..."
                            value={assignRemarks}
                            onChange={(e) => setAssignRemarks(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl p-3 text-[12px] text-slate-800 dark:text-white focus:outline-none focus:border-purple-500/50 min-h-[50px] resize-none w-full shadow-inner placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                      
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!selectedConsultantId) return alert('Please select a consultant first.');
                            setIsAssigning(true);
                            try {
                              await assignTicket(rawTicketId, selectedConsultantId, assignRemarks, ccConsultantIds);
                              setSelectedConsultantId('');
                              setAssignRemarks('');
                              setCcConsultantIds([]);
                              setAssignCcDropdownOpen(false);
                              alert('Ticket assigned successfully!');
                            } catch (err) {
                              alert(err.response?.data?.message || 'Failed to assign ticket.');
                            } finally {
                              setIsAssigning(false);
                            }
                          }}
                          disabled={isAssigning || !selectedConsultantId}
                          className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 rounded-xl text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-purple-500/10 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeConsoleTab === 'forward' && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-[12px] font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-amber-500 rounded-full"></span> Forward Routing
                        </h4>
                        <p className="text-[10px] text-slate-500 font-medium">Forward this ticket payload to another consultant node dynamically.</p>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Target Consultant Node</label>
                          <select
                            value={selectedForwardConsultantId}
                            onChange={(e) => setSelectedForwardConsultantId(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-3.5 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-amber-500/50 shadow-inner cursor-pointer w-full disabled:opacity-60"
                            disabled={consultantsLoading && consultants.length === 0}
                          >
                            <option value="">
                              {consultantsLoading && consultants.length === 0 ? 'Loading consultants...' : '-- Choose Consultant --'}
                            </option>
                            {consultants.filter(c => {
                              const assignedId = ticket.assignedTo?._id || ticket.assignedTo?.id || ticket.original?.assignedTo?._id || ticket.original?.assignedTo?.id;
                              return c.status === 'active' && String(c._id || c.id) !== String(assignedId);
                            }).map(consultant => (
                              <option key={consultant._id || consultant.id} value={consultant._id || consultant.id}>
                                {consultant.name} ({consultant.email})
                              </option>
                            ))}
                          </select>
                        </div>
 
                        <div className="flex flex-col gap-1.5 relative">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">CC Consultants (Optional)</label>
                          <div 
                            onClick={() => setForwardCcDropdownOpen(!forwardCcDropdownOpen)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-3.5 py-2.5 text-slate-850 dark:text-white text-[12px] font-bold flex justify-between items-center cursor-pointer select-none shadow-inner"
                          >
                            <span className="truncate">
                              {forwardCcConsultantIds.length === 0 
                                ? '-- Choose CCs --' 
                                : `${forwardCcConsultantIds.length} Selected`}
                            </span>
                            <ChevronDown size={14} className={`text-slate-400 transition-transform ${forwardCcDropdownOpen ? 'rotate-180' : ''}`} />
                          </div>
                          {forwardCcDropdownOpen && (
                            <div className="absolute top-[100%] left-0 right-0 mt-1 bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-white/10 rounded-xl max-h-[120px] overflow-y-auto p-2.5 z-20 space-y-1.5 shadow-xl custom-scrollbar">
                              {consultants.filter(c => {
                                const assignedId = ticket.assignedTo?._id || ticket.assignedTo?.id || ticket.original?.assignedTo?._id || ticket.original?.assignedTo?.id;
                                return c.status === 'active' && 
                                  String(c._id || c.id) !== String(assignedId) && 
                                  String(c._id || c.id) !== String(selectedForwardConsultantId);
                              }).map(c => {
                                const isChecked = forwardCcConsultantIds.includes(c._id || c.id);
                                return (
                                  <label 
                                    key={c._id || c.id} 
                                    className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer select-none text-[11px]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        setForwardCcConsultantIds(prev => prev.includes(c._id || c.id) ? prev.filter(id => id !== (c._id || c.id)) : [...prev, (c._id || c.id)]);
                                      }}
                                      className="rounded text-amber-600 focus:ring-0 cursor-pointer"
                                    />
                                    <span className="truncate text-slate-700 dark:text-slate-200">{c.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
 
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Additional CC Email Addresses (Optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. manager@example.com, tech@example.com"
                            value={forwardCcEmails}
                            onChange={(e) => setForwardCcEmails(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-3.5 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-amber-500/50 w-full placeholder:text-slate-400 shadow-inner"
                          />
                          <span className="text-[9px] text-slate-500 font-medium ml-0.5">Separate multiple email addresses with commas.</span>
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Remarks / Reason</label>
                          <textarea
                            placeholder="Add forwarding details..."
                            value={forwardRemarks}
                            onChange={(e) => setForwardRemarks(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl p-3 text-[12px] text-slate-800 dark:text-white focus:outline-none focus:border-amber-500/50 min-h-[50px] resize-none w-full shadow-inner placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                      
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!selectedForwardConsultantId) return alert('Please select a consultant first.');
                            setIsForwarding(true);
                            try {
                              const ccs = [...forwardCcConsultantIds];
                              if (forwardCcEmails.trim()) {
                                const extraEmails = forwardCcEmails.split(',').map(e => e.trim()).filter(e => e.includes('@'));
                                ccs.push(...extraEmails);
                              }
                              await forwardTicket(rawTicketId, selectedForwardConsultantId, forwardRemarks, ccs);
                              setSelectedForwardConsultantId('');
                              setForwardRemarks('');
                              setForwardCcConsultantIds([]);
                              setForwardCcEmails('');
                              setForwardCcDropdownOpen(false);
                              alert('Ticket forwarded successfully!');
                            } catch (err) {
                              alert(err.response?.data?.message || 'Failed to forward ticket.');
                            } finally {
                              setIsForwarding(false);
                            }
                          }}
                          disabled={isForwarding || !selectedForwardConsultantId}
                          className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 rounded-xl text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-amber-500/10 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          {isForwarding ? 'Forwarding...' : 'Confirm Forward'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeConsoleTab === 'status' && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-[12px] font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-blue-500 rounded-full"></span> Lifecycle Status Control
                        </h4>
                        <p className="text-[10px] text-slate-505 font-medium">Override the ticket status index. Solutions are required for resolved status.</p>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Select State Override</label>
                          <select
                            value={statusInput}
                            onChange={(e) => setStatusInput(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-3.5 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-blue-500/50 shadow-inner cursor-pointer w-full"
                          >
                            <option value="Open">Open</option>
                            <option value="On Hold">On Hold</option>
                            <option value="Cancelled">Cancelled</option>
                            <option value="Resolved">Resolved</option>
                          </select>
                        </div>
                        
                        {statusInput === 'Resolved' && (
                          <div className="flex flex-col gap-1.5 animate-in fade-in duration-300">
                            <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Resolution Solution *</label>
                            <textarea
                              placeholder="Describe the resolution steps taken..."
                              value={solutionText}
                              onChange={(e) => setSolutionText(e.target.value)}
                              className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl p-3 text-[12px] text-slate-800 dark:text-white focus:outline-none focus:border-blue-500/50 min-h-[50px] resize-none w-full shadow-inner placeholder:text-slate-400"
                              required
                            />
                          </div>
                        )}
                      </div>
                      
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={handleUpdateLifecycleStatus}
                          disabled={isSubmitting || (statusInput === 'Resolved' && !solutionText.trim())}
                          className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-blue-500/10 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          {isSubmitting ? 'Updating...' : 'Commit Status Override'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeConsoleTab === 'worklog' && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-[12px] font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span> Effort Logging
                        </h4>
                        <p className="text-[10px] text-slate-505 font-medium">Record work hours directly to accumulate on client's AMC contract balance.</p>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Effort Time</label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <input
                                type="number"
                                min="0"
                                placeholder="Hours"
                                value={workLogHoursInput}
                                onChange={(e) => setWorkLogHoursInput(e.target.value)}
                                className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl pl-3 pr-8 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-emerald-500/50 shadow-inner w-full text-right placeholder:text-slate-405"
                              />
                              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-500 font-bold uppercase pointer-events-none">hrs</span>
                            </div>
                            <div className="relative flex-1">
                              <input
                                type="number"
                                min="0"
                                max="59"
                                placeholder="Minutes"
                                value={workLogMinutesInput}
                                onChange={(e) => setWorkLogMinutesInput(e.target.value)}
                                className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl pl-3 pr-8 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-emerald-500/50 shadow-inner w-full text-right placeholder:text-slate-405"
                              />
                              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-500 font-bold uppercase pointer-events-none">mins</span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold text-slate-450 dark:text-slate-400 uppercase tracking-widest ml-0.5">Execution Date</label>
                          <input
                            type="date"
                            value={workLogDate}
                            onChange={(e) => setWorkLogDate(e.target.value)}
                            className="bg-slate-50 dark:bg-[#181f2b] border border-slate-200 dark:border-white/5 rounded-xl px-4 py-2.5 text-slate-800 dark:text-white text-[12px] font-bold focus:outline-none focus:border-emerald-500/50 shadow-inner w-full"
                          />
                        </div>
                      </div>
                      
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={handleAddWorkLogHours}
                          disabled={isSubmitting || (!workLogHoursInput && !workLogMinutesInput)}
                          className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 rounded-xl text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-emerald-500/10 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          {isSubmitting ? 'Logging...' : 'Commit Effort'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="relative z-10 mb-8 bg-slate-100/80 dark:bg-[#111927] p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
              <h3 className="text-xs sm:text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-[0.2em] mb-6 flex items-center gap-3 relative z-10">
                <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-pulse"></div>
                Conversation & Remarks Log
              </h3>
              
              <div className="space-y-6 max-h-[500px] overflow-y-auto pr-3 mb-6 scroll-smooth custom-scrollbar relative z-10">
                {(() => {
                  const allRemarks = ticket.original?.remarks || ticket.remarks || [];
                  const remarksList = isClientRole ? allRemarks.filter(r => !r.isInternal) : allRemarks;

                  if (remarksList.length === 0) {
                    return (
                      <div className="bg-white dark:bg-black/20 border border-slate-200 dark:border-white/5 p-12 rounded-2xl text-center backdrop-blur-sm">
                        <div className="w-16 h-16 bg-blue-500/10 dark:bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-500/20 dark:border-white/5">
                          <Radio size={24} className="text-blue-500 dark:text-blue-400 animate-pulse" />
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">No remarks recorded yet</p>
                      </div>
                    );
                  }

                  return remarksList.map((remark, index) => {
                    const remarkRoleLower = remark.addedBy?.role?.toLowerCase()?.replace(/\s+/g, '') || '';
                    const isAdmin = remarkRoleLower === 'consultant' || remarkRoleLower === 'admin' || remarkRoleLower === 'superadmin';
                    const senderName = remark.addedBy?.name || 'System';
                    const isMe = String(remark.addedBy?._id || remark.addedBy) === String(user?._id || user?.id);
                    const alignLeft = !isMe || remark.isInternal;
                    const alignSelf = alignLeft ? 'justify-start' : 'justify-end';
                    const itemsAlign = alignLeft ? 'items-start' : 'items-end';
                    const flexDir = alignLeft ? 'flex-row' : 'flex-row-reverse';
                    const roundedCorner = alignLeft ? 'rounded-tl-none' : 'rounded-tr-none';
                    const isRightBubble = !alignLeft;
                    
                    return (
                      <div key={index} className={`flex ${alignSelf} w-full animate-in fade-in slide-in-from-bottom-4 duration-300`}>
                        <div className={`max-w-[88%] sm:max-w-[80%] flex flex-col ${itemsAlign}`}>
                          {/* Chat Header */}
                          <div className={`flex items-center gap-2.5 mb-1.5 px-2 ${flexDir}`}>
                            <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-[11px] font-black shadow-sm shrink-0 select-none ${
                              remark.isInternal
                                ? 'bg-amber-500 text-black ring-2 ring-amber-500/20'
                                : isAdmin 
                                  ? 'bg-blue-600 text-white ring-2 ring-blue-600/20' 
                                  : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 ring-2 ring-slate-400/20'
                            }`}>
                              {senderName[0]?.toUpperCase() || 'U'}
                            </div>
                            
                            <div className={`flex flex-col ${alignLeft ? 'items-start' : 'items-end'}`}>
                              <div className={`flex items-center gap-1.5 ${alignLeft ? 'flex-row' : 'flex-row-reverse'}`}>
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {isMe ? 'You' : senderName}
                                </span>
                                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${
                                  remark.isInternal
                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                                    : isAdmin 
                                      ? 'bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-500/30' 
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600'
                                }`}>
                                  {remark.isInternal && <Lock size={8} />}
                                  {remark.isInternal ? 'Internal Note' : isAdmin ? 'Support' : 'Client'}
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                                {new Date(remark.addedAt).toLocaleDateString()} {new Date(remark.addedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                              </span>
                            </div>
                          </div>

                          {/* Message Bubble */}
                          <div className={`group relative p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-sm border transition-all duration-300 ${roundedCorner} ${
                            remark.isInternal
                              ? 'bg-amber-50 dark:bg-[#20180d] border-amber-200 dark:border-amber-900/60 border-l-4 border-l-amber-500 text-amber-950 dark:text-amber-100'
                              : isMe
                                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-500/30 text-white shadow-md'
                                : isAdmin
                                  ? 'bg-white dark:bg-[#15212e] border-slate-200 dark:border-slate-800 border-l-4 border-l-blue-500 text-slate-900 dark:text-slate-100 shadow-sm'
                                  : 'bg-white dark:bg-[#1a2232] border-slate-200 dark:border-slate-800 border-l-4 border-l-slate-400 dark:border-l-slate-500 text-slate-900 dark:text-slate-100 shadow-sm'
                          }`}>
                            <p className={`text-[14px] leading-relaxed whitespace-pre-wrap font-medium select-text ${
                              remark.isInternal 
                                ? 'text-amber-950 dark:text-amber-100' 
                                : isMe 
                                ? 'text-white' 
                                : 'text-slate-900 dark:text-slate-100'
                            }`}>{remark.text}</p>
                            
                            {/* Remark Attachments */}
                            {remark.attachments?.length > 0 && (
                              <div className={`mt-3 pt-3 border-t space-y-2.5 ${isRightBubble ? 'border-white/20' : 'border-slate-200 dark:border-white/10'}`}>
                                {remark.attachments.map((file, fIdx) => (
                                  <div 
                                    key={fIdx}
                                    className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all w-full text-left overflow-hidden relative ${
                                      isRightBubble 
                                        ? 'bg-white/15 border-white/20 hover:bg-white/25 text-white' 
                                        : 'bg-slate-50 dark:bg-black/30 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-black/40 text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    <div className={`p-2 rounded-lg shrink-0 ${
                                      isRightBubble ? 'bg-white/20 text-white' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                    }`}>
                                      <File size={16} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-bold truncate" title={file.originalName || file.filename}>{file.originalName || file.filename}</p>
                                      <div className="flex items-center gap-1.5 mt-0.5">
                                         <span className="text-[9px] opacity-75 font-medium">{(file.size / 1024).toFixed(1)} KB</span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button 
                                        type="button"
                                        onClick={(e) => handleViewAttachment(e, rawTicketId, file._id, file.originalName || file.filename, file.mimeType || file.contentType)}
                                        className={`p-1.5 rounded-lg border transition-all ${
                                          isRightBubble 
                                            ? 'bg-white/10 hover:bg-white/25 border-white/20 text-white' 
                                            : 'bg-white dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/15 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                                        } cursor-pointer`}
                                        title="View File"
                                      >
                                        <Eye size={13} />
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={(e) => handleDownloadAttachment(e, rawTicketId, file._id, file.originalName || file.filename)}
                                        className={`p-1.5 rounded-lg border transition-all ${
                                          isRightBubble 
                                            ? 'bg-white/10 hover:bg-white/25 border-white/20 text-white' 
                                            : 'bg-white dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/15 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                                        } cursor-pointer`}
                                        title="Download File"
                                      >
                                        <Download size={13} />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              {/* Conversation Reply Input — visible for all non-Resolved tickets */}
              {!isResolved && (
                <div className="relative group">
                  <div className="relative">
                    {isCurrentConsultant && (
                      <div className="flex flex-wrap items-center gap-3 mb-2.5 ml-1">
                        <span className="text-[10px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest select-none">Reply Destination</span>
                        <div className="flex bg-slate-200/70 dark:bg-[#181f2b] p-1 rounded-xl border border-slate-300 dark:border-white/5 shadow-inner">
                          <button
                            type="button"
                            onClick={() => setIsInternal(false)}
                            className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                              !isInternal
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <MessageSquare size={11} /> Public Update
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsInternal(true)}
                            className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                              isInternal
                                ? 'bg-amber-500 text-black shadow-sm font-bold'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Lock size={11} /> Internal Note
                          </button>
                        </div>
                      </div>
                    )}
                    {replyFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2 p-2 bg-slate-200/60 dark:bg-[#0c1017] border border-slate-300 dark:border-white/10 rounded-xl">
                        {replyFiles.map((f, i) => (
                          <div key={i} className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-lg text-xs text-slate-800 dark:text-slate-200 shadow-sm">
                            <span className="truncate max-w-[120px] font-medium">{f.name}</span>
                            <button
                              type="button"
                              onClick={() => setReplyFiles(prev => prev.filter((_, idx) => idx !== i))}
                              className="text-slate-400 hover:text-red-500 font-black cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {pasteFlash && (
                      <div className="text-emerald-600 dark:text-emerald-400 text-xs font-bold mb-2 animate-bounce flex items-center gap-1">
                        ✅ Screenshot captured from clipboard!
                      </div>
                    )}
                    <textarea 
                      ref={replyTextareaRef}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={isInternal ? "Type internal collaborative note (Ctrl+V / Cmd+V to paste screenshot)..." : "Type your message here (Ctrl+V / Cmd+V to paste screenshot)..."}
                      className={`w-full bg-white dark:bg-slate-800 border rounded-2xl p-4 sm:p-5 text-[14px] font-medium text-slate-900 dark:text-white focus:outline-none transition-all resize-none h-28 shadow-inner pr-28 scrollbar-none placeholder:text-slate-400 dark:placeholder:text-slate-500 ${
                        isInternal 
                          ? 'border-amber-500/40 focus:border-amber-500 ring-1 ring-amber-500/20' 
                          : 'border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30'
                      }`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          handleSendRemark();
                        }
                      }}
                    />
                    <div className="absolute right-4 bottom-4 flex items-center gap-2">
                       <input 
                         type="file" 
                         ref={replyFileRef}
                         multiple 
                         className="hidden" 
                         onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                       />
                       {replyFiles.length > 0 && (
                         <span className={`text-[9px] font-black uppercase tracking-widest mr-1 ${isInternal ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`}>
                           {replyFiles.length} FILES
                         </span>
                       )}
                       <button 
                         type="button"
                         onClick={() => replyFileRef.current?.click()}
                         className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl border border-slate-200 dark:border-white/10 transition-all cursor-pointer"
                         title="Attach Files"
                       >
                         <UploadCloud size={18} />
                       </button>
                       <button 
                        type="button"
                        onClick={handleSendRemark}
                        disabled={isSubmitting || (!replyText.trim() && replyFiles.length === 0)}
                        className={`p-3 rounded-2xl transition-all shadow-md disabled:opacity-50 cursor-pointer ${
                          isInternal
                            ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black shadow-amber-600/20'
                            : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-600/20'
                        }`}
                        title={isInternal ? 'Send Internal Note' : 'Send Message'}
                      >
                        {isInternal ? <Lock size={18} /> : <Send size={18} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Feedback Section */}
            {isResolved && (
              <div className="relative z-10 mt-6 border-t border-white/5 pt-6">
                {(ticket.original?.feedback?.rating && !showFeedbackForm) ? (
                   <div className="bg-[#1d2633]/50 border border-yellow-500/20 p-5 rounded-2xl shadow-inner">
                     <h3 className="text-[13px] font-bold text-yellow-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                       <Star size={14} className="fill-yellow-500" /> Your Review
                     </h3>
                     <div className="flex items-center gap-1 mb-3">
                       {[1,2,3,4,5].map(star => (
                         <Star key={star} size={16} className={star <= ticket.original.feedback.rating ? "text-yellow-500 fill-yellow-500" : "text-white/10 fill-transparent"} />
                       ))}
                       <span className="ml-2 text-[13px] font-bold text-yellow-400">{ticket.original.feedback.rating}.0 / 5</span>
                     </div>
                     <p className="text-[14px] text-slate-300 font-medium italic">"{ticket.original.feedback.comment || 'No additional comments.'}"​</p>
                   </div>
                ) : showFeedbackForm ? (
                   <div className="bg-[#1d2633] border border-yellow-500/20 p-6 rounded-2xl shadow-xl">
                     <div className="flex items-center gap-2 mb-1">
                       <Star size={16} className="text-yellow-400 fill-yellow-400" />
                       <h3 className="text-[13px] font-bold text-yellow-400 uppercase tracking-widest">Rate This Resolution</h3>
                     </div>
                     <p className="text-[12px] text-slate-500 font-medium mb-5">Your feedback helps us improve our support quality.</p>
                     
                     <div className="mb-5">
                       <p className="text-[12px] font-bold text-slate-400 mb-3">How satisfied were you with the resolution? *</p>
                       <div className="flex gap-1">
                         {[1,2,3,4,5].map(star => (
                           <button 
                             key={star} 
                             onMouseEnter={() => setHoverRating(star)} 
                             onMouseLeave={() => setHoverRating(0)}
                             onClick={() => setRating(star)}
                             className="p-1 transition-transform hover:scale-110 outline-none"
                           >
                             <Star size={32} className={(hoverRating || rating) >= star ? "text-yellow-400 fill-yellow-400" : "text-white/10 fill-transparent"} />
                           </button>
                         ))}
                         {rating > 0 && (
                           <span className="ml-3 self-center text-[13px] font-bold text-yellow-400">
                             {['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'][rating]}
                           </span>
                         )}
                       </div>
                     </div>
                     
                     <div className="mb-5">
                        <p className="text-[12px] font-bold text-slate-400 mb-2">Additional Comments (optional)</p>
                        <textarea 
                          value={comment} 
                          onChange={e => setComment(e.target.value)}
                          placeholder="How was the support experience? Any suggestions?"
                          className="w-full bg-black/20 border border-white/5 rounded-xl p-3 text-white text-sm focus:outline-none focus:border-yellow-500/50 resize-none h-24 shadow-inner"
                        />
                     </div>
                     
                     <div className="flex justify-end gap-3">
                        <button onClick={() => setShowFeedbackForm(false)} className="px-4 py-2 text-[12px] font-bold text-slate-400 hover:text-white transition-colors">Cancel</button>
                        <button 
                          onClick={handleSubmitFeedback} 
                          disabled={rating === 0 || isSubmitting}
                          className="px-6 py-2.5 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 rounded-xl text-white font-bold text-[12px] shadow-lg disabled:opacity-50 flex items-center gap-2"
                        >
                          {isSubmitting ? 'Submitting...' : 'Submit Review'}
                          {!isSubmitting && <Send size={14} />}
                        </button>
                     </div>
                   </div>
                ) : isOwner ? (
                  <button
                    onClick={() => setShowFeedbackForm(true)}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-yellow-400 text-[13px] font-bold hover:bg-yellow-500/20 transition-all"
                  >
                    <Star size={16} /> Rate This Resolution
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 sm:px-8 py-4 border-t border-slate-200 dark:border-white/5 bg-slate-50/90 dark:bg-[#181f2b]/80 backdrop-blur-xl flex justify-end gap-4 sticky bottom-0 z-20">
            <button 
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 transition-all text-[13px] font-bold cursor-pointer shadow-sm"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
      ) : null}

      {/* Inline File Preview Modal */}
      {previewFile && (
        <>
          <div
            onClick={() => {
              window.URL.revokeObjectURL(previewFile.url);
              setPreviewFile(null);
            }}
            className="fixed inset-0 bg-[#020617]/90 backdrop-blur-2xl z-[90]"
          />
          <div
            className="fixed inset-4 sm:inset-10 md:inset-16 z-[100] flex flex-col bg-[#111620] border border-white/10 rounded-[2.5rem] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8)] overflow-hidden font-sans"
          >
            {/* Modal Header */}
            <div className="px-8 py-5 border-b border-white/5 bg-[#181f2b] flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <File size={22} className="text-blue-500" />
                <span className="text-[14px] font-black text-white truncate max-w-xs sm:max-w-md uppercase tracking-wider">{previewFile.filename}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = previewFile.url;
                    a.download = previewFile.filename;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  }}
                  className="p-2.5 bg-white/5 hover:bg-emerald-500/20 text-slate-455 hover:text-emerald-400 rounded-xl transition-all border border-white/5 cursor-pointer"
                  title="Download File"
                >
                  <Download size={18} />
                </button>
                <button
                  onClick={() => {
                    window.URL.revokeObjectURL(previewFile.url);
                    setPreviewFile(null);
                  }}
                  className="p-2.5 bg-white/5 hover:bg-red-500/20 text-slate-455 hover:text-red-400 rounded-xl transition-all border border-white/5 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-auto p-8 flex flex-col items-center justify-center bg-[#020617]">
              {previewFile.mimeType?.startsWith('image/') ? (
                <div className="flex-1 flex items-center justify-center">
                  <img
                    src={previewFile.url}
                    alt={previewFile.filename}
                    className="max-w-full max-h-[70vh] object-contain rounded-2xl shadow-2xl border border-white/5"
                  />
                </div>
              ) : previewFile.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewFile.url}
                  className="w-full h-full min-h-[65vh] rounded-2xl border border-white/5 bg-white"
                  title={previewFile.filename}
                />
              ) : previewFile.excelData ? (
                <div className="w-full h-full min-h-[55vh] flex flex-col items-stretch justify-stretch">
                  {renderExcelTable(previewFile.excelData)}
                </div>
              ) : previewFile.filename?.toLowerCase()?.endsWith('.csv') ? (
                <div className="w-full h-full min-h-[55vh] flex flex-col items-stretch justify-stretch">
                  {renderCSVTable(previewFile.textContent)}
                </div>
              ) : previewFile.textContent ? (
                <pre className="w-full text-left bg-[#111620] text-slate-300 p-8 rounded-2xl overflow-auto max-h-[70vh] font-mono text-[13px] whitespace-pre-wrap border border-white/5 shadow-inner custom-scrollbar">
                  {previewFile.textContent}
                </pre>
              ) : (
                <div className="text-center p-12 bg-white/[0.02] border border-white/5 rounded-3xl max-w-md">
                  <File size={48} className="text-slate-600 mx-auto mb-4 opacity-50" />
                  <p className="text-[13px] font-black text-slate-400 uppercase tracking-widest mb-4">Inline Preview Unavailable</p>
                  <p className="text-[11px] text-slate-500 font-medium mb-6">This file type ({previewFile.mimeType || 'unknown'}) cannot be displayed inline.</p>
                  <button
                    onClick={() => {
                      const a = document.createElement('a');
                      a.href = previewFile.url;
                      a.download = previewFile.filename;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                    }}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg cursor-pointer"
                  >
                    Download to View
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
