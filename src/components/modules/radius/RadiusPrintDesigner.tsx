import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ImagePlus, Printer, QrCode, RotateCcw, Sliders } from 'lucide-react';
import {
  Language,
  RadiusCardDesignConfig,
  RadiusPrintPaperMode,
  RadiusPrintTemplate,
  RadiusVoucher,
} from '../../../types/mikrocore';
import {
  buildHotspotQrLoginUrl,
  createDefaultRadiusCardDesign,
  DetectedHotspotHost,
} from '../../../engine/radiusEngine';

const VoucherQrSvg: React.FC<{ value: string; darkColor?: string; size?: number }> = ({
  value,
  darkColor = '#050A18',
  size = 52,
}) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      margin: 1,
      width: Math.max(64, size * 2),
      color: { dark: darkColor, light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, darkColor, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded bg-white text-slate-800 shrink-0"
      >
        <QrCode className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="QR"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="block rounded bg-white p-0.5 shrink-0 object-contain"
    />
  );
};

interface RadiusPrintDesignerProps {
  lang: Language;
  vouchers: RadiusVoucher[];
  design: RadiusCardDesignConfig;
  onUpdateDesign: (next: RadiusCardDesignConfig) => void;
  autoHotspotHost?: string;
  autoHotspotSource?: DetectedHotspotHost['source'];
  readOnly?: boolean;
}

