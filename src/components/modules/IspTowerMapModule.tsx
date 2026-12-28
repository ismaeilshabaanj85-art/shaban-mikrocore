import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Compass,
  Copy,
  Crosshair,
  Link2,
  LocateFixed,
  MapPin,
  Mountain,
  Plus,
  Radio,
  RefreshCw,
  Satellite,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Language } from '../../types/mikrocore';
import {
  CustomerPin,
  ElevationSamplePoint,
  GOOGLE_TILE_LAYERS,
  MapTileLayerId,
  SYRIA_DEFAULT_CENTER,
  SYRIA_DEFAULT_ZOOM,
  SYRIA_QUICK_PLACES,
  SectorBeamwidthDeg,
  SyriaPlaceResult,
  TowerFeasibilityResult,
  TowerLinkRecord,
  TowerRecord,
  buildGoogleMapsShareUrl,
  buildSectorPolygonPoints,
  evaluateCustomerFeasibility,
  fetchElevationProfile,
  formatDistanceLabel,
  haversineDistanceMeters,
  loadTowerMapState,
  parseLocationInput,
  sampleLinePoints,
  saveTowerMapState,
  searchSyriaPlace,
} from '../../engine/towerMapEngine';
import { escapeHtml } from '../../utils/security';

interface IspTowerMapModuleProps {
  lang: Language;
  tenantUuid: string;
  readOnly?: boolean;
}

