import React, { useMemo, useState } from 'react';
import { Activity, Cable, CheckCircle2, Cpu, Gauge, ShieldAlert } from 'lucide-react';
import { AppMode, Language, RouterProfile } from '../../types/mikrocore';
import { CodeTerminalBox } from '../CodeTerminalBox';

interface FtthOltProModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  onSaveToVault?: (name: string, content: string, type: 'rsc' | 'backup') => void;
}

type OltVendor = 'huawei' | 'zte' | 'mikrotik_sfp';
type SplitterRatio = '1:8' | '1:16' | '1:32' | '1:64';

const SPLITTER_LOSS_DB: Record<SplitterRatio, number> = {
  '1:8': 10.5,
  '1:16': 13.8,
  '1:32': 17.2,
  '1:64': 20.6,
};

export const FtthOltProModule: React.FC<FtthOltProModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  onSaveToVault,
}) => {
  const isAr = lang === 'ar';
  const [vendor, setVendor] = useState<OltVendor>('huawei');
  const [oltTxDbm, setOltTxDbm] = useState(5.0);
  const [fiberKm, setFiberKm] = useState(4.5);
  const [spliceCount, setSpliceCount] = useState(6);
  const [connectorCount, setConnectorCount] = useState(4);
  const [primarySplitter, setPrimarySplitter] = useState<SplitterRatio>('1:8');
  const [secondarySplitter, setSecondarySplitter] = useState<'none' | SplitterRatio>('1:8');
  const [ponPort, setPonPort] = useState('0/1/0');
  const [onuSerial, setOnuSerial] = useState('48575443A1B2C3D4');
  const [vlanId, setVlanId] = useState(110);
  const [speedProfile, setSpeedProfile] = useState('100M_FTTH');

  const budget = useMemo(() => {
    const fiberLoss = Number((fiberKm * 0.35).toFixed(2));
    const spliceLoss = Number((spliceCount * 0.1).toFixed(2));
    const connectorLoss = Number((connectorCount * 0.35).toFixed(2));
    const split1 = SPLITTER_LOSS_DB[primarySplitter];
    const split2 = secondarySplitter === 'none' ? 0 : SPLITTER_LOSS_DB[secondarySplitter];
    const totalLoss = Number((fiberLoss + spliceLoss + connectorLoss + split1 + split2).toFixed(2));
    const rxPower = Number((oltTxDbm - totalLoss).toFixed(2));
    const status: 'optimal' | 'warning' | 'critical' =
      rxPower >= -24 ? 'optimal' : rxPower >= -27.5 ? 'warning' : 'critical';
    return {
      fiberLoss,
      spliceLoss,
      connectorLoss,
      split1,
      split2,
      totalLoss,
      rxPower,
      status,
    };
  }, [oltTxDbm, fiberKm, spliceCount, connectorCount, primarySplitter, secondarySplitter]);

  const cliScript = useMemo(() => {
    if (vendor === 'huawei') {
      return [
        `# Huawei SmartAX MA5608T / MA5800 GPON Provisioning`,
        `config`,
        `interface gpon ${ponPort.split('/').slice(0, 2).join('/')}`,
        `ont add ${ponPort.split('/')[2] || '0'} sn-auth ${onuSerial} omci ont-lineprofile-name ${speedProfile} ont-srvprofile-name FTTH_SRV`,
        `quit`,
        `service-port vlan ${vlanId} gpon ${ponPort} ont 1 gemport 1 multi-service user-vlan ${vlanId} tag-transform translate`,
        `save`,
      ].join('\n');
    }
    if (vendor === 'zte') {
      return [
        `! ZTE C300 / C320 GPON OLT Provisioning`,
        `configure terminal`,
        `interface gpon-olt_${ponPort}`,
        `onu 1 type ZTE-F660 sn ${onuSerial}`,
        `exit`,
        `interface gpon-onu_${ponPort}:1`,
        `tcont 1 name HSI profile ${speedProfile}`,
        `gemport 1 tcont 1`,
        `service-port 1 vport 1 user-vlan ${vlanId} vlan ${vlanId}`,
        `exit`,
      ].join('\n');
    }
    return [
      `# MikroTik CCR2004 / CRS326 OLT Uplink & VLAN Trunking`,
      `/interface vlan add name=vlan-ftth-${vlanId} vlan-id=${vlanId} interface=sfp-sfpplus1`,
      `/interface bridge port add bridge=bridge-ftth interface=vlan-ftth-${vlanId}`,
      `/ip pool add name=pool-ftth-${vlanId} ranges=10.80.0.10-10.80.3.250`,
      `/ppp profile add name=${speedProfile} local-address=10.80.0.1 remote-address=pool-ftth-${vlanId} rate-limit=100M/50M`,
    ].join('\n');
  }, [vendor, ponPort, onuSerial, vlanId, speedProfile]);

  return (
    <div className="space-y-5">
      <div className="noc-glass rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Cable className="h-5 w-5 text-cyan-400" />
              <span>{isAr ? 'وحدة الألياف الضوئية FTTH & OLT Pro' : 'FTTH & OLT Pro Engineering Suite'}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isAr
                ? 'حساب ميزانية الطاقة الضوئية GPON Optical Power Budget وتوليد أوامر برمجة Huawei / ZTE / MikroTik'
                : 'GPON/EPON Optical Power Budget Calculator & OLT/ONU CLI Provisioner'}
            </p>
          </div>
          <div className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
            budget.status === 'optimal'
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : budget.status === 'warning'
              ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
              : 'border-rose-400/50 bg-rose-500/15 text-rose-300'
          }`}>
            {budget.status === 'optimal' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <ShieldAlert className="h-4 w-4" />
            )}
            <span>
              ONT Rx: {budget.rxPower} dBm ({budget.status.toUpperCase()})
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Optical Budget Inputs */}
        <div className="xl:col-span-6 noc-glass rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-cyan-200 flex items-center gap-2">
            <Gauge className="h-4 w-4 text-cyan-400" />
            <span>{isAr ? 'حاسبة ميزانية التوهين الضوئي (Optical Budget)' : 'Optical Attenuation Calculator'}</span>
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'طاقة OLT Tx (dBm)' : 'OLT Tx (dBm)'}</span>
              <input
                type="number"
                step="0.5"
                value={oltTxDbm}
                onChange={(e) => setOltTxDbm(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'طول الكيبل (كم)' : 'Fiber Distance (km)'}</span>
              <input
                type="number"
                step="0.5"
                min="0"
                value={fiberKm}
                onChange={(e) => setFiberKm(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'عدد اللحامات' : 'Fusion Splices'}</span>
              <input
                type="number"
                min="0"
                value={spliceCount}
                onChange={(e) => setSpliceCount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'عدد الوصلات SC/APC' : 'Connectors'}</span>
              <input
                type="number"
                min="0"
                value={connectorCount}
                onChange={(e) => setConnectorCount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'المقسم الرئيسي' : 'Primary Splitter'}</span>
              <select
                value={primarySplitter}
                onChange={(e) => setPrimarySplitter(e.target.value as SplitterRatio)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              >
                <option value="1:8">1:8 (-10.5 dB)</option>
                <option value="1:16">1:16 (-13.8 dB)</option>
                <option value="1:32">1:32 (-17.2 dB)</option>
                <option value="1:64">1:64 (-20.6 dB)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'المقسم الثانوي' : 'Secondary Splitter'}</span>
              <select
                value={secondarySplitter}
                onChange={(e) => setSecondarySplitter(e.target.value as 'none' | SplitterRatio)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-white font-mono"
              >
                <option value="none">{isAr ? 'بدون (Single Stage)' : 'None'}</option>
                <option value="1:8">1:8 (-10.5 dB)</option>
                <option value="1:16">1:16 (-13.8 dB)</option>
                <option value="1:32">1:32 (-17.2 dB)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">{isAr ? 'فقد الكيبل' : 'Fiber Loss'}</div>
              <div className="text-sm font-mono font-bold text-white">-{budget.fiberLoss} dB</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">{isAr ? 'فقد المقسمات' : 'Splitters'}</div>
              <div className="text-sm font-mono font-bold text-white">-{Number((budget.split1 + budget.split2).toFixed(2))} dB</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="text-[10px] text-slate-400">{isAr ? 'إجمالي التوهين' : 'Total Loss'}</div>
              <div className="text-sm font-mono font-bold text-amber-300">-{budget.totalLoss} dB</div>
            </div>
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-2.5">
              <div className="text-[10px] text-cyan-300">{isAr ? 'قراءة ONT Rx' : 'ONT Rx Power'}</div>
              <div className="text-sm font-mono font-extrabold text-white">{budget.rxPower} dBm</div>
            </div>
          </div>
        </div>

        {/* OLT Provisioning Generator */}
        <div className="xl:col-span-6 noc-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-emerald-200 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-400" />
              <span>{isAr ? 'مولد أوامر برمجة OLT / ONU' : 'OLT / ONU CLI Generator'}</span>
            </h3>
            <div className="flex gap-1.5">
              {(['huawei', 'zte', 'mikrotik_sfp'] as OltVendor[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVendor(v)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                    vendor === v
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {v === 'huawei' ? 'Huawei' : v === 'zte' ? 'ZTE' : 'MikroTik Trunk'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'منفذ PON' : 'PON Port'}</span>
              <input
                value={ponPort}
                onChange={(e) => setPonPort(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'سيريال ONU' : 'ONU Serial'}</span>
              <input
                value={onuSerial}
                onChange={(e) => setOnuSerial(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">VLAN ID</span>
              <input
                type="number"
                value={vlanId}
                onChange={(e) => setVlanId(Number(e.target.value) || 100)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-bold">{isAr ? 'البروفايل' : 'Profile'}</span>
              <input
                value={speedProfile}
                onChange={(e) => setSpeedProfile(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-white font-mono"
              />
            </label>
          </div>

          <CodeTerminalBox
            title={vendor === 'huawei' ? 'Huawei OLT CLI' : vendor === 'zte' ? 'ZTE OLT CLI' : 'MikroTik FTTH Trunk'}
            code={cliScript}
            filename={`ftth_${vendor}_vlan${vlanId}.${vendor === 'mikrotik_sfp' ? 'rsc' : 'txt'}`}
            lang={lang}
            mode={mode}
            activeRouter={activeRouter}
            tenantUuid={tenantUuid}
            onSaveToVault={onSaveToVault}
            showRestApply={vendor === 'mikrotik_sfp'}
          />

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Activity className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
            <span>
              {isAr
                ? 'نطاق التشغيل الموصى به لأجهزة ONU: بين -15 dBm و -25 dBm.'
                : 'Recommended GPON ONT Rx optical range: -15 dBm to -25 dBm.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
