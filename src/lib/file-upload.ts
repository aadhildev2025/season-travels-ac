import { withBasePath } from './client-api';

export interface UploadedAttachment {
  url: string;
  name: string;
  mimeType: string;
}

/**
 * Upload a JPG, PNG, or PDF file to One.com storage (`upload.php` -> `/BMS/uploads/...`).
 * Falls back to base64 Data URL when running locally without PHP (localhost).
 */
export async function uploadAttachmentFile(
  file: File,
  folder: 'invoices' | 'bills' | 'logos' | 'attachments' = 'attachments'
): Promise<UploadedAttachment> {
  const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (!isLocalhost) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);

    const uploadEndpoint =
      (process.env.NEXT_PUBLIC_UPLOAD_URL || '').trim() || withBasePath('/upload.php');

    const res = await fetch(uploadEndpoint, {
      method: 'POST',
      body: formData,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success || !data?.url) {
      throw new Error(data?.error || `Upload failed (status ${res.status})`);
    }

    return {
      url: data.url,
      name: data.name || file.name,
      mimeType: data.mimeType || mimeType,
    };
  }

  // Local dev fallback (no PHP server on localhost:3000)
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

  if (!dataUrl) {
    throw new Error('Failed to read file');
  }

  return {
    url: dataUrl,
    name: file.name,
    mimeType,
  };
}

/**
 * Delete uploaded attachment files from One.com `/BMS/uploads/` storage.
 */
export async function deleteAttachmentFiles(urls: string[]): Promise<number> {
  if (!Array.isArray(urls) || urls.length === 0) return 0;
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  if (isLocalhost) return 0;

  try {
    const formData = new FormData();
    formData.append('action', 'delete');
    formData.append('urls', JSON.stringify(urls));

    const uploadEndpoint =
      (process.env.NEXT_PUBLIC_UPLOAD_URL || '').trim() || withBasePath('/upload.php');

    const res = await fetch(uploadEndpoint, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json().catch(() => null);
    return Number(data?.deleted || 0);
  } catch {
    return 0;
  }
}
