import { AuditLog } from '@/models';

export async function recordAuditLog(params: {
  userId: string;
  userName: string;
  companyId?: string;
  action: string;
  module: string;
  recordId?: string;
  oldValues?: any;
  newValues?: any;
  ipAddress?: string;
}) {
  try {
    await AuditLog.create({
      ...params,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Failed to create audit log entry:', err);
  }
}
