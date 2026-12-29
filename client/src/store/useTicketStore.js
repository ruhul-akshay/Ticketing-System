import { create } from 'zustand';
import api from '../api/mockAxios';

const CACHE_TTL_MS = 30 * 1000; // 30 seconds — for bulk list fetches
const CONVERSATION_POLL_MS = 5 * 1000; // 5 seconds — for single-ticket conversation sync

export const mapTicketFromApi = (t) => {
  if (!t) return null;
  // Normalize status to UI-facing values
  let mappedStatus;
  const rawStatus = t.status?.toLowerCase();
  if (rawStatus === 'pending' || rawStatus === 'assigned') mappedStatus = 'Open';
  else if (rawStatus === 'resolved') mappedStatus = 'Resolved';
  else if (rawStatus === 'cancelled') mappedStatus = 'Cancelled';
  else if (rawStatus === 'hold' || rawStatus === 'on hold') mappedStatus = 'On Hold';
  else mappedStatus = t.status ? (t.status.charAt(0).toUpperCase() + t.status.slice(1)) : 'Open';

  // Normalize priority
  const mappedPriority = t.priority
    ? t.priority.charAt(0).toUpperCase() + t.priority.slice(1)
    : 'Medium';

  return {
    id: t._id || t.id,
    ticketNumber: t.ticketNumber || null,
    title: t.title,
    description: t.description,
    status: mappedStatus,
    priority: mappedPriority,
    department: (typeof t.department === 'object' && t.department !== null)
      ? (t.department.name || 'Unassigned')
      : (t.department || 'Unassigned'),
    user: t.createdBy?.name || t.user || 'System',
    creatorId: t.createdBy?._id || null,
    clientUserId: t.clientUser?._id || t.clientUser || null,
    clientId: t.createdBy?.client?._id || t.createdBy?.client || t.client?._id || t.client || null,
    clientName: (() => {
      const c = t.createdBy?.client;
      if (c && typeof c === 'object' && c.name) return c.name;
      if (t.createdBy?.clientName) return t.createdBy.clientName;
      if (t.clientName) return t.clientName;
      return null;
    })(),
    assignee: (t.assignedTo && t.assignedTo.role !== 'superadmin' && t.assignedTo.name) ? t.assignedTo.name : null,
    assignedConsultants: Array.isArray(t.assignedConsultants) ? t.assignedConsultants : [],
    createdAt: t.createdAt,
    original: t,
    remarks: t.remarks || [],
    workLogs: t.workLogs || [],
    attachments: t.attachments || [],
    adminAttachments: t.adminAttachments || [],
    assignmentHistory: t.assignmentHistory || [],
    openedBy: t.openedBy || []
  };
};

