import React, { useMemo, useState } from 'react';
import { Calculator, Coins, Network, Wifi } from 'lucide-react';
import { AppMode, Language, RouterProfile } from '../../types/mikrocore';
import { CodeTerminalBox } from '../CodeTerminalBox';

interface NetworkCalculatorModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  onSaveToVault?: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

function ipToInt(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

function intToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

export const NetworkCalculatorModule: React.FC<NetworkCalculatorModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  onSaveToVault,
}) => {
  const isAr = lang === 'ar';
  const [ipInput, setIpInput] = useState('10.20.0.1');
  const [cidr, setCidr] = useState(22);

  // Bandwidth Contention Planner
  const [subscribers, setSubscribers] = useState(120);
  const [planMbps, setPlanMbps] = useState(8);
  const [contentionRatio, setContentionRatio] = useState(8);

  // Multi-Currency Profit Calculator
  const [cardsCount, setCardsCount] = useState(500);
  const [cardPriceUsd, setCardPriceUsd] = useState(1.25);
  const [commissionPct, setCommissionPct] = useState(12);
  const [sypRate, setSypRate] = useState(14500);
  const [tryRate, setTryRate] = useState(34);

  const subnet = useMemo(() => {
    const ipInt = ipToInt(ipInput) ?? ipToInt('10.20.0.1')!;
    const mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
    const network = (ipInt & mask) >>> 0;
    const broadcast = (network | (~mask >>> 0)) >>> 0;
    const totalAddresses = 2 ** (32 - cidr);
    const usableHosts = cidr >= 31 ? totalAddresses : Math.max(0, totalAddresses - 2);
    const firstUsable = cidr >= 31 ? network : (network + 1) >>> 0;
    const lastUsable = cidr >= 31 ? broadcast : (broadcast - 1) >>> 0;
    const poolStart = cidr >= 30 ? firstUsable : (network + 10) >>> 0;
    return {
      network: intToIp(network),
      broadcast: intToIp(broadcast),
      netmask: intToIp(mask),
      firstUsable: intToIp(firstUsable),
      lastUsable: intToIp(lastUsable),
      poolStart: intToIp(Math.min(poolStart, lastUsable)),
      usableHosts,
    };
  }, [ipInput, cidr]);

  const bwEstimate = useMemo(() => {
    const peakRequiredMbps = Math.round((subscribers * planMbps) / Math.max(1, contentionRatio));
    const recommendedStarlinkLines = Math.max(1, Math.ceil(peakRequiredMbps / 180));
    return { peakRequiredMbps, recommendedStarlinkLines };
  }, [subscribers, planMbps, contentionRatio]);

  const financeEstimate = useMemo(() => {
    const grossUsd = Number((cardsCount * cardPriceUsd).toFixed(2));
    const commissionUsd = Number(((grossUsd * commissionPct) / 100).toFixed(2));
    const netUsd = Number((grossUsd - commissionUsd).toFixed(2));
    return {
      grossUsd,
      commissionUsd,
      netUsd,
      netSyp: Math.round(netUsd * sypRate),
      netTry: Math.round(netUsd * tryRate),
    };
  }, [cardsCount, cardPriceUsd, commissionPct, sypRate, tryRate]);

  const mikrotikPoolCli = [
    `/ip pool add name=pool-subnet-${cidr} ranges=${subnet.poolStart}-${subnet.lastUsable}`,
    `/ip address add address=${subnet.firstUsable}/${cidr} interface=bridge-lan`,
    `/ip dhcp-server network add address=${subnet.network}/${cidr} gateway=${subnet.firstUsable} dns-server=1.1.1.1,8.8.8.8`,
  ].join('\n');

  return (
    <div className="space-y-5">
      <div className="noc-glass rounded-2xl p-5">
        <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
          <Calculator className="h-5 w-5 text-cyan-400" />
          <span>{isAr ? 'حاسبة الشبكات والربحية الهندسية' : 'NOC Subnet, Bandwidth & Profit Calculator'}</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          {isAr
            ? 'حاسبة CIDR/IP Pool لمايكروتك، تخطيط سعة خطوط المشتركين (Contention Ratio)، وحاسبة أرباح الكروت متعددة العملات'
            : 'MikroTik CIDR IP Pool planner, WISP contention capacity estimator, and multi-currency voucher profit calculator'}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* IPv4 CIDR Calculator */}
        <div className="xl:col-span-6 noc-glass rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-cyan-200 flex items-center gap-2">
            <Network className="h-4 w-4 text-cyan-400" />
            <span>{isAr ? 'حاسبة الشبكات الفرعية (IPv4 CIDR & Pool)' : 'IPv4 CIDR & MikroTik Pool'}</span>
          </h3>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <label className="col-span-2 space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'عنوان IP الأساسي' : 'Base IP Address'}</span>
              <input
                value={ipInput}
                onChange={(e) => setIpInput(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">CIDR (/8 - /30)</span>
              <input
                type="number"
                min={8}
                max={30}
                value={cidr}
                onChange={(e) => setCidr(Math.min(30, Math.max(8, Number(e.target.value) || 24)))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">Network / Mask</div>
              <div className="font-mono font-bold text-white" dir="ltr">{subnet.network}/{cidr}</div>
              <div className="font-mono text-[10px] text-slate-400" dir="ltr">{subnet.netmask}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">{isAr ? 'النطاق المتاح' : 'Usable Range'}</div>
              <div className="font-mono font-bold text-cyan-300 text-[11px]" dir="ltr">
                {subnet.firstUsable} – {subnet.lastUsable}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
              <div className="text-[10px] text-emerald-300">{isAr ? 'عدد الأجهزة المتاحة' : 'Usable Hosts'}</div>
              <div className="text-base font-mono font-extrabold text-white">{subnet.usableHosts.toLocaleString()}</div>
            </div>
          </div>

          <CodeTerminalBox
            title={isAr ? 'أمر IP Pool جاهز لـ RouterOS' : 'RouterOS IP Pool CLI'}
            code={mikrotikPoolCli}
            filename={`mikrotik_pool_${subnet.network}_${cidr}.rsc`}
            lang={lang}
            mode={mode}
            activeRouter={activeRouter}
            tenantUuid={tenantUuid}
            onSaveToVault={onSaveToVault}
          />
        </div>

        {/* Bandwidth & Profit */}
        <div className="xl:col-span-6 space-y-5">
          <div className="noc-glass rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-emerald-200 flex items-center gap-2">
              <Wifi className="h-4 w-4 text-emerald-400" />
              <span>{isAr ? 'حاسبة سعة الباندويث للمشتركين' : 'WISP Contention Capacity Planner'}</span>
            </h3>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">{isAr ? 'المشتركين' : 'Subscribers'}</span>
                <input
                  type="number"
                  min={1}
                  value={subscribers}
                  onChange={(e) => setSubscribers(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">{isAr ? 'متوسط الباقة Mbps' : 'Avg Plan Mbps'}</span>
                <input
                  type="number"
                  min={1}
                  value={planMbps}
                  onChange={(e) => setPlanMbps(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">{isAr ? 'معامل المشاركة (1:X)' : 'Contention 1:X'}</span>
                <input
                  type="number"
                  min={1}
                  value={contentionRatio}
                  onChange={(e) => setContentionRatio(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3">
                <div className="text-[11px] text-cyan-300">{isAr ? 'السعة المطلوبة في الذروة' : 'Required Peak Bandwidth'}</div>
                <div className="text-lg font-mono font-extrabold text-white">{bwEstimate.peakRequiredMbps} Mbps</div>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div className="text-[11px] text-emerald-300">{isAr ? 'خطوط Starlink / ألياف مقترحة' : 'Suggested 180M WAN Lines'}</div>
                <div className="text-lg font-mono font-extrabold text-white">{bwEstimate.recommendedStarlinkLines} WAN</div>
              </div>
            </div>
          </div>

          <div className="noc-glass rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-amber-200 flex items-center gap-2">
              <Coins className="h-4 w-4 text-amber-400" />
              <span>{isAr ? 'حاسبة أرباح البطاقات متعددة العملات' : 'Voucher Profit & Commission Calculator'}</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">{isAr ? 'العدد' : 'Cards'}</span>
                <input
                  type="number"
                  min={1}
                  value={cardsCount}
                  onChange={(e) => setCardsCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2 py-1.5 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">{isAr ? 'السعر $' : 'Price $'}</span>
                <input
                  type="number"
                  step="0.1"
                  value={cardPriceUsd}
                  onChange={(e) => setCardPriceUsd(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2 py-1.5 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">{isAr ? 'العمولة %' : 'Comm %'}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={commissionPct}
                  onChange={(e) => setCommissionPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2 py-1.5 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">SYP/$</span>
                <input
                  type="number"
                  value={sypRate}
                  onChange={(e) => setSypRate(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2 py-1.5 text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">TRY/$</span>
                <input
                  type="number"
                  value={tryRate}
                  onChange={(e) => setTryRate(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2 py-1.5 text-white font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                <div className="text-[10px] text-emerald-300">{isAr ? 'صافي الدخل (USD)' : 'Net USD'}</div>
                <div className="text-sm font-mono font-extrabold text-white">${financeEstimate.netUsd.toLocaleString()}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400">{isAr ? 'المعادل بالليرة' : 'Equivalent SYP'}</div>
                <div className="text-sm font-mono font-bold text-amber-300">{financeEstimate.netSyp.toLocaleString()} SYP</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400">{isAr ? 'المعادل بالتركي' : 'Equivalent TRY'}</div>
                <div className="text-sm font-mono font-bold text-cyan-300">{financeEstimate.netTry.toLocaleString()} TRY</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
