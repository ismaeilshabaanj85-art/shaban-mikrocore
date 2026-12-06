import React, { useMemo, useState } from 'react';
import {
  Activity,
  Calculator,
  CheckCircle2,
  Gauge,
  Network,
  Radio,
  ShieldAlert,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { AppMode, Language, RouterProfile } from '../../types/mikrocore';
import {
  CalculatorSplitterRatio,
  SPLITTER_INSERTION_LOSS_DB,
  WirelessBandGhz,
  calculateFtthOpticalLoss,
  calculateIpv4Subnet,
  calculateIspContentionCapacity,
  calculateWirelessLinkAndFresnel,
} from '../../engine/ispEngineeringEngine';
import { CodeTerminalBox } from '../CodeTerminalBox';

interface IspCalculatorModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  onSaveToVault?: (name: string, content: string, type: 'rsc' | 'backup') => void;
  readOnly?: boolean;
}

type CalculatorTab = 'ftth_loss' | 'wireless_fresnel' | 'bandwidth' | 'ipv4_cidr';

const SPLITTER_OPTIONS: CalculatorSplitterRatio[] = ['1:2', '1:4', '1:8', '1:16', '1:32', '1:64'];
const WIRELESS_BANDS: WirelessBandGhz[] = [2.4, 5, 60];
const CONTENTION_PRESETS = [4, 6, 8, 10, 12];

