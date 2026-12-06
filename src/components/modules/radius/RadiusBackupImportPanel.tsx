import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Loader2,
  Upload,
  Zap,
} from 'lucide-react';
import {
  Language,
  RadiusBackupCardRow,
  RadiusCloudCardRecord,
  RadiusPlan,
  RadiusPppoeSubscriber,
  RadiusSubBranch,
  RadiusVoucher,
} from '../../../types/mikrocore';
import {
  buildRadiusExportRows,
  normalizeImportedCardRows,
  parseDmaDelimitedText,
  serializeRadiusDmaCsv,
} from '../../../engine/radiusEngine';
import {
  RoutedImportBatch,
  RoutedImportRowTarget,
  routeImportedCardsToBranches,
} from '../../../engine/branchEngine';
import { cloudBatchPatchRadiusCards } from '../../../utils/firebaseCloud';
import { downloadExportFile } from '../../../utils/fileDownload';

interface RadiusBackupImportPanelProps {
  lang: Language;
  tenantUuid: string;
  branchContext?: { parentTenantUuid: string; branchId: string };
  isMasterReseller?: boolean;
  branches?: RadiusSubBranch[];
  selectedBranchFilter?: 'all' | string;
  plans: RadiusPlan[];
  vouchers: RadiusVoucher[];
  subscribers: RadiusPppoeSubscriber[];
  cards?: Record<string, RadiusCloudCardRecord>;
  onImportedCards: (params: {
    vouchers: RadiusVoucher[];
    cardsMap: Record<string, RadiusCloudCardRecord>;
    autoCreatedPlans?: RadiusPlan[];
  }) => void;
  onImportedRoutedCards?: (routed: RoutedImportBatch) => void;
  onAutoCreatedPlans?: (plans: RadiusPlan[]) => void;
  readOnly?: boolean;
}

type ImportModeTab = 'dma' | 'excel';