export const RadiusPrintDesigner: React.FC<RadiusPrintDesignerProps> = ({
  lang,
  vouchers,
  design,
  onUpdateDesign,
  autoHotspotHost,
  autoHotspotSource = 'fallback',
  readOnly = false,
}) => {
  const [maxCards, setMaxCards] = useState<number>(24);
  const [showAdvancedDns, setShowAdvancedDns] = useState(false);
  const [selectedOverlayKey, setSelectedOverlayKey] = useState<
    'creds' | 'speed' | 'validity' | 'price' | 'qr'
  >('creds');

  const templates: Array<{ id: RadiusPrintTemplate; labelAr: string; labelEn: string }> = [
    { id: 'cyber_modern', labelAr: 'سايبر مودرن', labelEn: 'Cyber Modern' },
    { id: 'royal_gold', labelAr: 'الذهبي الملكي', labelEn: 'Royal Gold' },
    { id: 'classic', labelAr: 'كلاسيكي رسمي', labelEn: 'Classic' },
    { id: 'thermal_58mm', labelAr: 'كاشير حراري', labelEn: 'Thermal POS' },
    { id: 'custom_image', labelAr: 'صورة خلفية مخصصة 🖼️', labelEn: 'Custom Image 🖼️' },
  ];

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) {
        onUpdateDesign({
          ...design,
          template: 'custom_image',
          customBgDataUrl: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const updatePos = (axis: 'x' | 'y', val: number) => {
    if (readOnly) return;
    onUpdateDesign({
      ...design,
      positions: {
        ...design.positions,
        [selectedOverlayKey]: {
          ...design.positions[selectedOverlayKey],
          [axis]: Math.max(0, Math.min(88, val)),
        },
      },
    });
  };

  const isThermal = design.paperMode === 'thermal_58' || design.paperMode === 'thermal_80';
  const isCustomDnsOverride =
    Boolean(design.hotspotDns?.trim()) &&
    design.hotspotDns.trim() !== 'login.mikrocore.net' &&
    design.hotspotDns.trim() !== 'hotspot.local';
  const effectiveHotspotHost = isCustomDnsOverride
    ? design.hotspotDns.trim()
    : autoHotspotHost || 'hotspot.local';
  const previewList = vouchers.slice(0, maxCards);

  const renderCard = (v: RadiusVoucher) => {
    const voucherMode = v.voucherMode ?? (v.usernameOnly ? 'pin_only' : 'user_pass');
    const isQrOnly = voucherMode === 'qr_only';
    const isPinOnly = voucherMode === 'pin_only' || v.usernameOnly;
    const qrPayload = buildHotspotQrLoginUrl(effectiveHotspotHost, v.code, v.password);
    const durationText = lang === 'ar' ? v.durationLabelAr : v.durationLabelEn;
    const compact = design.paperMode === 'a4_32';

    if (design.template === 'custom_image') {
      return (
        <div
          key={v.id}
          className="voucher-card-print relative overflow-hidden rounded-xl border border-dashed border-cyan-400/50 bg-[#0B142B] h-40 select-none"
          style={{
            backgroundImage: design.customBgDataUrl
              ? `url(${design.customBgDataUrl})`
              : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            color: design.textColor || '#FFFFFF',
          }}
        >
          {!isQrOnly && (
            <div
              className="absolute font-mono text-xs font-black tracking-wide drop-shadow tabular-nums"
              style={{
                left: `${design.positions.creds.x}%`,
                top: `${design.positions.creds.y}%`,
              }}
              dir="ltr"
            >
              <div>{v.code}</div>
              {!isPinOnly && (
                <div className="text-[10px] opacity-90">PASS: {v.password}</div>
              )}
            </div>
          )}

          <div
            className="absolute font-mono text-[10px] font-bold drop-shadow tabular-nums"
            style={{
              left: `${design.positions.speed.x}%`,
              top: `${design.positions.speed.y}%`,
              color: design.accentColor || '#00E5FF',
            }}
            dir="ltr"
          >
            {v.planName} · {v.speedLabel}
          </div>

          <div
            className="absolute text-[10px] font-bold drop-shadow"
            style={{
              left: `${design.positions.validity.x}%`,
              top: `${design.positions.validity.y}%`,
            }}
          >
            {durationText} · {v.dataQuotaGb > 0 ? `${v.dataQuotaGb}GB` : '∞'}
          </div>

          <div
            className="absolute font-mono text-xs font-black drop-shadow tabular-nums"
            style={{
              left: `${design.positions.price.x}%`,
              top: `${design.positions.price.y}%`,
              color: design.accentColor || '#00E5FF',
            }}
            dir="ltr"
          >
            {v.price} {v.currency}
          </div>

          <div
            className="absolute"
            style={{
              left: isQrOnly ? '36%' : `${design.positions.qr.x}%`,
              top: isQrOnly ? '30%' : `${design.positions.qr.y}%`,
            }}
          >
            <VoucherQrSvg value={qrPayload} size={isQrOnly ? 68 : 46} darkColor="#050A18" />
          </div>
        </div>
      );
    }

    if (design.template === 'thermal_58mm' || isThermal) {
      return (
        <div
          key={v.id}
          className="voucher-card-print rounded-lg border-2 border-dashed border-slate-800 bg-white p-3.5 text-slate-950 text-center font-mono"
        >
          <p className="text-xs font-extrabold uppercase">{design.networkName}</p>
          <p className="text-[10px] text-slate-600">
            {v.planName} · {v.speedLabel}
          </p>
          {isQrOnly ? (
            <div className="my-2.5 border-y border-dashed border-slate-400 py-2.5 flex flex-col items-center gap-1.5">
              <VoucherQrSvg
                value={qrPayload}
                size={design.paperMode === 'thermal_80' ? 104 : 88}
                darkColor="#000000"
              />
              <p className="text-[11px] font-extrabold text-slate-900 font-sans">
                {lang === 'ar' ? 'امسح الكيو آر للاتصال الفوري' : 'Scan QR for Instant Wi-Fi'}
              </p>
            </div>
          ) : (
            <>
              <div className="my-2 border-y border-dashed border-slate-400 py-1.5">
                <p className="text-[10px] uppercase text-slate-500">
                  {isPinOnly ? 'PIN / VOUCHER CODE' : 'USER / PASS'}
                </p>
                <p className="text-base font-black tracking-widest tabular-nums" dir="ltr">
                  {v.code}
                </p>
                {!isPinOnly && (
                  <p className="text-[11px] font-bold tabular-nums" dir="ltr">
                    PASS: {v.password}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-center my-1.5">
                <VoucherQrSvg value={qrPayload} size={60} darkColor="#000000" />
              </div>
            </>
          )}
          <p className="text-[10px] font-bold tabular-nums">
            {durationText} · {v.price} {v.currency}
          </p>
          <p className="text-[9px] text-slate-600" dir="ltr">
            {design.supportPhone}
          </p>
        </div>
      );
    }

    if (design.template === 'royal_gold') {
      return (
        <div
          key={v.id}
          className={`voucher-card-print rounded-2xl border-2 border-dashed border-amber-400/75 bg-gradient-to-br from-[#141109] via-[#1C160A] to-[#0A0805] ${
            compact ? 'p-2.5' : 'p-3.5'
          } text-amber-50 shadow-lg`}
        >
          <div className="flex items-start justify-between gap-2 border-b border-amber-400/25 pb-1.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-amber-300">{design.networkName}</p>
              <p className="text-[10px] text-amber-200/75 truncate">
                {v.planName} · {v.speedLabel}
              </p>
            </div>
            <span className="font-mono text-xs font-black text-amber-300 tabular-nums shrink-0">
              {v.price} {v.currency}
            </span>
          </div>
          {isQrOnly ? (
            <div className="mt-2 flex items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-extrabold text-amber-200">
                  {lang === 'ar' ? 'امسح QR للدخول' : 'Scan QR to Connect'}
                </p>
                <p className="text-[10px] text-amber-200/85 truncate">
                  {durationText} · {v.dataQuotaGb > 0 ? `${v.dataQuotaGb}GB` : '∞'}
                </p>
              </div>
              <VoucherQrSvg value={qrPayload} size={compact ? 58 : 70} darkColor="#141109" />
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-sm font-black tracking-wider text-white truncate tabular-nums" dir="ltr">
                  {v.code}
                </p>
                {!isPinOnly && (
                  <p className="font-mono text-[10px] text-amber-300 truncate tabular-nums" dir="ltr">
                    PASS: {v.password}
                  </p>
                )}
                <p className="mt-1 text-[10px] text-amber-200/85 truncate">
                  {durationText} · {v.dataQuotaGb > 0 ? `${v.dataQuotaGb}GB` : '∞'}
                </p>
              </div>
              <VoucherQrSvg value={qrPayload} size={compact ? 44 : 52} darkColor="#141109" />
            </div>
          )}
          <div className="mt-1.5 border-t border-amber-400/20 pt-1 flex items-center justify-between text-[9px] text-amber-200/70">
            <span>{lang === 'ar' ? 'الدعم' : 'Support'}</span>
            <span className="font-mono" dir="ltr">{design.supportPhone}</span>
          </div>
        </div>
      );
    }

    if (design.template === 'classic') {
      return (
        <div
          key={v.id}
          className={`voucher-card-print rounded-xl border-2 border-dashed border-slate-700 bg-white ${
            compact ? 'p-2.5' : 'p-3.5'
          } text-slate-900 shadow`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
            <span className="truncate text-xs font-extrabold text-slate-900">{design.networkName}</span>
            <span className="font-mono text-xs font-black text-slate-900 shrink-0 tabular-nums">
              {v.price} {v.currency}
            </span>
          </div>
          {isQrOnly ? (
            <div className="mt-2 flex items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[10px] font-semibold text-slate-500 truncate">{v.speedLabel}</p>
                <p className="text-[11px] font-extrabold text-slate-900">
                  {lang === 'ar' ? 'امسح QR للدخول' : 'Scan QR to Login'}
                </p>
                <p className="text-[10px] text-slate-600 truncate">{durationText}</p>
              </div>
              <VoucherQrSvg value={qrPayload} size={compact ? 58 : 70} darkColor="#0f172a" />
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-500 truncate">{v.speedLabel}</p>
                <p className="font-mono text-sm font-black text-slate-950 truncate tabular-nums" dir="ltr">
                  {v.code}
                </p>
                {!isPinOnly && (
                  <p className="font-mono text-[10px] text-slate-700 truncate tabular-nums" dir="ltr">
                    PASS: {v.password}
                  </p>
                )}
                <p className="mt-0.5 text-[10px] text-slate-600 truncate">{durationText}</p>
              </div>
              <VoucherQrSvg value={qrPayload} size={compact ? 44 : 52} darkColor="#0f172a" />
            </div>
          )}
          <div className="mt-1.5 border-t border-slate-200 pt-1 flex items-center justify-between text-[9px] text-slate-500">
            <span>{lang === 'ar' ? 'الدعم' : 'Support'}</span>
            <span className="font-mono" dir="ltr">{design.supportPhone}</span>
          </div>
        </div>
      );
    }

    // cyber_modern
    return (
      <div
        key={v.id}
        className={`voucher-card-print rounded-2xl border border-dashed border-cyan-400/60 bg-gradient-to-br from-[#07142B] via-[#050A18] to-[#061C2C] ${
          compact ? 'p-2.5' : 'p-3.5'
        } text-white shadow-[0_0_20px_rgba(0,229,255,0.12)]`}
      >
        <div className="flex items-start justify-between gap-2 border-b border-cyan-500/25 pb-1.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-cyan-300">{design.networkName}</p>
            <p className="text-[10px] text-emerald-300 font-mono truncate">
              {v.planName} · {v.speedLabel}
            </p>
          </div>
          <span className="font-mono text-xs font-black text-cyan-300 tabular-nums shrink-0">
            {v.price} {v.currency}
          </span>
        </div>
        {isQrOnly ? (
          <div className="mt-2 flex items-center justify-between gap-2.5">
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-extrabold text-cyan-200">
                {lang === 'ar' ? 'امسح QR للدخول الفوري' : 'Scan QR to Login'}
              </p>
              <p className="text-[10px] text-slate-300 truncate">
                {durationText} · {v.dataQuotaGb > 0 ? `${v.dataQuotaGb}GB` : '∞'}
              </p>
            </div>
            <VoucherQrSvg value={qrPayload} size={compact ? 58 : 70} darkColor="#050A18" />
          </div>
        ) : (
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-sm font-black tracking-wider text-white truncate tabular-nums" dir="ltr">
                {v.code}
              </p>
              {!isPinOnly && (
                <p className="font-mono text-[10px] text-cyan-300 truncate tabular-nums" dir="ltr">
                  PASS: {v.password}
                </p>
              )}
              <p className="mt-0.5 text-[10px] text-slate-300 truncate">
                {durationText} · {v.dataQuotaGb > 0 ? `${v.dataQuotaGb}GB` : '∞'}
              </p>
            </div>
            <VoucherQrSvg value={qrPayload} size={compact ? 44 : 52} darkColor="#050A18" />
          </div>
        )}
        <div className="mt-1.5 border-t border-cyan-500/20 pt-1 flex items-center justify-between text-[9px] text-slate-400">
          <span>{lang === 'ar' ? 'الدعم الفني' : 'Support'}</span>
          <span className="font-mono text-cyan-200/90" dir="ltr">{design.supportPhone}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="no-print noc-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar'
                ? 'مصمم البطاقات المخصص واستوديو الطباعة المزدوج (A4 + 58mm/80mm)'
                : 'Custom Card Designer & Dual Print Studio (A4 + 58mm/80mm Thermal)'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {lang === 'ar'
                ? 'اختر من القوالب الجاهزة أو ارفع خلفية خاصة، مع توليد تلقائي لرابط بوابة الهوتسبوت داخل الـ QR.'
                : 'Pick built-in templates or upload a custom card background with automatic Hotspot QR gateway detection.'}
            </p>
          </div>

          <button
            type="button"
            disabled={vouchers.length === 0}
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            <span>
              {design.paperMode === 'thermal_58'
                ? lang === 'ar'
                  ? 'طباعة حراري 58mm 🖨️'
                  : 'Print 58mm Thermal 🖨️'
                : design.paperMode === 'thermal_80'
                ? lang === 'ar'
                  ? 'طباعة حراري 80mm 🖨️'
                  : 'Print 80mm Thermal 🖨️'
                : lang === 'ar'
                ? 'طباعة صفحة A4 مقسمة (PDF) 🖨️'
                : 'Print A4 Cut-Ready Grid (PDF) 🖨️'}
            </span>
          </button>
        </div>

        {!readOnly && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'اسم الشبكة' : 'Network Title'}
            </label>
            <input
              type="text"
              value={design.networkName}
              onChange={(e) => onUpdateDesign({ ...design, networkName: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'رقم الدعم الفني' : 'Support Phone'}
            </label>
            <input
              type="text"
              value={design.supportPhone}
              onChange={(e) => onUpdateDesign({ ...design, supportPhone: e.target.value })}
              dir="ltr"
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              {lang === 'ar' ? 'نوع الورق والطابعة' : 'Paper & Printer Mode'}
            </label>
            <select
              value={design.paperMode}
              onChange={(e) => {
                const pm = e.target.value as RadiusPrintPaperMode;
                setMaxCards(pm === 'a4_32' ? 32 : 24);
                onUpdateDesign({ ...design, paperMode: pm });
              }}
              className="w-full rounded-xl border border-slate-700 bg-[#050A18]/85 px-3 py-2 text-xs text-white"
            >
              <option value="a4_24">
                {lang === 'ar' ? 'صفحة A4 — 24 بطاقة (4×6)' : 'A4 Sheet — 24 Cards (4×6)'}
              </option>
              <option value="a4_32">
                {lang === 'ar' ? 'صفحة A4 — 32 بطاقة (4×8)' : 'A4 Sheet — 32 Cards (4×8)'}
              </option>
              <option value="thermal_80">
                {lang === 'ar' ? 'حراري كاشير 80mm' : 'Thermal Receipt 80mm'}
              </option>
              <option value="thermal_58">
                {lang === 'ar' ? 'حراري بلوتوث 58mm' : 'Bluetooth Thermal 58mm'}
              </option>
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-400">
                {lang === 'ar' ? 'بوابة QR التلقائية' : 'Auto QR Login Host'}
              </span>
              <button
                type="button"
                onClick={() => setShowAdvancedDns((v) => !v)}
                className="text-[10px] font-bold text-cyan-300 hover:underline cursor-pointer"
              >
                {showAdvancedDns
                  ? lang === 'ar'
                    ? 'إخفاء التخصيص'
                    : 'Hide Override'
                  : lang === 'ar'
                  ? 'تخصيص يدوي'
                  : 'Override'}
              </button>
            </div>
            {showAdvancedDns ? (
              <input
                type="text"
                value={isCustomDnsOverride ? design.hotspotDns : effectiveHotspotHost}
                onChange={(e) => onUpdateDesign({ ...design, hotspotDns: e.target.value })}
                placeholder="hotspot.local"
                dir="ltr"
                className="w-full rounded-xl border border-cyan-500/40 bg-[#050A18]/85 px-3 py-2 font-mono text-xs text-white"
              />
            ) : (
              <div
                dir="ltr"
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 font-mono text-xs text-emerald-200"
              >
                <span className="truncate">{effectiveHotspotHost}</span>
                <span className="text-[10px] text-emerald-300 shrink-0 font-sans">
                  {isCustomDnsOverride || autoHotspotSource === 'custom'
                    ? lang === 'ar'
                      ? 'مخصص'
                      : 'Custom'
                    : lang === 'ar'
                    ? 'تلقائي'
                    : 'Auto'}
                </span>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Template Selector + Custom Background Upload */}
        {!readOnly && (
        <>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onUpdateDesign({ ...design, template: tpl.id })}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  design.template === tpl.id
                    ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-700 bg-[#050A18]/75 text-slate-300 hover:text-white'
                }`}
              >
                {lang === 'ar' ? tpl.labelAr : tpl.labelEn}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer">
            <ImagePlus className="h-4 w-4" />
            <span>
              {lang === 'ar' ? 'رفع صورة خلفية تصميم مخصصة' : 'Upload Custom Card Background'}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleUploadBg}
              className="hidden"
            />
          </label>
        </div>

        {/* Live Overlay Positioning Controls when Custom Image is active */}
        {design.template === 'custom_image' && (
          <div className="rounded-xl border border-indigo-500/30 bg-[#050A18]/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'ضبط مواضع العناصر فوق صورة التصميم المخصصة'
                    : 'Live Overlay Positioning on Custom Image'}
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  onUpdateDesign({
                    ...createDefaultRadiusCardDesign(design.networkName, design.supportPhone),
                    template: 'custom_image',
                    customBgDataUrl: design.customBgDataUrl,
                  })
                }
                className="flex items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{lang === 'ar' ? 'استعادة المواضع' : 'Reset Positions'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  {lang === 'ar' ? 'العنصر المراد تحريكه' : 'Overlay Layer'}
                </label>
                <select
                  value={selectedOverlayKey}
                  onChange={(e) =>
                    setSelectedOverlayKey(
                      e.target.value as 'creds' | 'speed' | 'validity' | 'price' | 'qr'
                    )
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0B142B] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="creds">{lang === 'ar' ? 'اسم المستخدم / الكود' : 'Username / Code'}</option>
                  <option value="speed">{lang === 'ar' ? 'الباقة والسرعة' : 'Profile & Speed'}</option>
                  <option value="validity">{lang === 'ar' ? 'الصلاحية والكوتا' : 'Validity & Quota'}</option>
                  <option value="price">{lang === 'ar' ? 'السعر' : 'Price'}</option>
                  <option value="qr">{lang === 'ar' ? 'رمز QR' : 'QR Code'}</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  X ({design.positions[selectedOverlayKey].x}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={85}
                  value={design.positions[selectedOverlayKey].x}
                  onChange={(e) => updatePos('x', Number(e.target.value))}
                  className="w-full accent-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Y ({design.positions[selectedOverlayKey].y}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={85}
                  value={design.positions[selectedOverlayKey].y}
                  onChange={(e) => updatePos('y', Number(e.target.value))}
                  className="w-full accent-indigo-400"
                />
              </div>

              <div className="flex items-center gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    {lang === 'ar' ? 'لون النص' : 'Text'}
                  </label>
                  <input
                    type="color"
                    value={design.textColor}
                    onChange={(e) => onUpdateDesign({ ...design, textColor: e.target.value })}
                    className="h-8 w-12 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    {lang === 'ar' ? 'لون التمييز' : 'Accent'}
                  </label>
                  <input
                    type="color"
                    value={design.accentColor}
                    onChange={(e) => onUpdateDesign({ ...design, accentColor: e.target.value })}
                    className="h-8 w-12 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
        </>
        )}
      </div>

      {/* Printable Preview Container */}
      {vouchers.length === 0 ? (
        <div className="noc-glass rounded-2xl p-10 text-center text-xs text-slate-400">
          {lang === 'ar'
            ? 'لا توجد بطاقات بعد. قم بتوليد دفعة من تبويب التوليد لعرضها وطباعتها هنا.'
            : 'No vouchers yet. Generate a batch first to preview and print here.'}
        </div>
      ) : (
        <div
          className={`print-only-container ${
            design.paperMode === 'thermal_58'
              ? 'thermal-58-print mx-auto max-w-[230px] space-y-3'
              : design.paperMode === 'thermal_80'
              ? 'thermal-80-print mx-auto max-w-[310px] space-y-3'
              : `a4-print-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${
                  design.paperMode === 'a4_32' ? 'gap-2.5' : 'gap-3.5'
                }`
          }`}
        >
          {previewList.map(renderCard)}
        </div>
      )}
    </div>
  );
};