export const useTicketStore = create((set, get) => ({
  tickets: [],
  isLoading: false,
  error: null,
  lastFetched: null,      // timestamp of last successful fetch
  _fetchPromise: null,    // shared in-flight promise for deduplication

  fetchTickets: async ({ force = false } = {}) => {
    const state = get();

    // Return cached data if still fresh and not forced
    if (
      !force &&
      state.lastFetched &&
      Date.now() - state.lastFetched < CACHE_TTL_MS &&
      state.tickets.length > 0
    ) {
      return;
    }

    // Deduplicate concurrent in-flight fetches
    if (state._fetchPromise) {
      return state._fetchPromise;
    }

    set({ isLoading: true, error: null });

    const promise = api
      .get('/tickets')
      .then((response) => {
        const ticketsData = Array.isArray(response.data)
          ? response.data
          : response.data.data || [];
        set({
          tickets: ticketsData.map(mapTicketFromApi),
          isLoading: false,
          lastFetched: Date.now(),
          _fetchPromise: null,
        });
      })
      .catch((error) => {
        console.error('[Tickets] Fetch failed:', error);
        set({ error: error.message, isLoading: false, _fetchPromise: null });
        throw error;
      });

    set({ _fetchPromise: promise });
    return promise;
  },

  /**
   * Fetches a single ticket by ID and merges it into the store.
   * ALWAYS bypasses the 30s cache — used for real-time conversation sync.
   */
  refreshTicket: async (id) => {
    if (!id) return;
    try {
      const response = await api.get(`/tickets/${id}`);
      const raw = response.data?.ticket || response.data;
      if (!raw) return;
      const updated = mapTicketFromApi(raw);
      set((state) => ({
        tickets: state.tickets.some(t => t.id === updated.id)
          ? state.tickets.map(t => t.id === updated.id ? updated : t)
          : [updated, ...state.tickets],
        // Bump lastFetched so bulk polling doesn't immediately re-fetch everything
        lastFetched: Date.now(),
      }));
      return updated;
    } catch (err) {
      // 403/404 are expected if the ticket is no longer accessible; silently ignore
      if (err?.response?.status !== 403 && err?.response?.status !== 404) {
        console.error('[Ticket] Refresh failed:', err.message);
      }
    }
  },
  
  addTicket: async (ticketPayload) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.post('/tickets', ticketPayload);
      const newTicket = mapTicketFromApi(response.data.ticket || response.data);
      set((state) => ({ 
        tickets: [newTicket, ...state.tickets],
        isLoading: false 
      }));
      return true;
    } catch (error) {
      console.error('Failed to create ticket', error);
      set({ error: error.message, isLoading: false });
      // Re-throw so callers (e.g. CreateInternalTicket handleSubmit) can
      // surface the server-provided error message to the user.
      throw error;
    }
  },
  
  updateTicketStatus: async (id, newStatus, reply, solution, workLogs, adminFiles, remarkFiles, isInternal = false) => {
    // workLogs is an array of { date, hours } entries
    const newEntries = Array.isArray(workLogs) ? workLogs.filter(r => r.date && r.hours && Number(r.hours) > 0) : [];

    // Snapshot for rollback if API request fails
    const previousTickets = get().tickets;

    // Optimistic status update only (remarks come from server response)
    set((state) => ({
      tickets: state.tickets.map(t => t.id === id ? { 
        ...t, 
        status: newStatus,
        workLogs: newEntries.length > 0
          ? [...t.workLogs, ...newEntries.map(r => ({ date: r.date, hours: Number(r.hours) }))]
          : t.workLogs
      } : t)
    }));

    try {
      let apiStatus = newStatus ? newStatus.toLowerCase() : 'pending';
      if (apiStatus === 'open') apiStatus = 'pending';

      const isFormData = (adminFiles && adminFiles.length > 0) || (remarkFiles && remarkFiles.length > 0);
      let payload;

      if (isFormData) {
        payload = new FormData();
        payload.append('status', apiStatus);
        payload.append('isInternal', isInternal ? 'true' : 'false');
        
        if (solution && typeof solution === 'string' && solution.trim().length > 0) {
          payload.append('solution', solution);
          if (newStatus === 'Resolved') {
            payload.append('solvedAt', new Date().toISOString());
            payload.append('actualResolutionDate', new Date().toISOString());
          }
        }

        if (reply && reply.trim().length > 0) {
          payload.append('remarks', reply);
        }
        
        // Send all work log entries as a JSON array string
        if (newEntries.length > 0) {
          payload.append('workLogs', JSON.stringify(newEntries.map(r => ({ date: r.date, hours: Number(r.hours) }))));
        }

        if (adminFiles && typeof adminFiles.forEach === 'function') {
          adminFiles.forEach(file => {
            payload.append('adminAttachments', file);
          });
        }
        
        if (remarkFiles && remarkFiles.length > 0) {
          remarkFiles.forEach(file => {
            payload.append('remarkAttachments', file);
          });
        }

        const response = await api.put(`/tickets/${id}`, payload, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        // Use the server's authoritative response (includes updated remarks with isInternal flag)
        const rawUpdated = response.data?.ticket || response.data;
        if (rawUpdated) {
          const updatedTicket = mapTicketFromApi(rawUpdated);
          set((state) => ({
            tickets: state.tickets.map(t => t.id === id ? updatedTicket : t)
          }));
        }
      } else {
        payload = { status: apiStatus, isInternal };
        if (solution && typeof solution === 'string' && solution.trim().length > 0) {
          payload.solution = solution;
          if (newStatus === 'Resolved') {
            payload.solvedAt = new Date().toISOString();
            payload.actualResolutionDate = new Date().toISOString();
          }
        }
        if (reply && reply.trim().length > 0) {
          payload.remarks = reply;
        }
        if (newEntries.length > 0) {
          payload.workLogs = newEntries.map(r => ({ date: r.date, hours: Number(r.hours) }));
        }
        const response = await api.put(`/tickets/${id}`, payload);
        const rawUpdated = response.data?.ticket || response.data;
        if (rawUpdated) {
          const updatedTicket = mapTicketFromApi(rawUpdated);
          set((state) => ({
            tickets: state.tickets.map(t => t.id === id ? updatedTicket : t)
          }));
        }
      }
    } catch (error) {
      console.error('Failed to update ticket status', error);
      // Roll back optimistic update on failure
      set({ tickets: previousTickets });
      throw error;
    }
  },

  assignTicket: async (id, adminId, remarks, ccConsultantIds = []) => {
    try {
      const response = await api.post(`/tickets/${id}/assign`, { adminId, remarks, ccConsultantIds });
      const updatedTicket = mapTicketFromApi(response.data.ticket || response.data);
      set((state) => ({
        tickets: state.tickets.map(t => t.id === id ? updatedTicket : t)
      }));
      return true;
    } catch (error) {
      console.error('Failed to assign ticket:', error);
      throw error;
    }
  },

  forwardTicket: async (id, adminId, remarks, ccConsultantIds = []) => {
    try {
      const response = await api.post(`/tickets/${id}/forward`, { adminId, remarks, ccConsultantIds });
      const updatedTicket = mapTicketFromApi(response.data.ticket || response.data);
      set((state) => ({
        tickets: state.tickets.map(t => t.id === id ? updatedTicket : t)
      }));
      return true;
    } catch (error) {
      console.error('Failed to forward ticket:', error);
      throw error;
    }
  },

  deleteTicket: async (id) => {
    try {
      await api.delete(`/tickets/${id}`);
      set((state) => ({
        tickets: state.tickets.filter(t => t.id !== id)
      }));
      return true;
    } catch (error) {
      console.error('Failed to delete ticket:', error);
      throw error;
    }
  },

  markTicketAsOpened: async (id) => {
    try {
      const response = await api.patch(`/tickets/${id}/open`);
      const rawUpdated = response.data?.ticket || response.data;
      if (rawUpdated) {
        const updatedTicket = mapTicketFromApi(rawUpdated);
        set((state) => ({
          tickets: state.tickets.map(t => t.id === id ? updatedTicket : t)
        }));
      }
      return true;
    } catch (error) {
      console.error('Failed to mark ticket as opened:', error);
      return false;
    }
  },

  updateWorkLog: async (ticketId, logId, data) => {
    try {
      const response = await api.put(`/tickets/${ticketId}/worklogs/${logId}`, data);
      const updatedTicket = mapTicketFromApi(response.data.ticket || response.data);
      set((state) => ({
        tickets: state.tickets.map(t => t.id === ticketId ? updatedTicket : t)
      }));
      return updatedTicket;
    } catch (error) {
      console.error('Failed to update work log:', error);
      throw error;
    }
  },

  deleteWorkLog: async (ticketId, logId) => {
    try {
      const response = await api.delete(`/tickets/${ticketId}/worklogs/${logId}`);
      const updatedTicket = mapTicketFromApi(response.data.ticket || response.data);
      set((state) => ({
        tickets: state.tickets.map(t => t.id === ticketId ? updatedTicket : t)
      }));
      return updatedTicket;
    } catch (error) {
      console.error('Failed to delete work log:', error);
      throw error;
    }
  }
}));