export const RadiusBackupImportPanel: React.FC<RadiusBackupImportPanelProps> = ({
  lang,
  tenantUuid,
  branchContext,
  isMasterReseller = false,
  branches = [],
  selectedBranchFilter = 'all',
  plans,
  vouchers,
  subscribers,
  cards,
  onImportedCards,
  onImportedRoutedCards,
  onAutoCreatedPlans,
  readOnly = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [importTab, setImportTab] = useState<ImportModeTab>('dma');
  const [overridePlanId, setOverridePlanId] = useState<string>('');
  const [targetBranchRoute, setTargetBranchRoute] = useState<'main' | string>(() =>
    selectedBranchFilter && selectedBranchFilter !== 'all' ? selectedBranchFilter : 'main'
  );
  const [dmaRawText, setDmaRawText] = useState<string>('');
  const [excelRawRows, setExcelRawRows] = useState<Record<string, unknown>[]>([]);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [busyExport, setBusyExport] = useState<'xlsx' | 'csv' | null>(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const dmaFileInputRef = useRef<HTMLInputElement | null>(null);
  const excelFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTargetBranchRoute(
      selectedBranchFilter && selectedBranchFilter !== 'all' ? selectedBranchFilter : 'main'
    );
  }, [selectedBranchFilter]);

  const exportRows = useMemo(
    () => buildRadiusExportRows({ vouchers, subscribers, cards }),
    [vouchers, subscribers, cards]
  );

  const activeRawRows = useMemo<Record<string, unknown>[]>(
    () => (importTab === 'dma' ? parseDmaDelimitedText(dmaRawText) : excelRawRows),
    [importTab, dmaRawText, excelRawRows]
  );

  const parsedImport = useMemo(() => {
    if (activeRawRows.length === 0) {
      return {
        rows: [] as RadiusBackupCardRow[],
        vouchers: [] as RadiusVoucher[],
        cardsMap: {} as Record<string, RadiusCloudCardRecord>,
        autoCreatedPlans: [] as RadiusPlan[],
        skippedCount: 0,
      };
    }
    return normalizeImportedCardRows({
      rawRows: activeRawRows,
      plans,
      overridePlanId: overridePlanId || undefined,
    });
  }, [activeRawRows, plans, overridePlanId]);

  const routedImport = useMemo(() => {
    if (!isMasterReseller || parsedImport.rows.length === 0) return null;
    return routeImportedCardsToBranches({
      rawRows: activeRawRows,
      normalized: parsedImport,
      branches,
      selectedTargetBranchId: targetBranchRoute,
      mainLabel: lang === 'ar' ? 'الشبكة الرئيسية' : 'Master Root',
    });
  }, [isMasterReseller, activeRawRows, parsedImport, branches, targetBranchRoute, lang]);

  const routedTargetByUsername = useMemo(() => {
    const map = new Map<string, RoutedImportRowTarget>();
    if (!routedImport) return map;
    for (const item of routedImport.rowTargets) {
      map.set(item.username.trim().toLowerCase(), item);
    }
    return map;
  }, [routedImport]);

  const showTempNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
  };

  const handleExportExcel = async () => {
    setBusyExport('xlsx');
    try {
      const XLSX = await import('xlsx');
      const sheetRows = exportRows.map((r) => ({
        username: r.username,
        password: r.password,
        package: r.package,
        service: r.service,
        status: r.status,
        remaining_time_seconds: r.remaining_time_seconds,
        remaining_data_bytes: r.remaining_data_bytes,
        expiration_date: r.expiration_date,
        created_at: r.created_at,
      }));
      const worksheet = XLSX.utils.json_to_sheet(sheetRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'RADIUS_Cards');
      const arrayBuffer = XLSX.write(workbook, {
        bookType: 'xlsx',
        type: 'array',
      }) as ArrayBuffer;
      const uint8 = new Uint8Array(arrayBuffer);
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `Shaban_RADIUS_Backup_${stamp}.xlsx`;

      const dl = await downloadExportFile({
        filename,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: uint8,
      });

      if (dl.ok) {
        showTempNotice(
          'ok',
          lang === 'ar'
            ? `تم تصدير ${exportRows.length} بطاقة ومشترك إلى Excel (${filename}) ✅`
            : `Exported ${exportRows.length} cards/users to Excel (${filename}) ✅`
        );
      }
    } catch (err) {
      showTempNotice(
        'err',
        err instanceof Error ? err.message : 'Excel export failed'
      );
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportDmaCsv = async () => {
    setBusyExport('csv');
    try {
      const csvText = serializeRadiusDmaCsv(exportRows);
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `Shaban_RADIUS_DMA_${stamp}.csv`;

      const dl = await downloadExportFile({
        filename,
        mimeType: 'text/csv;charset=utf-8',
        data: csvText,
      });

      if (dl.ok) {
        showTempNotice(
          'ok',
          lang === 'ar'
            ? `تم تصدير ${exportRows.length} بطاقة بصيغة DMA (${filename}) ✅`
            : `Exported ${exportRows.length} cards in DMA CSV format (${filename}) ✅`
        );
      }
    } catch (err) {
      showTempNotice(
        'err',
        err instanceof Error ? err.message : 'DMA CSV export failed'
      );
    } finally {
      setBusyExport(null);
    }
  };

  const handleSelectDmaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setDmaRawText(text);
      setSelectedFileName(file.name);
      setImportTab('dma');
      setExpanded(true);
      setNotice(null);
    } catch {
      showTempNotice(
        'err',
        lang === 'ar' ? 'تعذر قراءة ملف DMA النصي.' : 'Failed to read DMA text/CSV file.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import('xlsx');
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        showTempNotice(
          'err',
          lang === 'ar' ? 'ملف Excel فارغ لا يحتوي أوراق بيانات.' : 'Excel workbook has no sheets.'
        );
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });
      setExcelRawRows(rows);
      setSelectedFileName(file.name);
      setImportTab('excel');
      setExpanded(true);
      setNotice(null);
    } catch {
      showTempNotice(
        'err',
        lang === 'ar'
          ? 'تعذر تحليل ملف Excel. تأكد أنه بصيغة .xlsx أو .xls صالحة.'
          : 'Failed to parse Excel workbook (.xlsx / .xls).'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCommitBulkImport = async () => {
    if (readOnly || parsedImport.rows.length === 0) return;
    setImporting(true);
    try {
      if (isMasterReseller && routedImport && onImportedRoutedCards) {
        const patchPromises: Array<Promise<{ ok: boolean; elapsedMs: number; error?: string }>> = [];
        if (routedImport.main.vouchers.length > 0) {
          patchPromises.push(
            cloudBatchPatchRadiusCards(tenantUuid, routedImport.main.cardsMap, 4000)
          );
        }
        for (const bucket of Object.values(routedImport.byBranch)) {
          if (bucket.vouchers.length === 0) continue;
          patchPromises.push(
            cloudBatchPatchRadiusCards(tenantUuid, bucket.cardsMap, 4000, {
              parentTenantUuid: tenantUuid,
              branchId: bucket.branchId,
            })
          );
        }

        const results = await Promise.all(patchPromises);
        onImportedRoutedCards(routedImport);
        if (parsedImport.autoCreatedPlans.length > 0) {
          onAutoCreatedPlans?.(parsedImport.autoCreatedPlans);
        }

        const allOk = results.every((r) => r.ok);
        const maxElapsedMs = results.reduce((acc, r) => Math.max(acc, r.elapsedMs), 100);
        const secLabel = (maxElapsedMs / 1000).toFixed(2);

        const breakdownParts: string[] = [];
        for (const bucket of Object.values(routedImport.byBranch)) {
          breakdownParts.push(`${bucket.branchName}: ${bucket.vouchers.length}`);
        }
        if (routedImport.main.vouchers.length > 0) {
          breakdownParts.push(
            `${lang === 'ar' ? 'الشبكة الرئيسية' : 'Master Root'}: ${routedImport.main.vouchers.length}`
          );
        }
        const summarySuffix = breakdownParts.length > 0 ? ` (${breakdownParts.join(' · ')})` : '';

        if (allOk) {
          showTempNotice(
            'ok',
            lang === 'ar'
              ? `تم استيراد ${parsedImport.rows.length.toLocaleString()} بطاقة${summarySuffix} وحفظها ذرياً في السحابة خلال ${secLabel} ثانية ✅`
              : `Imported ${parsedImport.rows.length.toLocaleString()} cards${summarySuffix} via atomic PATCH in ${secLabel}s ✅`
          );
        } else {
          const firstErr = results.find((r) => !r.ok)?.error || 'Network error';
          showTempNotice(
            'err',
            lang === 'ar'
              ? `تم تحديث البطاقات محلياً (${parsedImport.rows.length}) ولكن تعذر المزامنة السحابية: ${firstErr}`
              : `Updated locally (${parsedImport.rows.length}), cloud PATCH failed: ${firstErr}`
          );
        }
        return;
      }

      const patchRes = await cloudBatchPatchRadiusCards(
        tenantUuid,
        parsedImport.cardsMap,
        4000,
        branchContext
      );
      onImportedCards({
        vouchers: parsedImport.vouchers,
        cardsMap: parsedImport.cardsMap,
        autoCreatedPlans: parsedImport.autoCreatedPlans,
      });

      const secLabel = (Math.max(100, patchRes.elapsedMs) / 1000).toFixed(2);
      if (patchRes.ok) {
        showTempNotice(
          'ok',
          lang === 'ar'
            ? `تم استيراد ${parsedImport.rows.length.toLocaleString()} بطاقة وحفظها ذرياً في السحابة خلال ${secLabel} ثانية وتفعيلها على خادم الراديوس ✅`
            : `Imported ${parsedImport.rows.length.toLocaleString()} cards via atomic PATCH in ${secLabel}s — active on RADIUS server ✅`
        );
      } else {
        showTempNotice(
          'err',
          lang === 'ar'
            ? `تم تحديث البطاقات محلياً (${parsedImport.rows.length}) ولكن تعذر المزامنة السحابية: ${patchRes.error || 'خطأ شبكة'}`
            : `Updated locally (${parsedImport.rows.length}), cloud PATCH failed: ${patchRes.error || 'Network error'}`
        );
      }
    } finally {
      setImporting(false);
    }
  };

  const handleOpenImportTab = (tab: ImportModeTab) => {
    if (readOnly) return;
    if (expanded && importTab === tab) {
      setExpanded(false);
      return;
    }
    setImportTab(tab);
    setExpanded(true);
  };

  return (
    <section
      aria-label={
        lang === 'ar'
          ? 'النسخ الاحتياطي ونقل البيانات (تصدير / استيراد)'
          : 'RADIUS Backup & Data Migration (Export / Import)'
      }
      className="noc-glass no-print rounded-2xl border border-cyan-500/25 p-4 space-y-4"
    >
      {/* Top Action Header Bar */}
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-cyan-300">
              <Database className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-white flex flex-wrap items-center gap-2">
                <span>
                  {lang === 'ar'
                    ? 'النسخ الاحتياطي ونقل البيانات (تصدير / استيراد)'
                    : 'Backup & Data Migration (Export / Import)'}
                </span>
                <span
                  className="whitespace-nowrap rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-200 tabular-nums"
                  dir="ltr"
                >
                  {exportRows.length.toLocaleString()} {lang === 'ar' ? 'بطاقة/مشترك' : 'records'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'تصدير كامل بصيغة Excel و DMA، أو استيراد آلاف البطاقات فورياً إلى خادم الراديوس'
                  : 'Full Excel & DMA backup export, plus instant atomic PATCH bulk import to Cloud RADIUS'}
              </p>
            </div>
          </div>

          {!readOnly && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse import panel' : 'Expand import panel'}
            className="shrink-0 rounded-xl border border-slate-700 bg-[#050A18]/80 p-2 text-slate-300 hover:text-white cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={busyExport !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition cursor-pointer"
          >
            {busyExport === 'xlsx' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            <span>
              {lang === 'ar'
                ? 'تصدير نسخة احتياطية Excel (.xlsx) 📊'
                : 'Export Excel Backup (.xlsx) 📊'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportDmaCsv}
            disabled={busyExport !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition cursor-pointer"
          >
            {busyExport === 'csv' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {lang === 'ar'
                ? 'تصدير بصيغة DMA (.csv) 📄'
                : 'Export DMA Format (.csv) 📄'}
            </span>
          </button>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => handleOpenImportTab('dma')}
                aria-expanded={expanded && importTab === 'dma'}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  expanded && importTab === 'dma'
                    ? 'border-indigo-400 bg-indigo-400 text-slate-950'
                    : 'border-indigo-500/35 bg-[#0B142B] text-indigo-200 hover:border-indigo-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'استيراد بصيغة DMA (.csv / .txt)'
                    : 'Import DMA (.csv / .txt)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenImportTab('excel')}
                aria-expanded={expanded && importTab === 'excel'}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  expanded && importTab === 'excel'
                    ? 'border-indigo-400 bg-indigo-400 text-slate-950'
                    : 'border-indigo-500/35 bg-[#0B142B] text-indigo-200 hover:border-indigo-400'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'استيراد من ملف Excel (.xlsx / .xls)'
                    : 'Import Excel (.xlsx / .xls)'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            notice.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Expanded Bulk Import Workspace */}
      {!readOnly && expanded && (
        <div className="rounded-2xl border border-indigo-500/25 bg-[#050A18]/70 p-4 space-y-4">
          {/* Active Mode Summary + Package & Branch Routing */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-cyan-300">
              {importTab === 'dma'
                ? lang === 'ar'
                  ? 'استيراد بصيغة DMA (.csv / .txt) — لصق أو رفع ملف'
                  : 'DMA Import Mode (.csv / .txt)'
                : lang === 'ar'
                ? 'استيراد من ملف Excel (.xlsx / .xls)'
                : 'Excel Workbook Import Mode (.xlsx / .xls)'}
            </span>

            <div className="flex flex-wrap items-center gap-3">
              {isMasterReseller && (
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="radius-import-target-branch"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-200"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>
                      {lang === 'ar' ? 'توجيه الاستيراد إلى:' : 'Route Import To:'}
                    </span>
                  </label>
                  <select
                    id="radius-import-target-branch"
                    data-testid="import-target-branch-select"
                    value={targetBranchRoute}
                    onChange={(e) => setTargetBranchRoute(e.target.value)}
                    className="rounded-xl border border-indigo-400/40 bg-[#0B142B] px-3 py-1.5 text-xs font-bold text-cyan-200 outline-none focus:border-cyan-400"
                  >
                    <option value="main">
                      {lang === 'ar'
                        ? 'الرئيسي / الكل (الشبكة الرئيسية)'
                        : 'Main / All (Master Root)'}
                    </option>
                    {branches.map((b) => (
                      <option key={b.branchId} value={b.branchId}>
                        {b.branchName} (@{b.username})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="radius-import-pkg-map"
                  className="text-[11px] font-semibold text-slate-300"
                >
                  {lang === 'ar' ? 'تعيين الباقة:' : 'Package Mapping:'}
                </label>
                <select
                  id="radius-import-pkg-map"
                  value={overridePlanId}
                  onChange={(e) => setOverridePlanId(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-[#0B142B] px-3 py-1.5 text-xs text-white"
                >
                  <option value="">
                    {lang === 'ar'
                      ? 'مطابقة تلقائية (الاحتفاظ بباقة الملف)'
                      : 'Auto-match package from file'}
                  </option>
                  {plans.map((p, idx) => (
                    <option key={`${p.id}_${idx}`} value={p.id}>
                      {p.name} ({p.downloadMbps}M/{p.uploadMbps}M)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {importTab === 'dma' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-300">
                  {lang === 'ar'
                    ? 'ارفع ملف DMA (.csv / .txt) أو الصق بيانات البطاقات مباشرة (يدعم الفواصل والجدولة والأعمدة القياسية):'
                    : 'Upload DMA (.csv / .txt) file or paste card rows directly:'}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={dmaFileInputRef}
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    onChange={handleSelectDmaFile}
                    className="hidden"
                    aria-label={
                      lang === 'ar'
                        ? 'اختيار ملف DMA (.csv / .txt)'
                        : 'Select DMA CSV/TXT file'
                    }
                  />
                  <button
                    type="button"
                    onClick={() => dmaFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ar' ? 'اختيار ملف DMA (.csv / .txt)' : 'Choose DMA File'}
                    </span>
                  </button>
                </div>
              </div>

              <textarea
                aria-label={
                  lang === 'ar'
                    ? 'بيانات بطاقات DMA'
                    : 'DMA Card Data'
                }
                rows={4}
                value={dmaRawText}
                onChange={(e) => setDmaRawText(e.target.value)}
                dir="ltr"
                placeholder={`username,password,package,remaining_time_seconds,remaining_data_bytes,expiration_date\nDMA-1001,9911,Gold-8M,604800,37580963840,2027-01-15`}
                className="w-full rounded-xl border border-slate-700 bg-[#0B142B]/80 p-3 font-mono text-xs text-cyan-100 placeholder:text-slate-500 outline-none focus:border-cyan-400"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-indigo-400/40 bg-[#0B142B]/60 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-start">
                <p className="text-xs font-bold text-white">
                  {lang === 'ar'
                    ? 'اختر ملف Excel (.xlsx أو .xls) المصدر من أي نظام راديوس'
                    : 'Select Excel (.xlsx / .xls) workbook from any RADIUS system'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {selectedFileName
                    ? `${lang === 'ar' ? 'الملف المحدد:' : 'Selected:'} ${selectedFileName}`
                    : lang === 'ar'
                    ? 'يتعرف تلقائياً على أعمدة username, password, package, remaining_time_seconds, remaining_data_bytes, expiration_date'
                    : 'Auto-detects username, password, package, time, data quota & expiration columns'}
                </p>
              </div>
              <div>
                <input
                  ref={excelFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={handleSelectExcelFile}
                  className="hidden"
                  aria-label={
                    lang === 'ar'
                      ? 'اختيار ملف Excel (.xlsx / .xls)'
                      : 'Select Excel (.xlsx / .xls) file'
                  }
                />
                <button
                  type="button"
                  onClick={() => excelFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>
                    {lang === 'ar'
                      ? 'رفع ملف Excel (.xlsx / .xls)'
                      : 'Upload Excel (.xlsx / .xls)'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Parsed Preview & Atomic Commit Bar */}
          {(selectedFileName || activeRawRows.length > 0 || dmaRawText.trim().length > 0) && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-[#0B142B]/80 p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`rounded-lg border px-2.5 py-1 font-bold tabular-nums ${
                      parsedImport.rows.length > 0
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                        : 'border-amber-500/35 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {parsedImport.rows.length > 0
                      ? lang === 'ar'
                        ? `جاهز للاستيراد: ${parsedImport.rows.length.toLocaleString()} بطاقة`
                        : `Ready to import: ${parsedImport.rows.length.toLocaleString()} cards`
                      : lang === 'ar'
                      ? 'لم يتم العثور على بطاقات صالحة في البيانات المرفوعة'
                      : 'No valid card rows detected in uploaded data'}
                  </span>
                  {parsedImport.autoCreatedPlans.length > 0 && (
                    <span className="rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold text-indigo-200 tabular-nums">
                      {lang === 'ar'
                        ? `إنشاء ${parsedImport.autoCreatedPlans.length} باقة تلقائياً`
                        : `Auto-creating ${parsedImport.autoCreatedPlans.length} profile(s)`}
                    </span>
                  )}
                  {isMasterReseller && routedImport && (
                    <span
                      data-testid="import-routing-summary"
                      className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200"
                    >
                      <GitBranch className="h-3 w-3 text-cyan-400 shrink-0" />
                      <span>
                        {[
                          ...Object.values(routedImport.byBranch).map(
                            (b) => `${b.branchName}: ${b.vouchers.length}`
                          ),
                          ...(routedImport.main.vouchers.length > 0
                            ? [
                                `${lang === 'ar' ? 'الشبكة الرئيسية' : 'Master Root'}: ${routedImport.main.vouchers.length}`,
                              ]
                            : []),
                        ].join(' · ')}
                      </span>
                      {routedImport.autoMatchedCount > 0 && (
                        <span className="rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                          {lang === 'ar'
                            ? `توجيه تلقائي: ${routedImport.autoMatchedCount}`
                            : `Auto-matched: ${routedImport.autoMatchedCount}`}
                        </span>
                      )}
                    </span>
                  )}
                  {parsedImport.skippedCount > 0 && (
                    <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300 tabular-nums">
                      {lang === 'ar'
                        ? `تم تخطي ${parsedImport.skippedCount} صف مكرر/فارغ`
                        : `Skipped ${parsedImport.skippedCount} duplicate/empty`}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCommitBulkImport}
                  disabled={importing || parsedImport.rows.length === 0}
                  data-testid="commit-bulk-import-btn"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.28)] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {importing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Zap className="h-4 w-4" />
                  )}
                  <span>
                    {lang === 'ar'
                      ? `استيراد وحفظ فوري (${parsedImport.rows.length.toLocaleString()} بطاقة) ⚡`
                      : `Atomic Bulk Import (${parsedImport.rows.length.toLocaleString()} cards) ⚡`}
                  </span>
                </button>
              </div>

              {/* Compact Preview of First 5 Cards */}
              {parsedImport.rows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-start text-[11px]">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2 text-start">username</th>
                        <th className="px-3 py-2 text-start">password</th>
                        <th className="px-3 py-2 text-start">package</th>
                        {isMasterReseller && (
                          <th className="px-3 py-2 text-start">
                            {lang === 'ar' ? 'الفرع / التوجيه' : 'branch'}
                          </th>
                        )}
                        <th className="px-3 py-2 text-start">status</th>
                        <th className="px-3 py-2 text-start">time (s)</th>
                        <th className="px-3 py-2 text-start">data (bytes)</th>
                        <th className="px-3 py-2 text-start">expiration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono" dir="ltr">
                      {parsedImport.rows.slice(0, 5).map((r) => {
                        const targetInfo = isMasterReseller
                          ? routedTargetByUsername.get(r.username.trim().toLowerCase())
                          : undefined;
                        return (
                          <tr key={r.username} className="bg-[#0B142B]/50 text-slate-200">
                            <td className="px-3 py-1.5 font-bold text-cyan-300">{r.username}</td>
                            <td className="px-3 py-1.5">{r.password}</td>
                            <td className="px-3 py-1.5 text-indigo-300">{r.package}</td>
                            {isMasterReseller && (
                              <td className="px-3 py-1.5 font-sans">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                    targetInfo && targetInfo.branchId !== 'main'
                                      ? 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                                      : 'border-slate-700 bg-slate-900/70 text-slate-300'
                                  }`}
                                >
                                  <span>{targetInfo?.branchName || '—'}</span>
                                  {targetInfo?.matchedByRow && (
                                    <span className="text-[9px] text-emerald-300">Auto</span>
                                  )}
                                </span>
                              </td>
                            )}
                            <td className="px-3 py-1.5">{r.status}</td>
                            <td className="px-3 py-1.5 tabular-nums">{r.remaining_time_seconds}</td>
                            <td className="px-3 py-1.5 tabular-nums">{r.remaining_data_bytes}</td>
                            <td className="px-3 py-1.5 text-slate-400">{r.expiration_date || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