export const IspCalculatorModule: React.FC<IspCalculatorModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  onSaveToVault,
  readOnly = false,
}) => {
  const [activeTab, setActiveTab] = useState<CalculatorTab>('ftth_loss');

  // Tab 1: FTTH Optical Loss (dBm)
  const [oltTxDbm, setOltTxDbm] = useState(5);
  const [distanceKm, setDistanceKm] = useState(4.5);
  const [splitterRatio, setSplitterRatio] = useState<CalculatorSplitterRatio>('1:16');
  const [secondarySplitter, setSecondarySplitter] = useState<'none' | CalculatorSplitterRatio>('none');
  const [spliceCount, setSpliceCount] = useState(4);
  const [connectorCount, setConnectorCount] = useState(2);

  // Tab 2: Wireless Link & Fresnel Zone
  const [wirelessDistanceKm, setWirelessDistanceKm] = useState(8.5);
  const [wirelessBand, setWirelessBand] = useState<WirelessBandGhz>(5);

  // Tab 3: ISP Bandwidth & Contention
  const [uplinkMbps, setUplinkMbps] = useState(1000);
  const [packageMbps, setPackageMbps] = useState(12);
  const [contentionRatio, setContentionRatio] = useState(8);

  // Tab 4: IPv4 CIDR / Subnet Calculator
  const [baseIp, setBaseIp] = useState('10.20.0.1');
  const [cidr, setCidr] = useState(24);

  const ftthResult = useMemo(
    () =>
      calculateFtthOpticalLoss({
        oltTxDbm,
        distanceKm,
        splitterRatio,
        secondarySplitterRatio: secondarySplitter,
        spliceCount,
        connectorCount,
      }),
    [oltTxDbm, distanceKm, splitterRatio, secondarySplitter, spliceCount, connectorCount]
  );

  const wirelessResult = useMemo(
    () => calculateWirelessLinkAndFresnel(wirelessDistanceKm, wirelessBand),
    [wirelessDistanceKm, wirelessBand]
  );

  const capacityResult = useMemo(
    () => calculateIspContentionCapacity(uplinkMbps, packageMbps, contentionRatio),
    [uplinkMbps, packageMbps, contentionRatio]
  );

  const subnetResult = useMemo(() => calculateIpv4Subnet(baseIp, cidr), [baseIp, cidr]);

  const tabs: Array<{ id: CalculatorTab; labelAr: string; labelEn: string; icon: React.ReactNode }> = [
    {
      id: 'ftth_loss',
      labelAr: 'فقد الإشارة الضوئية (FTTH dBm)',
      labelEn: 'FTTH Optical Loss (dBm)',
      icon: <Activity className="h-4 w-4" />,
    },
    {
      id: 'wireless_fresnel',
      labelAr: 'روابط الوايرلس ومنطقة فرينل',
      labelEn: 'Wireless Link & Fresnel Zone',
      icon: <Radio className="h-4 w-4" />,
    },
    {
      id: 'bandwidth',
      labelAr: 'سعة النطاق والمشتركين',
      labelEn: 'ISP Bandwidth & Contention',
      icon: <Gauge className="h-4 w-4" />,
    },
    {
      id: 'ipv4_cidr',
      labelAr: 'حاسبة الشبكات IPv4 CIDR',
      labelEn: 'IPv4 CIDR / Subnet Calculator',
      icon: <Network className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="noc-glass rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-500/35 bg-sky-500/12 text-sky-400">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-white">
                {lang === 'ar'
                  ? 'حاسبة هندسة الشبكات والاتصالات المتكاملة'
                  : 'Comprehensive ISP Engineering Calculator'}
              </h1>
              <span className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                FTTH · RF · Capacity · IPv4
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {lang === 'ar'
                ? 'أدوات حساب دقيقة لمهندسي الألياف الضوئية والأبراج اللاسلكية وسعة المشتركين وتوزيع عناوين IP'
                : 'Precision optical power budgeting, RF Fresnel clearance, subscriber contention planning, and IPv4 subnetting'}
            </p>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                  : 'border-slate-800 bg-[#0D1528] text-slate-300 hover:border-slate-700'
              }`}
            >
              {tab.icon}
              <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FTTH Optical Loss (dBm) */}
      {activeTab === 'ftth_loss' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 noc-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-sky-300 flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              <span>{lang === 'ar' ? 'معاملات المسار الضوئي' : 'Optical Path Parameters'}</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'قدرة إرسال OLT Tx (dBm)' : 'OLT Tx Power (dBm)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={oltTxDbm}
                  onChange={(e) => setOltTxDbm(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'طول مسار الكابل (km)' : 'Fiber Distance (km)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'السبليتر الرئيسي (Primary)' : 'Primary Splitter Ratio'}
                </label>
                <select
                  value={splitterRatio}
                  onChange={(e) => setSplitterRatio(e.target.value as CalculatorSplitterRatio)}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                >
                  {SPLITTER_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r} (-{SPLITTER_INSERTION_LOSS_DB[r]} dB)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'سبليتر ثانوي (اختياري)' : 'Secondary Splitter (Optional)'}
                </label>
                <select
                  value={secondarySplitter}
                  onChange={(e) =>
                    setSecondarySplitter(e.target.value as 'none' | CalculatorSplitterRatio)
                  }
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                >
                  <option value="none">{lang === 'ar' ? 'بدون (Single Stage)' : 'None (Single Stage)'}</option>
                  {SPLITTER_OPTIONS.slice(0, 4).map((r) => (
                    <option key={r} value={r}>
                      {r} (-{SPLITTER_INSERTION_LOSS_DB[r]} dB)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'عدد اللحامات (0.1 dB/splice)' : 'Fusion Splices (0.1 dB each)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={spliceCount}
                  onChange={(e) => setSpliceCount(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'عدد الوصلات (0.35 dB/conn)' : 'Connectors (0.35 dB each)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={connectorCount}
                  onChange={(e) => setConnectorCount(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 noc-glass rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-400">
                  {lang === 'ar' ? 'الإشارة المتوقعة عند المشترك (Rx Power)' : 'Expected ONT Rx Power'}
                </p>
                <p
                  dir="ltr"
                  className={`mt-1 font-mono text-3xl font-extrabold tabular-nums ${
                    ftthResult.health === 'optimal'
                      ? 'text-emerald-400'
                      : ftthResult.health === 'warning'
                      ? 'text-amber-300'
                      : 'text-rose-400'
                  }`}
                >
                  {ftthResult.expectedRxDbm} dBm
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                  ftthResult.health === 'optimal'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : ftthResult.health === 'warning'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                }`}
              >
                {ftthResult.health === 'optimal' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                <span>
                  {ftthResult.health === 'optimal'
                    ? lang === 'ar'
                      ? 'إشارة مثالية (-15 إلى -24 dBm)'
                      : 'Optimal Signal (-15 to -24 dBm)'
                    : ftthResult.health === 'warning'
                    ? lang === 'ar'
                      ? 'هامش ضعيف (-25 إلى -27 dBm)'
                      : 'Marginal Power (-25 to -27 dBm)'
                    : lang === 'ar'
                    ? 'خارج النطاق الحرج (LOS Risk)'
                    : 'Critical Optical Budget (LOS Risk)'}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="noc-glass-subtle rounded-xl p-3.5">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'فقد الكابل' : 'Fiber Loss'}
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-white" dir="ltr">
                  -{ftthResult.fiberLossDb} dB
                </p>
              </div>
              <div className="noc-glass-subtle rounded-xl p-3.5">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'فقد السبليتر' : 'Splitter Loss'}
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-white" dir="ltr">
                  -{ftthResult.splitterLossDb} dB
                </p>
              </div>
              <div className="noc-glass-subtle rounded-xl p-3.5">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'اللحام والوصلات' : 'Splices & Conn.'}
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-white" dir="ltr">
                  -{(ftthResult.spliceLossDb + ftthResult.connectorLossDb).toFixed(2)} dB
                </p>
              </div>
              <div className="noc-glass-subtle rounded-xl p-3.5">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'إجمالي الفقد' : 'Total Path Loss'}
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-sky-300" dir="ltr">
                  -{ftthResult.totalLossDb} dB
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Wireless Link & Fresnel Zone */}
      {activeTab === 'wireless_fresnel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 noc-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-sky-300 flex items-center gap-2">
              <Wifi className="h-4 w-4" />
              <span>{lang === 'ar' ? 'بيانات الوصلة اللاسلكية' : 'Wireless Link Geometry'}</span>
            </h2>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'المسافة بين البرجين (km)' : 'Link Distance (km)'}
                </label>
                <input
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={wirelessDistanceKm}
                  onChange={(e) => setWirelessDistanceKm(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'نطاق التردد (Frequency Band)' : 'Frequency Band (GHz)'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {WIRELESS_BANDS.map((band) => (
                    <button
                      key={band}
                      type="button"
                      onClick={() => setWirelessBand(band)}
                      className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold transition cursor-pointer ${
                        wirelessBand === band
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                          : 'border-slate-700 bg-[#060B19] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {band} GHz
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 noc-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-emerald-300">
              {lang === 'ar' ? 'تحليل الفقد الهوائي وارتفاع الخلوص' : 'FSPL & Fresnel Clearance Analysis'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="noc-glass-subtle rounded-xl p-4">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'فقد الفضاء الحر (FSPL)' : 'Free Space Path Loss (FSPL)'}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-sky-300" dir="ltr">
                  {wirelessResult.fsplDb} dB
                </p>
              </div>

              <div className="noc-glass-subtle rounded-xl p-4">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'إجمالي الفقد (شامل الأكسجين لـ 60GHz)' : 'Total Path Loss'}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white" dir="ltr">
                  {wirelessResult.totalPathLossDb} dB
                </p>
                {wirelessResult.oxygenAttenuationDb > 0 && (
                  <p className="mt-1 font-mono text-[11px] text-amber-300" dir="ltr">
                    +{wirelessResult.oxygenAttenuationDb} dB O2 attenuation
                  </p>
                )}
              </div>

              <div className="noc-glass-subtle rounded-xl p-4">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'نصف قطر فرينل الكامل (100%)' : '1st Fresnel Zone Radius (100%)'}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-300" dir="ltr">
                  {wirelessResult.fullFresnelRadiusMeters} m
                </p>
              </div>

              <div className="noc-glass-subtle rounded-xl p-4 border-emerald-500/30">
                <p className="text-[11px] text-emerald-300 font-semibold">
                  {lang === 'ar'
                    ? 'الحد الأدنى لارتفاع الخلوص فوق العوائق (60%)'
                    : 'Minimum 60% Fresnel Clearance'}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-400" dir="ltr">
                  {wirelessResult.minClearanceMeters} m
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ISP Bandwidth & Contention */}
      {activeTab === 'bandwidth' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 noc-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-sky-300">
              {lang === 'ar' ? 'تخطيط سعة خط المصدر' : 'Uplink & Contention Parameters'}
            </h2>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'سعة خط المصدر الرئيسي (Mbps)' : 'Main Uplink Capacity (Mbps)'}
                </label>
                <input
                  type="number"
                  min={10}
                  value={uplinkMbps}
                  onChange={(e) => setUplinkMbps(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'سرعة الباقة المباعة للمشترك (Mbps)' : 'Subscriber Package Speed (Mbps)'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={packageMbps}
                  onChange={(e) => setPackageMbps(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'نسبة المشاركة (Contention Ratio)' : 'Contention Ratio (1:N)'}
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {CONTENTION_PRESETS.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setContentionRatio(ratio)}
                      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold cursor-pointer ${
                        contentionRatio === ratio
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                          : 'border-slate-700 bg-[#060B19] text-slate-300'
                      }`}
                    >
                      1:{ratio}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={contentionRatio}
                  onChange={(e) => setContentionRatio(Number(e.target.value))}
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 noc-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-emerald-300">
              {lang === 'ar' ? 'القدرة الاستيعابية الموصى بها' : 'Recommended Network Capacity'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="noc-glass-subtle rounded-xl p-4">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'أقصى عدد مشتركين مستقر' : 'Optimal Subscribers'}
                </p>
                <p className="mt-1 font-mono text-3xl font-extrabold text-emerald-400" dir="ltr">
                  {capacityResult.optimalSubscribers}
                </p>
              </div>

              <div className="noc-glass-subtle rounded-xl p-4">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'السرعة المضمونة وقت الذروة' : 'Guaranteed Peak / Sub'}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-sky-300" dir="ltr">
                  {capacityResult.guaranteedMbpsPerSub} Mbps
                </p>
              </div>

              <div className="noc-glass-subtle rounded-xl p-4">
                <p className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'احتياطي NOC (15%)' : '15% NOC Headroom'}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-amber-300" dir="ltr">
                  {capacityResult.recommendedHeadroomMbps} Mbps
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: IPv4 CIDR / Subnet Calculator */}
      {activeTab === 'ipv4_cidr' && (
        <div className="space-y-5">
          <div className="noc-glass rounded-2xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                {lang === 'ar' ? 'عنوان الشبكة أو البوابة (Base IPv4)' : 'Base IPv4 Address'}
              </label>
              <input
                type="text"
                value={baseIp}
                onChange={(e) => setBaseIp(e.target.value)}
                dir="ltr"
                placeholder="10.20.0.1"
                className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                {lang === 'ar' ? 'القناع (CIDR Prefix)' : 'CIDR Prefix (/8 - /30)'}
              </label>
              <input
                type="number"
                min={8}
                max={30}
                value={cidr}
                onChange={(e) => setCidr(Number(e.target.value))}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-[#060B19] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div className="md:col-span-4 flex flex-wrap gap-1.5">
              {[24, 23, 22, 21, 20].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCidr(preset)}
                  className={`rounded-lg border px-2.5 py-2 font-mono text-xs font-bold cursor-pointer ${
                    cidr === preset
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-[#060B19] text-slate-300'
                  }`}
                >
                  /{preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="noc-glass-subtle rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">{lang === 'ar' ? 'الشبكة' : 'Network'}</p>
              <p className="mt-1 font-mono text-xs font-bold text-white" dir="ltr">
                {subnetResult.network}/{subnetResult.cidr}
              </p>
            </div>
            <div className="noc-glass-subtle rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">{lang === 'ar' ? 'القناع' : 'Netmask'}</p>
              <p className="mt-1 font-mono text-xs font-bold text-sky-300" dir="ltr">
                {subnetResult.netmask}
              </p>
            </div>
            <div className="noc-glass-subtle rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">{lang === 'ar' ? 'البث' : 'Broadcast'}</p>
              <p className="mt-1 font-mono text-xs font-bold text-white" dir="ltr">
                {subnetResult.broadcast}
              </p>
            </div>
            <div className="noc-glass-subtle rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">{lang === 'ar' ? 'أول مضيف' : 'First Usable'}</p>
              <p className="mt-1 font-mono text-xs font-bold text-emerald-300" dir="ltr">
                {subnetResult.firstUsable}
              </p>
            </div>
            <div className="noc-glass-subtle rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">{lang === 'ar' ? 'آخر مضيف' : 'Last Usable'}</p>
              <p className="mt-1 font-mono text-xs font-bold text-emerald-300" dir="ltr">
                {subnetResult.lastUsable}
              </p>
            </div>
            <div className="noc-glass-subtle rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'الأجهزة المتاحة' : 'Usable Hosts'}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-amber-300" dir="ltr">
                {subnetResult.usableHosts.toLocaleString()}
              </p>
            </div>
          </div>

          <CodeTerminalBox
            title={
              lang === 'ar'
                ? 'سكربت MikroTik IP Pool & DHCP الجاهز'
                : 'Ready-to-Deploy MikroTik IP Pool & DHCP CLI'
            }
            code={subnetResult.mikrotikPoolCli}
            filename={`ipv4_pool_${subnetResult.network}_${subnetResult.cidr}.rsc`}
            lang={lang}
            mode={mode}
            activeRouter={activeRouter}
            tenantUuid={tenantUuid}
            onSaveToVault={readOnly ? undefined : onSaveToVault}
            readOnly={readOnly}
          />
        </div>
      )}
    </div>
  );
};
