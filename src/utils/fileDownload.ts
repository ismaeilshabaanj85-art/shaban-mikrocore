export interface ExportDownloadResult {
  ok: boolean;
  method: 'blob' | 'share' | 'data-uri';
  filename: string;
}

export function isAndroidWebViewOrCapacitor(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    Android?: unknown;
  };
  if (win.Capacitor?.isNativePlatform?.()) return true;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && (/; wv\)/i.test(ua) || Boolean(win.Android));
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Cross-platform file downloader compatible with Desktop/Mobile Web browsers
 * AND native Android Capacitor WebViews.
 */
export async function downloadExportFile(options: {
  filename: string;
  mimeType: string;
  data: Uint8Array | string;
}): Promise<ExportDownloadResult> {
  const { filename, mimeType, data } = options;
  const bytes =
    typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const isNativeAndroid = isAndroidWebViewOrCapacitor();

  // On Android APK / WebView, try Web Share Level 2 first when explicitly supported for File sharing,
  // or fall back to Data URI / Blob anchor download cleanly without using window.open/alert.
  if (isNativeAndroid && typeof navigator !== 'undefined' && typeof File !== 'undefined') {
    try {
      const file = new File([blob], filename, { type: mimeType });
      const navWithShare = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
        share?: (data?: ShareData) => Promise<void>;
      };
      if (navWithShare.canShare?.({ files: [file] }) && navWithShare.share) {
        await navWithShare.share({
          files: [file],
          title: filename,
        });
        return { ok: true, method: 'share', filename };
      }
    } catch (err) {
      // If user dismissed share sheet, fall through to anchor download
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, method: 'share', filename };
      }
    }
  }

  // Standard Blob URL trigger (works across desktop/mobile browsers & modern Chromium WebViews)
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore revoke errors
      }
    }, 4000);

    if (!isNativeAndroid) {
      return { ok: true, method: 'blob', filename };
    }
  }

  // Fallback Data-URI trigger for older Android WebView DownloadListeners where blob: URLs fail
  const base64 = uint8ArrayToBase64(bytes);
  const dataUri = `data:${mimeType};base64,${base64}`;
  const link = document.createElement('a');
  link.href = dataUri;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { ok: true, method: 'data-uri', filename };
}
