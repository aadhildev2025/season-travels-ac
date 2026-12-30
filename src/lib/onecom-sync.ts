import { fetchApi, seedApiCache, withBasePath } from './client-api';

function isLocalEnv(): boolean {
  if (typeof window === 'undefined') return true;
  return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
}

export function getBranchSnapshotEndpoints(companyId: string, financialYearId?: string): string[] {
  const fyQuery = financialYearId ? `&financialYearId=${financialYearId}` : '';
  return [
    `/api/reports?companyId=${companyId}&type=dashboard${fyQuery}`,
    `/api/invoices?companyId=ALL`,
    `/api/invoices?companyId=${companyId}`,
    `/api/quotations?companyId=${companyId}${fyQuery}`,
    `/api/bills?companyId=${companyId}`,
    `/api/customers?companyId=${companyId}&search=`,
    `/api/customers?companyId=${companyId}&limit=200`,
    `/api/vendors?companyId=${companyId}&search=`,
    `/api/vendors?companyId=${companyId}`,
    `/api/items?companyId=${companyId}&excludeImages=1`,
    `/api/items?action=logos&companyId=${companyId}`,
    `/api/payments?companyId=${companyId}${fyQuery}`,
    `/api/credit-notes?companyId=${companyId}${fyQuery}`,
    `/api/refund-notes?companyId=${companyId}${fyQuery}`,
    `/api/expenses?companyId=${companyId}${fyQuery}`,
  ];
}

export async function loadSnapshotFromOneCom(companyId: string): Promise<boolean> {
  if (isLocalEnv() || !companyId) return false;
  try {
    const res = await fetch(withBasePath(`/data-sync.php?action=load&companyId=${encodeURIComponent(companyId)}`), {
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const json = await res.json().catch(() => null);
    const endpoints = json?.data?.endpoints;
    if (!endpoints || typeof endpoints !== 'object') return false;
    let count = 0;
    for (const [url, payload] of Object.entries(endpoints)) {
      if (payload && typeof payload === 'object') {
        seedApiCache(url, payload);
        if (url.includes('/api/items?action=logos') && (payload as any).data) {
          try {
            localStorage.setItem(`st_item_logos_${companyId}`, JSON.stringify((payload as any).data));
          } catch {}
        }
        count++;
      }
    }
    return count > 0;
  } catch {
    return false;
  }
}

export async function saveSnapshotToOneCom(
  companyId: string,
  endpointsMap: Record<string, any>
): Promise<{ success: boolean; updatedAt?: string; error?: string }> {
  if (isLocalEnv() || !companyId) {
    return { success: false, error: 'One.com PHP storage is only active on the live One.com domain.' };
  }
  try {
    const res = await fetch(withBasePath(`/data-sync.php?action=save&companyId=${encodeURIComponent(companyId)}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoints: endpointsMap }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      return { success: false, error: json?.error || `Save failed (${res.status})` };
    }
    return { success: true, updatedAt: json.updatedAt };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save to One.com' };
  }
}

export async function syncBranchToOneCom(
  companyId: string,
  financialYearId?: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ success: boolean; count: number; updatedAt?: string; error?: string }> {
  const urls = getBranchSnapshotEndpoints(companyId, financialYearId);
  const endpointsMap: Record<string, any> = {};
  let done = 0;

  await Promise.allSettled(
    urls.map((url) =>
      fetchApi(url)
        .then((res) => {
          if (res && res.success) {
            endpointsMap[url] = res;
          }
        })
        .finally(() => {
          done += 1;
          onProgress?.(done, urls.length);
        })
    )
  );

  if (Object.keys(endpointsMap).length === 0) {
    return { success: false, count: 0, error: 'No branch data returned from API.' };
  }

  const saveRes = await saveSnapshotToOneCom(companyId, endpointsMap);
  return {
    success: saveRes.success,
    count: Object.keys(endpointsMap).length,
    updatedAt: saveRes.updatedAt,
    error: saveRes.error,
  };
}