function createTowerDivIcon(label: string, isBest: boolean): L.DivIcon {
  const ringClass = isBest ? 'bg-emerald-500 border-white shadow-emerald-500/40' : 'bg-sky-600 border-white shadow-sky-600/35';
  return L.divIcon({
    className: 'mikrocore-tower-marker',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div class="${ringClass}" style="position:relative;width:30px;height:30px;border-radius:9999px;border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;box-shadow:0 4px 12px rgba(2,6,23,0.35);">
          ${isBest ? '<span class="vpn-radar-ring" style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid #10b981;"></span>' : ''}
          📡
        </div>
        <div style="margin-top:3px;padding:1px 6px;border-radius:6px;background:rgba(255,255,255,0.95);color:#0f172a;font-size:10px;font-weight:800;white-space:nowrap;border:1px solid #cbd5e1;box-shadow:0 2px 6px rgba(15,23,42,0.18);">
          ${escapeHtml(label)}
        </div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createCustomerDivIcon(viable: boolean): L.DivIcon {
  const bg = viable ? '#059669' : '#e11d48';
  return L.divIcon({
    className: 'mikrocore-customer-marker',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="position:relative;width:30px;height:30px;border-radius:9999px;background:${bg};border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;box-shadow:0 4px 14px rgba(2,6,23,0.4);">
          <span class="vpn-radar-ring" style="position:absolute;inset:-5px;border-radius:9999px;border:2px solid ${bg};"></span>
          🏠
        </div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

const LosProfileChart: React.FC<{ result: TowerFeasibilityResult; lang: Language }> = ({
  result,
  lang,
}) => {
  const pts = result.los.points;
  if (pts.length < 2) return null;

  const isAr = lang === 'ar';
  const width = 420;
  const height = 148;
  const padX = 32;
  const padTop = 16;
  const padBottom = 26;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const allVals = pts.flatMap((p) => [p.terrainM, p.losM, p.fresnelBottomM]);
  const minY = Math.min(...allVals) - 4;
  const maxY = Math.max(...allVals) + 6;
  const spanY = Math.max(10, maxY - minY);
  const maxD = Math.max(1, pts[pts.length - 1].distM);

  const sx = (d: number) => padX + (d / maxD) * innerW;
  const sy = (m: number) => padTop + innerH - ((m - minY) / spanY) * innerH;

  const terrainLine = pts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(p.distM).toFixed(1)} ${sy(p.terrainM).toFixed(1)}`)
    .join(' ');
  const terrainArea = `${terrainLine} L ${sx(maxD).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${padX} ${(padTop + innerH).toFixed(1)} Z`;

  const losStart = pts[0];
  const losEnd = pts[pts.length - 1];
  const fresnelLine = pts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(p.distM).toFixed(1)} ${sy(p.fresnelBottomM).toFixed(1)}`)
    .join(' ');

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/75 p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <Mountain className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          <span>
            {isAr ? 'مخطط التضاريس وخط الرؤية (LOS / Fresnel)' : 'Terrain & Line-of-Sight Profile'}
          </span>
        </span>
        <span
          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
            result.los.source === 'open_elevation'
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/40'
              : 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-500/40'
          }`}
        >
          {result.los.source === 'open_elevation'
            ? isAr
              ? 'Open-Elevation حي'
              : 'Open-Elevation Live'
            : isAr
            ? 'وضع احتياطي (بدون إنترنت)'
            : 'Offline Fallback'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-36 rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
        role="img"
        aria-label={isAr ? 'مخطط الرؤية المباشرة والتضاريس' : 'Line of sight terrain profile'}
      >
        {/* Grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padTop + t * innerH;
          return (
            <line
              key={t}
              x1={padX}
              y1={y}
              x2={padX + innerW}
              y2={y}
              className="stroke-slate-200 dark:stroke-slate-700"
              strokeDasharray="3 4"
            />
          );
        })}

        {/* Terrain fill */}
        <path d={terrainArea} fill={result.los.blocked ? 'rgba(225,29,72,0.14)' : 'rgba(14,165,233,0.14)'} />
        <path d={terrainLine} fill="none" stroke={result.los.blocked ? '#e11d48' : '#0284c7'} strokeWidth="2" />

        {/* Fresnel 60% zone bottom */}
        <path d={fresnelLine} fill="none" stroke="#f59e0b" strokeWidth="1.2" strokeDasharray="4 3" />

        {/* LOS Beam */}
        <line
          x1={sx(losStart.distM)}
          y1={sy(losStart.losM)}
          x2={sx(losEnd.distM)}
          y2={sy(losEnd.losM)}
          stroke={result.los.blocked ? '#be123c' : '#059669'}
          strokeWidth="2.4"
          className={result.los.blocked ? '' : 'ptp-animated-dash'}
        />

        {/* Tower & Customer masts */}
        <line
          x1={sx(losStart.distM)}
          y1={sy(losStart.terrainM)}
          x2={sx(losStart.distM)}
          y2={sy(losStart.losM)}
          stroke="#0284c7"
          strokeWidth="3"
        />
        <line
          x1={sx(losEnd.distM)}
          y1={sy(losEnd.terrainM)}
          x2={sx(losEnd.distM)}
          y2={sy(losEnd.losM)}
          stroke={result.viable ? '#059669' : '#e11d48'}
          strokeWidth="3"
        />

        <circle cx={sx(losStart.distM)} cy={sy(losStart.losM)} r="4" fill="#0284c7" />
        <circle
          cx={sx(losEnd.distM)}
          cy={sy(losEnd.losM)}
          r="4"
          fill={result.viable ? '#059669' : '#e11d48'}
        />

        {/* Labels */}
        <text x={padX} y={height - 7} fontSize="9.5" fill="#475569" fontWeight="700">
          {isAr ? `البرج (${result.tower.heightM}م)` : `Tower (${result.tower.heightM}m)`}
        </text>
        <text
          x={padX + innerW}
          y={height - 7}
          fontSize="9.5"
          fill="#475569"
          fontWeight="700"
          textAnchor="end"
        >
          {formatDistanceLabel(maxD)}
        </text>
        <text x="4" y={padTop + 6} fontSize="8.5" fill="#64748b">
          {Math.round(maxY)}m
        </text>
        <text x="4" y={padTop + innerH} fontSize="8.5" fill="#64748b">
          {Math.round(minY)}m
        </text>
      </svg>
    </div>
  );
};

export const IspTowerMapModule: React.FC<IspTowerMapModuleProps> = ({
  lang,
  tenantUuid,
  readOnly = false,
}) => {
  const isAr = lang === 'ar';
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  const initialState = useMemo(() => loadTowerMapState(tenantUuid), [tenantUuid]);
  const [towers, setTowers] = useState<TowerRecord[]>(initialState.towers);
  const [links, setLinks] = useState<TowerLinkRecord[]>(initialState.links);
  const [customerPin, setCustomerPin] = useState<CustomerPin | null>(initialState.customerPin);

  const [activeLayer, setActiveLayer] = useState<MapTileLayerId>('hybrid');
  const [pinMode, setPinMode] = useState<'customer' | 'tower'>('customer');
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(
    initialState.towers[0]?.id ?? null
  );

  // Import / GPS controls
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Tower Editor Modal/Drawer
  const [editingTower, setEditingTower] = useState<TowerRecord | null>(null);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkFromId, setLinkFromId] = useState(initialState.towers[0]?.id ?? '');
  const [linkToId, setLinkToId] = useState(initialState.towers[1]?.id ?? '');
  const [linkLabel, setLinkLabel] = useState('PtP AirFiber 5AC');

  // Elevation state
  const [profilesByTowerId, setProfilesByTowerId] = useState<
    Record<string, { points: ElevationSamplePoint[]; source: 'open_elevation' | 'offline_fallback' }>
  >({});
  const [evaluatingLos, setEvaluatingLos] = useState(false);

  // Syria Governorates / Cities Search state
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeSearching, setPlaceSearching] = useState(false);
  const [placeResults, setPlaceResults] = useState<SyriaPlaceResult[]>([]);
  const [placeDropdownOpen, setPlaceDropdownOpen] = useState(false);
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null);
  const [placeSearchSource, setPlaceSearchSource] = useState<'nominatim' | 'offline_fallback' | null>(null);

  // Technician Field Maintenance Tickets linked to customer pins
  const ticketKey = `mikrocore_map_tickets_${tenantUuid}`;
  const [fieldTickets, setFieldTickets] = useState<
    Array<{ id: string; customer: string; note: string; lat: number; lng: number; done: boolean; createdAt: string }>
  >(() => {
    try {
      const raw = localStorage.getItem(`mikrocore_map_tickets_${tenantUuid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [ticketCustomer, setTicketCustomer] = useState('');
  const [ticketNote, setTicketNote] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(ticketKey, JSON.stringify(fieldTickets));
    } catch {
      // ignore storage errors
    }
  }, [ticketKey, fieldTickets]);

  // Hydrate when tenantUuid changes
  useEffect(() => {
    const loaded = loadTowerMapState(tenantUuid);
    setTowers(loaded.towers);
    setLinks(loaded.links);
    setCustomerPin(loaded.customerPin);
    setSelectedTowerId(loaded.towers[0]?.id ?? null);
  }, [tenantUuid]);

  // Persist changes locally per tenant
  useEffect(() => {
    saveTowerMapState(tenantUuid, { towers, links, customerPin });
  }, [tenantUuid, towers, links, customerPin]);

  const pinModeRef = useRef(pinMode);
  pinModeRef.current = pinMode;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: SYRIA_DEFAULT_CENTER,
      zoom: SYRIA_DEFAULT_ZOOM,
      maxZoom: 22,
      zoomControl: true,
    });

    const layerMeta = GOOGLE_TILE_LAYERS.hybrid;
    const tileLayer = L.tileLayer(layerMeta.url, {
      maxZoom: 22,
      maxNativeZoom: 20,
      keepBuffer: 4,
      updateWhenIdle: true,
      className: 'mikrocore-tile-fade',
      attribution: layerMeta.attribution,
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);

    map.on('click', (evt: L.LeafletMouseEvent) => {
      const { lat, lng } = evt.latlng;
      if (pinModeRef.current === 'tower' && !readOnlyRef.current) {
        const draft: TowerRecord = {
          id: `tower-${Date.now()}`,
          name: lang === 'ar' ? 'برج جديد' : 'New Tower',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          heightM: 24,
          radiusKm: 5,
          azimuthDeg: 0,
          beamwidthDeg: 120,
          frequencyGhz: 5.8,
          notes: '',
        };
        setEditingTower(draft);
      } else {
        setCustomerPin((prev) => ({
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          label: prev?.label || (lang === 'ar' ? 'موقع الزبون المحدد' : 'Pinned Customer'),
          mastHeightM: prev?.mastHeightM ?? 6,
        }));
      }
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    overlayGroupRef.current = overlayGroup;

    // Ensure accurate sizing after animated view mount
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 260);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, [lang]);

  // Switch Google tile layer instantly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const meta = GOOGLE_TILE_LAYERS[activeLayer];
    tileLayerRef.current = L.tileLayer(meta.url, {
      maxZoom: 22,
      maxNativeZoom: 20,
      keepBuffer: 4,
      updateWhenIdle: true,
      className: 'mikrocore-tile-fade',
      attribution: meta.attribution,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [activeLayer]);

  // Query real elevation profile via Open-Elevation API whenever customer pin or towers change
  const refreshElevationProfiles = useCallback(
    async (pin: CustomerPin | null, towerList: TowerRecord[]) => {
      if (!pin || towerList.length === 0) {
        setProfilesByTowerId({});
        return;
      }
      setEvaluatingLos(true);
      const entries = await Promise.all(
        towerList.map(async (tower) => {
          const samples = sampleLinePoints(tower.lat, tower.lng, pin.lat, pin.lng, 12);
          const res = await fetchElevationProfile(samples, 6000);
          return [tower.id, res] as const;
        })
      );
      const mapObj: Record<
        string,
        { points: ElevationSamplePoint[]; source: 'open_elevation' | 'offline_fallback' }
      > = {};
      for (const [id, data] of entries) {
        mapObj[id] = data;
      }
      setProfilesByTowerId(mapObj);
      setEvaluatingLos(false);
    },
    []
  );

  useEffect(() => {
    void refreshElevationProfiles(customerPin, towers);
  }, [customerPin?.lat, customerPin?.lng, towers, refreshElevationProfiles]);

  const feasibilityResults = useMemo(() => {
    if (!customerPin || towers.length === 0) return [];
    return evaluateCustomerFeasibility(customerPin, towers, profilesByTowerId);
  }, [customerPin, towers, profilesByTowerId]);

  const bestResult = feasibilityResults[0] ?? null;
  const focusedResult =
    feasibilityResults.find((r) => r.tower.id === selectedTowerId) ?? bestResult;

  // Render towers, sectors, PtP links, and customer line overlays
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const towerById = new Map(towers.map((t) => [t.id, t]));

    // 1. Sectors / Coverage areas
    for (const tower of towers) {
      const isBest = bestResult?.viable && bestResult.tower.id === tower.id;
      const strokeColor = isBest ? '#059669' : '#0284c7';
      const fillColor = isBest ? '#10b981' : '#0ea5e9';

      if (tower.beamwidthDeg >= 360) {
        L.circle([tower.lat, tower.lng], {
          radius: Math.max(50, tower.radiusKm * 1000),
          color: strokeColor,
          weight: isBest ? 2.4 : 1.5,
          fillColor,
          fillOpacity: isBest ? 0.14 : 0.08,
          dashArray: isBest ? undefined : '5 5',
        }).addTo(group);
      } else {
        const wedge = buildSectorPolygonPoints(
          tower.lat,
          tower.lng,
          tower.radiusKm,
          tower.azimuthDeg,
          tower.beamwidthDeg
        );
        L.polygon(wedge, {
          color: strokeColor,
          weight: isBest ? 2.4 : 1.6,
          fillColor,
          fillOpacity: isBest ? 0.18 : 0.11,
        }).addTo(group);
      }
    }

    // 2. PtP Backhaul Links with animated data-packet dashes
    for (const link of links) {
      const from = towerById.get(link.fromTowerId);
      const to = towerById.get(link.toTowerId);
      if (!from || !to) continue;
      const distKm = (haversineDistanceMeters(from.lat, from.lng, to.lat, to.lng) / 1000).toFixed(2);
      const line = L.polyline(
        [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ],
        {
          color: '#0284c7',
          weight: 3,
          opacity: 0.9,
          dashArray: '8 8',
          className: 'ptp-animated-dash',
        }
      ).addTo(group);
      line.bindTooltip(`${escapeHtml(link.label || 'PtP')} · ${distKm} km`, {
        sticky: true,
        direction: 'top',
      });
    }

    // 3. Tower markers
    for (const tower of towers) {
      const isBest = Boolean(bestResult?.viable && bestResult.tower.id === tower.id);
      const marker = L.marker([tower.lat, tower.lng], {
        icon: createTowerDivIcon(tower.name, isBest),
      }).addTo(group);
      marker.on('click', () => {
        setSelectedTowerId(tower.id);
      });
      marker.bindTooltip(
        `${escapeHtml(tower.name)} (${tower.heightM}m · ${tower.radiusKm}km · ${tower.beamwidthDeg}°)`,
        { direction: 'top', offset: [0, -28] }
      );
    }

    // 4. Customer Pin & LOS link to focused/best tower
    if (customerPin) {
      const pinViable = Boolean(bestResult?.viable);
      L.marker([customerPin.lat, customerPin.lng], {
        icon: createCustomerDivIcon(pinViable),
      })
        .addTo(group)
        .bindTooltip(
          `${escapeHtml(customerPin.label || (isAr ? 'موقع الزبون' : 'Customer'))} (${customerPin.lat.toFixed(5)}, ${customerPin.lng.toFixed(5)})`,
          { direction: 'top', offset: [0, -28] }
        );

      if (focusedResult) {
        L.polyline(
          [
            [focusedResult.tower.lat, focusedResult.tower.lng],
            [customerPin.lat, customerPin.lng],
          ],
          {
            color: focusedResult.viable ? '#059669' : '#e11d48',
            weight: 3.2,
            dashArray: focusedResult.viable ? '7 7' : '4 8',
            className: focusedResult.viable ? 'ptp-animated-dash' : '',
          }
        ).addTo(group);
      }
    }
  }, [towers, links, customerPin, bestResult, focusedResult, isAr]);

  const flyToLocation = (lat: number, lng: number, zoom: number = 15) => {
    mapRef.current?.flyTo([lat, lng], zoom, { duration: 0.7 });
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseLocationInput(importText);
    if (!parsed) {
      setImportError(
        isAr
          ? 'صيغة غير معروفة. الصق رابط Google Maps / WhatsApp أو إحداثيات مثل: 35.8123, 36.3245'
          : 'Unrecognized format. Paste a Google Maps / WhatsApp link or coordinates like: 35.8123, 36.3245'
      );
      return;
    }
    setImportError('');
    setCustomerPin({
      lat: Number(parsed.lat.toFixed(6)),
      lng: Number(parsed.lng.toFixed(6)),
      label: isAr ? 'موقع مستورد' : 'Imported Location',
      mastHeightM: customerPin?.mastHeightM ?? 6,
      sourceUrl: importText.trim(),
    });
    setShowImportModal(false);
    setImportText('');
    flyToLocation(parsed.lat, parsed.lng, 16);
    setStatusNotice({
      ok: true,
      text: isAr
        ? `تم تحديد الموقع بنجاح (${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}) وجارٍ تحليل الأبراج ✅`
        : `Location pinned (${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}) — analyzing towers ✅`,
    });
  };

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusNotice({
        ok: false,
        text: isAr
          ? 'المتصفح أو الجهاز لا يدعم تحديد الموقع GPS.'
          : 'Geolocation GPS is not supported on this device.',
      });
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCustomerPin({
          lat,
          lng,
          label: isAr ? 'موقعي الحالي (GPS)' : 'My GPS Location',
          mastHeightM: customerPin?.mastHeightM ?? 6,
        });
        flyToLocation(lat, lng, 17);
        setStatusNotice({
          ok: true,
          text: isAr
            ? `تم التقاط موقعك الحالي بدقة (±${Math.round(pos.coords.accuracy)} م) ✅`
            : `Captured live GPS position (±${Math.round(pos.coords.accuracy)} m) ✅`,
        });
      },
      (err) => {
        setGpsBusy(false);
        setStatusNotice({
          ok: false,
          text:
            err.message ||
            (isAr ? 'تعذر الحصول على الموقع. يرجى تفعيل GPS ومنح الإذن.' : 'Unable to capture GPS location.'),
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleCopyShareLink = async () => {
    const target = customerPin
      ? { lat: customerPin.lat, lng: customerPin.lng }
      : { lat: SYRIA_DEFAULT_CENTER[0], lng: SYRIA_DEFAULT_CENTER[1] };
    const url = buildGoogleMapsShareUrl(target.lat, target.lng);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
      setStatusNotice({
        ok: true,
        text: isAr ? 'تم نسخ رابط الموقع للمشاركة على WhatsApp / Google Maps ✅' : 'Shareable Maps link copied ✅',
      });
    } catch {
      setStatusNotice({ ok: false, text: url });
    }
  };

  const handleSaveTower = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTower || readOnly) return;
    setTowers((prev) => {
      const exists = prev.some((t) => t.id === editingTower.id);
      if (exists) {
        return prev.map((t) => (t.id === editingTower.id ? editingTower : t));
      }
      return [...prev, editingTower];
    });
    setSelectedTowerId(editingTower.id);
    flyToLocation(editingTower.lat, editingTower.lng, 14);
    setEditingTower(null);
    setPinMode('customer');
  };

  const handleDeleteTower = (id: string) => {
    if (readOnly) return;
    setTowers((prev) => prev.filter((t) => t.id !== id));
    setLinks((prev) => prev.filter((l) => l.fromTowerId !== id && l.toTowerId !== id));
    if (selectedTowerId === id) setSelectedTowerId(null);
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !linkFromId || !linkToId || linkFromId === linkToId) return;
    const newLink: TowerLinkRecord = {
      id: `link-${Date.now()}`,
      fromTowerId: linkFromId,
      toTowerId: linkToId,
      label: linkLabel.trim() || 'PtP Link',
      frequencyGhz: '5.8 GHz',
    };
    setLinks((prev) => [...prev, newLink]);
    setShowLinkForm(false);
  };

  const handleJumpToPlace = (place: SyriaPlaceResult, zoomOverride?: number) => {
    const targetZoom = zoomOverride ?? 17;
    setActivePlaceId(place.id);
    setPlaceDropdownOpen(false);
    mapRef.current?.flyTo([place.lat, place.lng], targetZoom, { duration: 0.9 });
    setStatusNotice({
      ok: true,
      text: isAr
        ? `تم الانتقال إلى ${place.labelAr} (تقريب ${targetZoom}x)`
        : `Flew to ${place.labelEn} (zoom ${targetZoom}x)`,
    });
  };

  const handleSearchSyria = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = placeQuery.trim();
    if (!q) return;

    // If user pasted raw coordinates or Google Maps link inside search bar, fly straight there!
    const parsedCoords = parseLocationInput(q);
    if (parsedCoords) {
      setPlaceDropdownOpen(false);
      mapRef.current?.flyTo([parsedCoords.lat, parsedCoords.lng], 17, { duration: 0.9 });
      setStatusNotice({
        ok: true,
        text: isAr
          ? `تم الانتقال إلى الإحداثيات (${parsedCoords.lat.toFixed(5)}, ${parsedCoords.lng.toFixed(5)})`
          : `Flew to coordinates (${parsedCoords.lat.toFixed(5)}, ${parsedCoords.lng.toFixed(5)})`,
      });
      return;
    }

    setPlaceSearching(true);
    setPlaceDropdownOpen(true);
    const res = await searchSyriaPlace(q, 6500);
    setPlaceSearching(false);
    setPlaceResults(res.results);
    setPlaceSearchSource(res.source);

    if (res.results.length === 1) {
      handleJumpToPlace(res.results[0], 17);
    } else if (res.results.length === 0) {
      setStatusNotice({
        ok: false,
        text: isAr
          ? `لم يتم العثور على نتائج لـ "${q}" في سوريا.`
          : `No matching places found in Syria for "${q}".`,
      });
    }
  };

  return (
    <div className="space-y-5" data-testid="isp-tower-map-module">
      {/* Top Toolbar */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300 shrink-0">
              <Satellite className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {isAr
                  ? 'خريطة الأبراج وتخطيط الروابط (Google Hybrid & Satellite) 🛰️'
                  : 'ISP Tower Map & Link Planner (Google Satellite & Hybrid) 🛰️'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'اضغط على الخريطة أو الصق موقع زبون لفحص المسافة، اتجاه الصحن، زاوية السيكتور، وعوائق التضاريس تلقائياً.'
                  : 'Pin or import a customer location to evaluate range, sector angle, recommended dish, and real terrain Line-of-Sight.'}
              </p>
            </div>
          </div>

          {/* Instant Layer Switcher */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 p-1">
            {(['hybrid', 'satellite', 'esri_satellite', 'streets'] as MapTileLayerId[]).map((layerId) => {
              const meta = GOOGLE_TILE_LAYERS[layerId];
              const active = activeLayer === layerId;
              return (
                <button
                  key={layerId}
                  type="button"
                  data-testid={`map-layer-${layerId}`}
                  onClick={() => setActiveLayer(layerId)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {isAr ? meta.labelAr : meta.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Instant Syria Governorates, Cities & Towns Search Bar */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/65 p-3">
          <div className="relative">
            <form onSubmit={(e) => void handleSearchSyria(e)} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  data-testid="syria-place-search-input"
                  value={placeQuery}
                  onChange={(e) => {
                    setPlaceQuery(e.target.value);
                    if (!e.target.value.trim()) {
                      setPlaceResults([]);
                      setPlaceDropdownOpen(false);
                    }
                  }}
                  placeholder={
                    isAr
                      ? 'ابحث عن محافظة، مدينة، قرية أو حي في سوريا... (أو الصق إحداثيات)'
                      : 'Search Syrian governorate, city, town, or neighborhood...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white ps-9 pe-8 py-2 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 outline-none focus:border-sky-500"
                />
                {placeQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlaceQuery('');
                      setPlaceResults([]);
                      setPlaceDropdownOpen(false);
                    }}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                data-testid="syria-place-search-btn"
                disabled={placeSearching || !placeQuery.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-55 transition active:scale-[0.98] cursor-pointer shrink-0"
              >
                {placeSearching ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>{isAr ? 'بحث' : 'Search'}</span>
              </button>
            </form>

            {placeDropdownOpen && placeResults.length > 0 && (
              <div
                data-testid="syria-place-search-results"
                className="mt-1.5 rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 shadow-lg overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto z-20 relative"
              >
                <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 dark:bg-slate-950 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  <span>
                    {placeSearchSource === 'nominatim'
                      ? isAr
                        ? 'نتائج البحث الحية (OpenStreetMap — سوريا)'
                        : 'Live Results (OpenStreetMap — Syria)'
                      : isAr
                      ? 'نتائج محلية سريعة (بدون إنترنت)'
                      : 'Offline Quick Results'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlaceDropdownOpen(false)}
                    className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                {placeResults.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleJumpToPlace(place, 17)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start text-xs hover:bg-sky-50 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span className="truncate font-bold text-slate-800 dark:text-slate-100">
                        {isAr ? place.labelAr : place.labelEn}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0" dir="ltr">
                      {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 1-Click Offline Quick-Jump Chips for Syrian Governorates & Key Towns */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pe-1">
              {isAr ? 'انتقال سريع:' : 'Quick Jump:'}
            </span>
            {SYRIA_QUICK_PLACES.map((place) => {
              const isSelected = activePlaceId === place.id;
              return (
                <button
                  key={place.id}
                  type="button"
                  data-testid={`syria-chip-${place.id}`}
                  onClick={() => handleJumpToPlace(place, 17)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 transition active:scale-[0.98] cursor-pointer ${
                    isSelected
                      ? 'border-sky-600 bg-sky-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:bg-slate-800 dark:hover:text-sky-300'
                  }`}
                >
                  {isAr ? place.labelAr : place.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Bar: Import / GPS / Share / Mode */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-import-location"
            onClick={() => {
              setImportError('');
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700 transition active:scale-[0.98] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isAr ? 'رفع / لصق موقع مرسل 📥' : 'Import / Paste Location 📥'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-capture-gps"
            disabled={gpsBusy}
            onClick={handleCaptureGps}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            <LocateFixed className={`h-3.5 w-3.5 ${gpsBusy ? 'animate-spin' : ''}`} />
            <span>
              {gpsBusy
                ? isAr
                  ? 'جارٍ التقاط GPS...'
                  : 'Capturing GPS...'
                : isAr
                ? 'أخذ موقعي الحالي GPS 🎯'
                : 'My GPS Location 🎯'}
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-share-location"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition active:scale-[0.98] cursor-pointer"
          >
            {copiedShare ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{isAr ? 'نسخ رابط الموقع للمشاركة 📤' : 'Copy Share Link 📤'}</span>
          </button>

          {!readOnly && (
            <>
              <div className="h-5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5 hidden sm:block" />
              <button
                type="button"
                onClick={() => setPinMode(pinMode === 'customer' ? 'tower' : 'customer')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition active:scale-[0.98] cursor-pointer ${
                  pinMode === 'tower'
                    ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/60 dark:text-amber-200'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                <span>
                  {pinMode === 'tower'
                    ? isAr
                      ? 'وضع وضع برج جديد على الخريطة (اضغط)'
                      : 'Click Map to Place Tower'
                    : isAr
                    ? '+ إضافة برج بالضغط'
                    : '+ Place Tower on Map'}
                </span>
              </button>

              <button
                type="button"
                disabled={towers.length < 2}
                onClick={() => {
                  setLinkFromId(towers[0]?.id ?? '');
                  setLinkToId(towers[1]?.id ?? '');
                  setShowLinkForm((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>{isAr ? 'ربط PtP بين برجين' : 'Add PtP Link'}</span>
              </button>
            </>
          )}
        </div>

        {statusNotice && (
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              statusNotice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200'
            }`}
          >
            <span>{statusNotice.text}</span>
            <button type="button" onClick={() => setStatusNotice(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {showLinkForm && !readOnly && (
          <form
            onSubmit={handleAddLink}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 dark:border-sky-500/35 dark:bg-sky-950/30 p-3"
          >
            <select
              value={linkFromId}
              onChange={(e) => setLinkFromId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              {towers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              value={linkToId}
              onChange={(e) => setLinkToId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              {towers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder={isAr ? 'وصف الرابط (PtP)' : 'Link label'}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
              >
                {isAr ? 'إضافة الرابط' : 'Save Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowLinkForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Interactive Map + Feasibility Side Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Map Container */}
        <div className="xl:col-span-2 noc-glass rounded-2xl overflow-hidden p-2">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
            <div
              ref={mapContainerRef}
              className="w-full h-[440px] sm:h-[520px] z-0"
              data-testid="leaflet-tower-map"
            />
            <div className="pointer-events-none absolute top-2.5 start-2.5 z-[400] flex items-center gap-2 rounded-lg border border-slate-200 bg-white/92 text-slate-800 dark:border-slate-700 dark:bg-slate-900/92 dark:text-slate-100 px-2.5 py-1 text-[11px] font-bold shadow-sm">
              <Crosshair className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>
                {pinMode === 'tower'
                  ? isAr
                    ? 'اضغط على الخريطة لوضع البرج الجديد'
                    : 'Click map to place new tower'
                  : isAr
                  ? 'اضغط على الخريطة لفحص موقع زبون'
                  : 'Click map to analyze customer pin'}
              </span>
            </div>
          </div>
        </div>

        {/* Smart Feasibility Analyzer Panel */}
        <div className="noc-glass rounded-2xl p-4 space-y-4 max-h-[540px] overflow-y-auto">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
            <div className="flex items-center gap-2">
              <Compass className="h-4.5 w-4.5 text-sky-600 dark:text-sky-400" />
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {isAr ? 'تحليل صلاحية صحن الزبون' : 'Customer Dish Feasibility'}
              </h4>
            </div>
            {customerPin && (
              <button
                type="button"
                onClick={() => void refreshElevationProfiles(customerPin, towers)}
                disabled={evaluatingLos}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                title={isAr ? 'إعادة فحص التضاريس' : 'Re-check Elevation'}
              >
                <RefreshCw className={`h-3 w-3 ${evaluatingLos ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'فحص' : 'Refresh'}</span>
              </button>
            )}
          </div>

          {!customerPin ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 p-6 text-center space-y-2">
              <MapPin className="h-7 w-7 text-sky-600 dark:text-sky-400 mx-auto" />
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {isAr
                  ? 'لم يتم تحديد موقع زبون بعد'
                  : 'No customer location pinned yet'}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr
                  ? 'اضغط على أي مكان بالخريطة، أو استخدم زر "رفع / لصق موقع مرسل" أو "أخذ موقعي الحالي GPS".'
                  : 'Click anywhere on the map, paste a shared Maps URL, or capture live GPS.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Customer Coordinates & Mast Height */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate">{customerPin.label}</span>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300" dir="ltr">
                    {customerPin.lat.toFixed(5)}, {customerPin.lng.toFixed(5)}
                  </span>
                </div>
                <label className="flex items-center justify-between gap-3 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  <span>{isAr ? 'ارتفاع ماست الزبون (متر):' : 'Customer Mast Height (m):'}</span>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={customerPin.mastHeightM}
                    onChange={(e) =>
                      setCustomerPin((prev) =>
                        prev ? { ...prev, mastHeightM: Math.max(1, Math.min(40, Number(e.target.value) || 6)) } : prev
                      )
                    }
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>

              {/* Best Recommended Tower Banner */}
              {bestResult && (
                <div
                  data-testid="best-tower-verdict"
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    bestResult.viable
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/45 dark:text-emerald-100'
                      : 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-500/40 dark:bg-rose-950/45 dark:text-rose-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold">
                      {bestResult.viable
                        ? isAr
                          ? `أفضل برج: ${bestResult.tower.name} — يمشي الحال 🟢`
                          : `Best Tower: ${bestResult.tower.name} — Viable 🟢`
                        : isAr
                        ? 'ما بيمشي الحال حالياً 🔴'
                        : 'Not Viable Right Now 🔴'}
                    </span>
                    <span className="font-mono text-[11px] font-bold" dir="ltr">
                      {formatDistanceLabel(bestResult.distanceM)}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold leading-relaxed">
                    {isAr ? bestResult.summaryAr : bestResult.summaryEn}
                  </p>
                  {bestResult.viable && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-bold">
                      <span className="rounded-md bg-white/85 border border-emerald-200 dark:bg-slate-900/80 dark:border-emerald-500/40 dark:text-emerald-200 px-2 py-0.5">
                        {isAr ? 'اتجاه التوجيه:' : 'Azimuth:'} {Math.round(bestResult.bearingFromCustomerToTowerDeg)}° ({isAr ? bestResult.cardinalAr : bestResult.cardinalEn})
                      </span>
                      <span className="rounded-md bg-white/85 border border-emerald-200 dark:bg-slate-900/80 dark:border-emerald-500/40 dark:text-emerald-200 px-2 py-0.5">
                        {bestResult.recommendedDish}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Terrain Profile Chart for focused tower */}
              {focusedResult && <LosProfileChart result={focusedResult} lang={lang} />}

              {/* All Towers Evaluation List */}
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  {isAr ? 'مقارنة جميع الأبراج:' : 'All Towers Evaluation:'}
                </p>
                {feasibilityResults.map((res) => {
                  const selected = focusedResult?.tower.id === res.tower.id;
                  return (
                    <button
                      key={res.tower.id}
                      type="button"
                      onClick={() => setSelectedTowerId(res.tower.id)}
                      className={`w-full text-start rounded-xl border p-2.5 transition cursor-pointer ${
                        selected
                          ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/35'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                        <span className="truncate text-slate-900 dark:text-slate-100">{res.tower.name}</span>
                        <span className={res.viable ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                          {res.viable
                            ? isAr
                              ? 'يمشي الحال 🟢'
                              : 'Viable 🟢'
                            : isAr
                            ? 'ما بيمشي الحال 🔴'
                            : 'Blocked 🔴'}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {formatDistanceLabel(res.distanceM)} · {Math.round(res.bearingFromCustomerToTowerDeg)}° ({isAr ? res.cardinalAr : res.cardinalEn})
                        {!res.viable && res.los.blocked && (
                          <span className="text-rose-700 dark:text-rose-300 font-bold">
                            {' '}
                            · +{res.los.extraMastMetersNeeded}m {isAr ? 'ماست' : 'mast'}
                          </span>
                        )}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Towers Directory & Backhaul Links List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 noc-glass rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {isAr ? `قائمة الأبراج (${towers.length})` : `ISP Towers (${towers.length})`}
            </h4>
            {!readOnly && (
              <button
                type="button"
                onClick={() =>
                  setEditingTower({
                    id: `tower-${Date.now()}`,
                    name: isAr ? 'برج جديد' : 'New Tower',
                    lat: SYRIA_DEFAULT_CENTER[0],
                    lng: SYRIA_DEFAULT_CENTER[1],
                    heightM: 25,
                    radiusKm: 6,
                    azimuthDeg: 0,
                    beamwidthDeg: 120,
                    frequencyGhz: 5.8,
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isAr ? 'إضافة برج' : 'Add Tower'}</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 text-start">{isAr ? 'الاسم' : 'Name'}</th>
                  <th className="px-3 py-2 text-start">{isAr ? 'الارتفاع' : 'Height'}</th>
                  <th className="px-3 py-2 text-start">{isAr ? 'المدى' : 'Radius'}</th>
                  <th className="px-3 py-2 text-start">{isAr ? 'السيكتور' : 'Sector'}</th>
                  <th className="px-3 py-2 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {towers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-3 py-2 font-bold text-slate-900 dark:text-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTowerId(t.id);
                          flyToLocation(t.lat, t.lng, 14);
                        }}
                        className="hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer text-start"
                      >
                        {t.name}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-200">{t.heightM} m</td>
                    <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-200">{t.radiusKm} km</td>
                    <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-200">
                      {t.beamwidthDeg === 360 ? '360° Omni' : `${t.azimuthDeg}° / ${t.beamwidthDeg}°`}
                    </td>
                    <td className="px-3 py-2 text-end">
                      {!readOnly && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingTower(t)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            {isAr ? 'تعديل' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTower(t.id)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="noc-glass rounded-2xl p-4 space-y-3">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {isAr ? `روابط الـ PtP (${links.length})` : `PtP Backhaul Links (${links.length})`}
          </h4>
          {links.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'لا توجد روابط مسجلة بين الأبراج.' : 'No PtP backhaul links configured.'}
            </p>
          ) : (
            <div className="space-y-2">
              {links.map((lk) => {
                const a = towers.find((t) => t.id === lk.fromTowerId);
                const b = towers.find((t) => t.id === lk.toTowerId);
                if (!a || !b) return null;
                const d = (haversineDistanceMeters(a.lat, a.lng, b.lat, b.lng) / 1000).toFixed(2);
                return (
                  <div
                    key={lk.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/75 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {a.name} ↔ {b.name}
                      </p>
                      <p className="text-[10px] text-slate-600 dark:text-slate-300 font-mono" dir="ltr">
                        {lk.label} · {d} km
                      </p>
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setLinks((prev) => prev.filter((x) => x.id !== lk.id))}
                        className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Import Location Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleImportSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {isAr ? 'رفع / لصق موقع مرسل (WhatsApp / Google Maps)' : 'Import Shared Location URL or Coordinates'}
              </h4>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={3}
              dir="ltr"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="https://maps.google.com/?q=35.8123,36.3245  OR  35.8123, 36.3245"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 outline-none focus:border-sky-500"
            />
            {importError && <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{importError}</p>}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
              >
                {isAr ? 'تحديد وتحليل الموقع ✅' : 'Pin & Analyze ✅'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Tower Modal */}
      {editingTower && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveTower}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {isAr ? 'إعدادات البرج والسيكتور' : 'Tower & Sector Settings'}
              </h4>
              <button
                type="button"
                onClick={() => setEditingTower(null)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">{isAr ? 'اسم البرج' : 'Tower Name'}</span>
                <input
                  type="text"
                  required
                  value={editingTower.name}
                  onChange={(e) => setEditingTower({ ...editingTower, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">Latitude</span>
                <input
                  type="number"
                  step="any"
                  required
                  dir="ltr"
                  value={editingTower.lat}
                  onChange={(e) => setEditingTower({ ...editingTower, lat: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">Longitude</span>
                <input
                  type="number"
                  step="any"
                  required
                  dir="ltr"
                  value={editingTower.lng}
                  onChange={(e) => setEditingTower({ ...editingTower, lng: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">{isAr ? 'ارتفاع البرج (متر)' : 'Height (m)'}</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={editingTower.heightM}
                  onChange={(e) => setEditingTower({ ...editingTower, heightM: Math.max(1, Number(e.target.value) || 20) })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">{isAr ? 'نصف قطر التغطية (كم)' : 'Coverage Radius (km)'}</span>
                <input
                  type="number"
                  min={0.5}
                  max={50}
                  step="0.5"
                  value={editingTower.radiusKm}
                  onChange={(e) => setEditingTower({ ...editingTower, radiusKm: Math.max(0.5, Number(e.target.value) || 5) })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">{isAr ? 'زاوية التوجيه (Azimuth °)' : 'Sector Azimuth (°)'}</span>
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={editingTower.azimuthDeg}
                  onChange={(e) => setEditingTower({ ...editingTower, azimuthDeg: Math.max(0, Math.min(360, Number(e.target.value) || 0)) })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">{isAr ? 'عرض السيكتور (Beamwidth)' : 'Beamwidth'}</span>
                <select
                  value={editingTower.beamwidthDeg}
                  onChange={(e) =>
                    setEditingTower({
                      ...editingTower,
                      beamwidthDeg: Number(e.target.value) as SectorBeamwidthDeg,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 px-3 py-2 font-mono"
                >
                  <option value={60}>60°</option>
                  <option value={90}>90°</option>
                  <option value={120}>120°</option>
                  <option value={360}>360° (Omni)</option>
                </select>
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTower(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
              >
                {isAr ? 'حفظ البرج ✅' : 'Save Tower ✅'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Technician Field Maintenance Tickets linked to Customer Pins */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {isAr ? 'تذاكر الصيانة الميدانية المرتبطة بدبابيس الزبائن' : 'Technician Field Maintenance Tickets'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              {isAr
                ? 'اربط أي تذكرة فني مباشرةً بإحداثيات دبوس الزبون المحدد على الخريطة.'
                : 'Attach field technician tickets directly to the pinned customer coordinates.'}
            </p>
          </div>
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300">
            {fieldTickets.filter((t) => !t.done).length} {isAr ? 'مفتوحة' : 'open'}
          </span>
        </div>

        {!readOnly && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!customerPin) return;
              const name = (ticketCustomer || customerPin.label || (isAr ? 'مشترك ميداني' : 'Customer')).trim();
              const note = (ticketNote || (isAr ? 'فحص صحن ومحاذاة إشارة' : 'Align dish & check signal')).trim();
              setFieldTickets((prev) => [
                {
                  id: `tkt-${Date.now()}`,
                  customer: name,
                  note,
                  lat: customerPin.lat,
                  lng: customerPin.lng,
                  done: false,
                  createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                },
                ...prev,
              ]);
              setTicketCustomer('');
              setTicketNote('');
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            <input
              type="text"
              value={ticketCustomer}
              onChange={(e) => setTicketCustomer(e.target.value)}
              placeholder={isAr ? 'اسم الزبون' : 'Customer name'}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
            <input
              type="text"
              value={ticketNote}
              onChange={(e) => setTicketNote(e.target.value)}
              placeholder={isAr ? 'وصف العطل / التوجيه المطلوب' : 'Issue / alignment task'}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!customerPin}
              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-45 cursor-pointer"
            >
              {isAr ? 'إنشاء تذكرة عند الدبوس 📌' : 'Create Ticket at Pin 📌'}
            </button>
          </form>
        )}

        {fieldTickets.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {fieldTickets.map((t) => (
              <div
                key={t.id}
                className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs ${
                  t.done
                    ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/35 dark:bg-emerald-950/35'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/75'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className={`font-extrabold ${t.done ? 'line-through text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                    {t.customer}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{t.note}</p>
                  <button
                    type="button"
                    onClick={() => mapRef.current?.flyTo([t.lat, t.lng], 18)}
                    className="font-mono text-[10.5px] font-bold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    dir="ltr"
                  >
                    {t.lat.toFixed(5)}, {t.lng.toFixed(5)} ↗
                  </button>
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFieldTickets((prev) =>
                          prev.map((item) => (item.id === t.id ? { ...item, done: !item.done } : item))
                        )
                      }
                      className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[10.5px] font-bold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/60 cursor-pointer"
                    >
                      {t.done ? 'إعادة' : 'إنجاز ✓'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFieldTickets((prev) => prev.filter((item) => item.id !== t.id))}
                      aria-label="Delete ticket"
                      className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/60 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
