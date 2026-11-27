import mongoose from 'mongoose';

const reportHistorySchema = new mongoose.Schema({
  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    required: true
  },
  clientName: {
    type: String,
    required: true
  },
  reportType: {
    type: String,
    enum: ['monthly', 'yearly', 'manual'],
    required: true
  },
  reportPeriod: {
    type: String,
    required: true
  },
  periodKey: {
    type: String,
    required: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  generationDate: {
    type: Date,
    default: Date.now
  },
  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ClientUser',
    default: null
  },
  generatedByName: {
    type: String,
    default: 'Automated System'
  },
  recipients: [{
    type: String,
    trim: true
  }],
  ticketCount: {
    type: Number,
    default: 0
  },
  deliveryStatus: {
    type: String,
    enum: ['Sent', 'Failed', 'Generated Only'],
    default: 'Sent'
  },
  errorMessage: {
    type: String,
    default: null
  },
  fileName: {
    type: String,
    required: true
  },
  fileData: {
    type: Buffer,
    select: false
  }
}, { timestamps: true });

reportHistorySchema.index({ client: 1, reportType: 1, periodKey: 1 });
reportHistorySchema.index({ createdAt: -1 });

export default mongoose.model('ReportHistory', reportHistorySchema);
