import type { ModuleId } from '../types/mikrocore';

export type TutorialCategory =
  | 'all'
  | 'cloud_vpn'
  | 'mikrotik_nth'
  | 'wireless_mimosa'
  | 'radius_vouchers'
  | 'ftth_olt'
  | 'tower_map'
  | 'cisco_pfsense'
  | 'permissions_lab';

export type TutorialUiTheme =
  | 'winbox'
  | 'mimosa'
  | 'ubiquiti'
  | 'radius'
  | 'ftth'
  | 'tower_map'
  | 'cisco'
  | 'pfsense'
  | 'huawei'
  | 'cloud_app'
  | 'visual_lab'
  | 'permissions'
  | 'hotspot';

export interface TutorialMockField {
  id: string;
  label: string;
  value: string;
  hint?: string;
  status?: 'neutral' | 'ok' | 'warn' | 'accent';
}

export interface TutorialMockRow {
  id: string;
  cols: string[];
  status?: 'neutral' | 'ok' | 'warn' | 'accent';
}

export interface TutorialSignalMeter {
  label: string;
  fromDbm: number;
  toDbm: number;
  fromPhyMbps: number;
  toPhyMbps: number;
  freqLabel: string;
}

export interface TutorialStep {
  id: string;
  titleAr: string;
  captionAr: string;
  durationSec: number;
  windowTitle: string;
  breadcrumb: string;
  sidebarItems: string[];
  activeSidebarIndex: number;
  focusTargetId: string;
  focusLabelAr: string;
  cursorX: number;
  cursorY: number;
  statusBadgeAr: string;
  statusTone: 'ok' | 'warn' | 'info' | 'danger';
  actionButtonText?: string;
  fields?: TutorialMockField[];
  tableHeaders?: string[];
  tableRows?: TutorialMockRow[];
  terminalLines?: string[];
  signalMeter?: TutorialSignalMeter;
}

export interface VideoTutorial {
  id: string;
  titleAr: string;
  category: Exclude<TutorialCategory, 'all'>;
  summaryAr: string;
  uiTheme: TutorialUiTheme;
  badgeAr: string;
  relatedModules: ModuleId[];
  relatedSubKeys?: string[];
  copyScriptTitle?: string;
  copyScript?: string;
  steps: TutorialStep[];
}

export interface CustomVideoLink {
  id: string;
  titleAr: string;
  category: Exclude<TutorialCategory, 'all'>;
  url: string;
  descriptionAr: string;
  createdAt: string;
}

export interface TutorialCategoryMeta {
  id: TutorialCategory;
  labelAr: string;
}

export const TUTORIAL_CATEGORIES: TutorialCategoryMeta[] = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'cloud_vpn', labelAr: 'الربط السحابي ودمج السيرفر' },
  { id: 'mikrotik_nth', labelAr: 'MikroTik & دمج NTH' },
  { id: 'wireless_mimosa', labelAr: 'Mimosa & Ubiquiti الصحون' },
  { id: 'radius_vouchers', labelAr: 'الراديوس والبطاقات' },
  { id: 'ftth_olt', labelAr: 'الألياف الضوئية FTTH & OLT' },
  { id: 'tower_map', labelAr: 'خريطة الأبراج' },
  { id: 'cisco_pfsense', labelAr: 'Cisco & pfSense' },
  { id: 'permissions_lab', labelAr: 'الصلاحيات والمحاكي' },
];

export const CUSTOM_VIDEO_STORAGE_KEY = 'mikrocore_custom_video_tutorials_v1';

interface RawStepSpec {
  t: string;
  c: string;
  w: string;
  b: string;
  f?: string;
  fl?: string;
  x?: number;
  y?: number;
  st?: string;
  tone?: TutorialStep['statusTone'];
  btn?: string;
  fields?: [string, string, TutorialMockField['status']?][];
  th?: string[];
  tr?: string[][];
  term?: string[];
  meter?: TutorialSignalMeter;
  sb?: string[];
  sbIdx?: number;
  dur?: number;
}

function buildSteps(prefix: string, defaultSb: string[], specs: RawStepSpec[]): TutorialStep[] {
  return specs.map((s, idx) => ({
    id: `${prefix}-${idx + 1}`,
    titleAr: `${idx + 1}. ${s.t}`,
    captionAr: s.c,
    durationSec: s.dur ?? 5,
    windowTitle: s.w,
    breadcrumb: s.b,
    sidebarItems: s.sb ?? defaultSb,
    activeSidebarIndex: s.sbIdx ?? Math.min(idx, (s.sb ?? defaultSb).length - 1),
    focusTargetId: s.f ?? (s.meter ? 'signal_meter' : s.term ? 'term-line' : s.btn ? 'btn-action' : s.tr ? 'row-1' : 'f1'),
    focusLabelAr: s.fl ?? s.t,
    cursorX: s.x ?? (s.btn ? 74 : s.term ? 46 : s.meter ? 58 : 54),
    cursorY: s.y ?? (s.btn ? 78 : s.meter ? 48 : s.f === 'f2' ? 46 : s.f === 'f3' ? 58 : 36),
    statusBadgeAr: s.st ?? 'نشط',
    statusTone: s.tone ?? 'info',
    actionButtonText: s.btn,
    fields: s.fields?.map((fd, fi) => ({
      id: `f${fi + 1}`,
      label: fd[0],
      value: fd[1],
      status: fd[2] ?? (fi === 0 ? 'accent' : 'ok'),
    })),
    tableHeaders: s.th,
    tableRows: s.tr?.map((cols, ri) => ({
      id: `row-${ri + 1}`,
      cols,
      status: ri === 0 ? 'ok' : 'neutral',
    })),
    terminalLines: s.term,
    signalMeter: s.meter,
  }));
}

export const VIDEO_TUTORIALS_CATALOG: VideoTutorial[] = [
  /* ---------------------------------------------------------------------- */
  /* 1. دمج خطوط NTH التوربيني بدون VPS — 12 STEPS                          */
  /* ---------------------------------------------------------------------- */
  {
    id: 'ismaeil_nth_lb',
    titleAr: 'دمج خطوط NTH التوربيني بدون VPS (WinBox 4 — 12 خطوة كاملة)',
    category: 'mikrotik_nth',
    summaryAr: 'شرح كامل من الألف إلى الياء داخل WinBox 4: تسمية المنافذ، العناوين، DNS، جداول FIB، قواعد Mangle و NTH و STICKY-HTTPS، Routes Failover، و NAT + تعطيل FastTrack وفحص 500 Mbps.',
    uiTheme: 'winbox',
    badgeAr: 'WinBox 4 · 12 خطوة',
    relatedModules: ['ismaeil_lb', 'mikrotik_workspace'],
    relatedSubKeys: ['load_balancing'],
    copyScriptTitle: 'سكريبت كامل لدمج خطين بطريقة NTH + STICKY-HTTPS + Auto-Failover (RouterOS v7)',
    copyScript: `/interface list add name=LAN
/interface list member add list=LAN interface=LAN
/ip address
add address=192.168.1.2/24 interface=WAN1
add address=192.168.2.2/24 interface=WAN2
add address=10.10.10.1/24 interface=LAN
/ip dns set servers=8.8.8.8,1.1.1.1 allow-remote-requests=yes
/routing table
add name=to-WAN1 fib
add name=to-WAN2 fib
/ip firewall mangle
add chain=input in-interface=WAN1 action=mark-connection new-connection-mark=WAN1_conn passthrough=yes
add chain=input in-interface=WAN2 action=mark-connection new-connection-mark=WAN2_conn passthrough=yes
add chain=prerouting in-interface-list=LAN connection-state=new nth=2,1 action=mark-connection new-connection-mark=WAN1_conn passthrough=yes
add chain=prerouting in-interface-list=LAN connection-state=new nth=2,2 action=mark-connection new-connection-mark=WAN2_conn passthrough=yes
add chain=prerouting in-interface-list=LAN protocol=tcp dst-port=443 action=mark-connection new-connection-mark=WAN1_conn passthrough=yes comment="STICKY-HTTPS"
add chain=prerouting in-interface-list=LAN connection-mark=WAN1_conn action=mark-routing new-routing-mark=to-WAN1 passthrough=no
add chain=prerouting in-interface-list=LAN connection-mark=WAN2_conn action=mark-routing new-routing-mark=to-WAN2 passthrough=no
/ip route
add dst-address=0.0.0.0/0 gateway=192.168.1.1 routing-table=to-WAN1 check-gateway=ping distance=1
add dst-address=0.0.0.0/0 gateway=192.168.2.1 routing-table=to-WAN2 check-gateway=ping distance=1
/ip firewall nat
add chain=srcnat out-interface=WAN1 action=masquerade
add chain=srcnat out-interface=WAN2 action=masquerade`,
    steps: buildSteps('nth', ['Interfaces', 'Addresses', 'Mangle', 'Routes'], [
      {
        t: 'تسمية المنافذ داخل Interfaces (WAN1, WAN2, LAN)',
        c: 'افتح WinBox 4 ثم قائمة Interfaces وقم بتسمية المنافذ بوضوح إلى WAN1 و WAN2 و LAN لتفادي أي خطأ لاحقاً.',
        w: 'WinBox 4 — Interfaces',
        b: 'Interfaces / Interface',
        th: ['Name', 'Type', 'State'],
        tr: [
          ['WAN1', 'ether1 (ISP 1)', 'R Running'],
          ['WAN2', 'ether2 (ISP 2)', 'R Running'],
          ['LAN', 'bridge-LAN', 'R Running'],
        ],
        fl: 'سمِّ المنافذ WAN1 / WAN2 / LAN',
        st: 'Interfaces Ready',
      },
      {
        t: 'إنشاء Interface List وإضافة LAN',
        c: 'انتقل لتبويب Interface List وأضف قائمة باسم LAN ثم ضم جسر المشتركين LAN داخلها لتسهيل تطبيق قواعد Mangle.',
        w: 'WinBox 4 — Interface List',
        b: 'Interfaces / Interface List',
        f: 'f2',
        fields: [
          ['List Name', 'LAN'],
          ['Member Interface', 'LAN (bridge-LAN)', 'accent'],
          ['Comment', 'All Subscribers'],
        ],
        fl: 'أضف LAN إلى Interface List',
        btn: 'Apply & OK',
      },
      {
        t: 'إضافة عنوان IP للخط الأول WAN1',
        c: 'افتح IP -> Addresses واضغط + New لإدخال عنوان IP الخاص بالخط الأول على المنفذ WAN1.',
        w: 'WinBox 4 — IP -> Addresses',
        b: 'IP / Addresses / New',
        f: 'f1',
        fields: [
          ['Address', '192.168.1.2/24', 'accent'],
          ['Network', '192.168.1.0'],
          ['Interface', 'WAN1'],
        ],
        fl: 'إدخال IP خط WAN1',
        btn: 'OK',
      },
      {
        t: 'إضافة عنوان IP للخط الثاني WAN2',
        c: 'اضغط + New مجدداً لإدخال عنوان IP الخاص بالخط الثاني WAN2 ضمن رينج منفصل تماماً عن الخط الأول.',
        w: 'WinBox 4 — IP -> Addresses',
        b: 'IP / Addresses / New',
        f: 'f1',
        fields: [
          ['Address', '192.168.2.2/24', 'accent'],
          ['Network', '192.168.2.0'],
          ['Interface', 'WAN2'],
        ],
        fl: 'إدخال IP خط WAN2',
        btn: 'OK',
      },
      {
        t: 'إضافة عنوان بوابة المشتركين LAN (10.10.10.1/24)',
        c: 'أضف عنوان الشبكة الداخلية للمشتركين 10.10.10.1/24 على الواجهة LAN ليعمل كـ Gateway موحد لجميع الزبائن.',
        w: 'WinBox 4 — IP -> Addresses',
        b: 'IP / Addresses / New',
        f: 'f1',
        fields: [
          ['Address', '10.10.10.1/24', 'accent'],
          ['Network', '10.10.10.0'],
          ['Interface', 'LAN'],
        ],
        fl: 'بوابة المشتركين 10.10.10.1/24',
        btn: 'OK',
      },
      {
        t: 'ضبط IP -> DNS (8.8.8.8, 1.1.1.1)',
        c: 'افتح IP -> DNS وأضف خادمي Google و Cloudflare وفعّل Allow Remote Requests لضمان استجابة تصفح فورية.',
        w: 'WinBox 4 — IP -> DNS Settings',
        b: 'IP / DNS / Settings',
        f: 'f1',
        fields: [
          ['Servers', '8.8.8.8, 1.1.1.1', 'accent'],
          ['Allow Remote Requests', 'Enabled ✓'],
          ['Cache Size', '4096 KiB'],
        ],
        fl: 'فعّل Allow Remote Requests',
        btn: 'Apply',
      },
      {
        t: 'إنشاء جداول التوجيه Routing -> Tables (FIB)',
        c: 'في RouterOS v7 أنشئ جدولين باسم to-WAN1 و to-WAN2 مع تفعيل خيار FIB في كليهما لتوجيه كل خط مستقلاً.',
        w: 'WinBox 4 — Routing -> Tables',
        b: 'Routing / Tables',
        th: ['Name', 'FIB', 'Comment'],
        tr: [
          ['to-WAN1', '✓ Enabled', 'WAN1 Routing Table'],
          ['to-WAN2', '✓ Enabled', 'WAN2 Routing Table'],
        ],
        fl: 'تأكد من تفعيل FIB للجدولين',
        st: 'FIB Active',
        tone: 'ok',
      },
      {
        t: 'Firewall -> Mangle: وسم اتصالات الخطوط الداخلة',
        c: 'أضف قواعد Mangle بـ chain=input لوسم أي اتصال قادم عبر WAN1 أو WAN2 لضمان عودة الرد من نفس الخط.',
        w: 'WinBox 4 — Firewall -> Mangle',
        b: 'IP / Firewall / Mangle',
        th: ['Chain', 'In. Interface', 'New Mark'],
        tr: [
          ['input', 'WAN1', 'WAN1_conn'],
          ['input', 'WAN2', 'WAN2_conn'],
        ],
        fl: 'وسم الاتصالات القادمة من كل WAN',
      },
      {
        t: 'Mangle: قواعد توزيع الأحمال NTH=2,1 و NTH=2,2',
        c: 'أضف قاعدتي NTH لوسم الاتصالات الجديدة القادمة من LAN بالتساوي بين WAN1 و WAN2 للحصول على دمج توربيني بدون VPS.',
        w: 'WinBox 4 — Firewall -> Mangle (NTH)',
        b: 'IP / Firewall / Mangle',
        th: ['Chain', 'NTH', 'Action'],
        tr: [
          ['prerouting', 'nth=2,1 new', 'mark: WAN1_conn'],
          ['prerouting', 'nth=2,2 new', 'mark: WAN2_conn'],
        ],
        fl: 'توزيع متساوٍ بقاعدة NTH',
        st: 'NTH Balanced',
        tone: 'ok',
      },
      {
        t: 'Mangle: حماية STICKY-HTTPS (المنفذ 443)',
        c: 'أضف قاعدة STICKY-HTTPS على المنفذ TCP 443 لتثبيت جلسات البنوك وتسجيل الدخول على خط واحد ومنع الفصل المفاجئ.',
        w: 'WinBox 4 — Firewall -> Mangle (STICKY)',
        b: 'IP / Firewall / Mangle',
        f: 'f2',
        fields: [
          ['Chain / Protocol', 'prerouting / tcp'],
          ['Dst. Port', '443 (STICKY-HTTPS)', 'accent'],
          ['Action', 'mark-connection -> WAN1_conn'],
        ],
        fl: 'حماية جلسات البنوك و HTTPS',
        st: 'STICKY Protected',
        tone: 'ok',
      },
      {
        t: 'IP -> Routes: مسارات موزونة + check-gateway=ping',
        c: 'اربط كل routing-table ببوابة خطه وفعّل check-gateway=ping للتحويل التلقائي Auto-Failover فور انقطاع أي خط.',
        w: 'WinBox 4 — IP -> Routes',
        b: 'IP / Routes / Routes',
        th: ['Dst. Address', 'Gateway', 'Table / Check'],
        tr: [
          ['0.0.0.0/0', '192.168.1.1', 'to-WAN1 · ping 🟢'],
          ['0.0.0.0/0', '192.168.2.1', 'to-WAN2 · ping 🟢'],
        ],
        fl: 'Auto-Failover مفعل بـ ping',
        st: 'Failover Active 🟢',
        tone: 'ok',
      },
      {
        t: 'NAT Masquerade + تعطيل FastTrack + فحص 500 Mbps',
        c: 'فعّل srcnat masquerade لـ WAN1 و WAN2 وعطّل قاعدة FastTrack ثم اختبر السرعة الكاملة لتصل إلى 500 Mbps مدمجة!',
        w: 'WinBox 4 — Firewall -> NAT & Speedtest',
        b: 'IP / Firewall / NAT / Speedtest',
        th: ['Rule', 'Interface', 'Status'],
        tr: [
          ['srcnat masquerade', 'WAN1', '✓ Active'],
          ['srcnat masquerade', 'WAN2', '✓ Active'],
          ['FastTrack rule', 'all', '✗ Disabled'],
        ],
        meter: {
          label: 'Live Combined Speedtest (WAN1 + WAN2)',
          fromDbm: -68,
          toDbm: -50,
          fromPhyMbps: 180,
          toPhyMbps: 500,
          freqLabel: '500 Mbps Combined 🟢',
        },
        fl: 'السرعة المدمجة وصلت 500 Mbps!',
        st: '500 Mbps 🟢',
        tone: 'ok',
        dur: 7,
      },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 2. ربط ودمج البرنامج بالسيرفر السحابي & VPN — 10 STEPS                 */
  /* ---------------------------------------------------------------------- */
  {
    id: 'cloud_agent_vpn_radius',
    titleAr: 'ربط ودمج البرنامج بالسيرفر السحابي & VPN (10 خطوات كاملة)',
    category: 'cloud_vpn',
    summaryAr: 'من نسخ أمر Cloud Agent، تشغيله في WinBox 4، تفعيل Scripts/Scheduler، ربط VPN بضغطة واحدة، حتى فتح أجهزة Neighbors عن بُعد.',
    uiTheme: 'cloud_app',
    badgeAr: 'سحابة + VPN · 10 خطوات',
    relatedModules: ['connection', 'vpn_l2tp'],
    relatedSubKeys: ['cloud_agent', 'vpn_tunnel', 'cpe_portal'],
    copyScriptTitle: 'أوامر التحقق من ربط Cloud Agent ونفق VPN',
    copyScript: `/system scheduler print where name~"mikrocore"
/interface l2tp-client print detail where name~"MikroCore"
/ip neighbor print detail`,
    steps: buildSteps('cv', ['الربط السحابي', 'ربط VPN', 'الأجهزة', 'السجل'], [
      {
        t: 'نسخ سكريبت إعداد Cloud Agent من التطبيق',
        c: 'من قسم الربط السحابي في Shaban MikroCore اضغط نسخ أمر الربط السحابي الجاهز لراوترك.',
        w: 'Shaban MikroCore — الربط السحابي',
        b: 'الربط السحابي / Cloud Server Agent',
        fields: [
          ['السيرفر السحابي', '204.152.220.44', 'accent'],
          ['نوع الربط', 'Secure Cloud Agent'],
          ['الحالة', 'جاهز للنسخ', 'warn'],
        ],
        btn: 'نسخ سكريبت Cloud Agent',
        fl: 'انسخ سكريبت الربط السحابي',
      },
      {
        t: 'فتح WinBox 4 -> New Terminal',
        c: 'افتح برنامج WinBox 4 ثم اضغط من القائمة الجانبية على New Terminal لفتح سطر الأوامر.',
        w: 'WinBox 4 — New Terminal',
        b: 'New Terminal',
        term: [
          '[admin@Shaban-Core] > # Ready to paste Cloud Agent script',
          '[admin@Shaban-Core] > ',
        ],
        fl: 'افتح شاشة New Terminal',
      },
      {
        t: 'لصق السكريبت وتشغيله بالضغط على Enter',
        c: 'الصق السطر المنسوخ داخل New Terminal واضغط Enter لتثبيت وكيل المراقبة بدون إعادة تشغيل الراوتر.',
        w: 'WinBox 4 — New Terminal',
        b: 'New Terminal / Running',
        term: [
          '[admin@Shaban-Core] > /system scheduler add name="mikrocore-agent" interval=1m ...',
          '[admin@Shaban-Core] > # Executing setup & first cloud heartbeat...',
          'SUCCESS: Connected to Shaban MikroCore Cloud!',
        ],
        fl: 'الصق الأمر واضغط Enter',
        st: 'تم التنفيذ ✓',
        tone: 'ok',
      },
      {
        t: 'التأكد من تفعيل System -> Scripts / Scheduler',
        c: 'افتح System -> Scheduler في WinBox 4 للتحقق من ظهور مهمة mikrocore-agent بحالة نشطة وتعمل كل دقيقة.',
        w: 'WinBox 4 — System -> Scheduler',
        b: 'System / Scheduler',
        th: ['Name', 'Interval', 'Run Count'],
        tr: [
          ['mikrocore-agent', '00:01:00', '1 (Active 🟢)'],
          ['mikrocore-sync', '00:05:00', '1 (Active 🟢)'],
        ],
        fl: 'المهام مجدولة وتعمل تلقائياً',
        st: 'Scheduler Active',
        tone: 'ok',
      },
      {
        t: 'الضغط على زر «ربط VPN» بضغطة واحدة',
        c: 'ارجع إلى تبويب ربط VPN لميكروتك داخل التطبيق واضغط زر ربط VPN لإنشاء النفق المشفر تلقائياً.',
        w: 'Shaban MikroCore — ربط VPN لميكروتك',
        b: 'الربط السحابي / VPN Tunnel',
        fields: [
          ['السيرفر', '204.152.220.44', 'accent'],
          ['الراوتر', 'Shaban-Core'],
          ['حالة النفق', 'جاري الإرسال والتشغيل...', 'warn'],
        ],
        btn: 'ربط VPN الآن',
        fl: 'اضغط ربط VPN بضغطة واحدة',
      },
      {
        t: 'التحقق من حالة MikroCore-VPN (R Running) في WinBox 4',
        c: 'افتح Interfaces في WinBox 4 وتأكد من ظهور حرف R بجانب واجهة MikroCore-VPN للدلالة على نجاح الاتصال.',
        w: 'WinBox 4 — Interfaces (MikroCore-VPN)',
        b: 'Interfaces / L2TP Client',
        th: ['Name', 'Type', 'State'],
        tr: [
          ['MikroCore-VPN', 'L2TP Client', 'R (Running) 🟢'],
          ['WAN1-ether1', 'Ethernet', 'R (Running)'],
        ],
        fl: 'ظهور R (Running) يؤكد نجاح الـ VPN',
        st: 'R Running 🟢',
        tone: 'ok',
      },
      {
        t: 'التحقق من Firewall -> NAT Masquerade للنفق',
        c: 'تحقق من وجود قاعدة masquerade في Firewall -> NAT لتمرير طلبات الإدارة بسلاسة نحو الأجهزة الداخلية.',
        w: 'WinBox 4 — Firewall -> NAT',
        b: 'IP / Firewall / NAT',
        th: ['Chain', 'Out Interface', 'Action'],
        tr: [
          ['srcnat', 'LAN-bridge', 'masquerade ✓'],
          ['srcnat', 'WAN1-ether1', 'masquerade ✓'],
        ],
        fl: 'NAT جاهز لتمرير التصفح عن بُعد',
        st: 'NAT OK',
        tone: 'ok',
      },
      {
        t: 'فتح IP -> Neighbors لعرض الأجهزة المجاورة',
        c: 'افتح قائمة IP -> Neighbors داخل WinBox 4 أو التطبيق لاكتشاف جميع صحون Ubiquiti و Mimosa والسويتشات.',
        w: 'WinBox 4 — IP -> Neighbors',
        b: 'IP / Neighbors',
        th: ['Identity', 'Address', 'Platform'],
        tr: [
          ['Mimosa-C5c-East', '10.10.20.25', 'Mimosa C5c'],
          ['PowerBeam-North', '10.10.20.12', 'airOS 8'],
        ],
        fl: 'ظهور جميع الأجهزة المتصلة',
      },
      {
        t: 'الضغط على زر «فتح الجهاز 🌐»',
        c: 'من لوحة الأجهزة المكتشفة في Shaban MikroCore اضغط «فتح الجهاز 🌐» لفتح بوابة الإدارة الآمنة.',
        w: 'Shaban MikroCore — الأجهزة المكتشفة',
        b: 'المراقبة الحية / بوابة الزبائن',
        th: ['الجهاز', 'IP الداخلي', 'الإجراء'],
        tr: [
          ['Mimosa-C5c-East', '10.10.20.25', 'فتح الجهاز 🌐'],
          ['PowerBeam-North', '10.10.20.12', 'فتح الجهاز 🌐'],
        ],
        btn: 'فتح الجهاز 🌐',
        fl: 'اضغط لفتح واجهة الجهاز عن بُعد',
      },
      {
        t: 'الوصول إلى واجهة الصحن أو الراوتر عن بُعد بنجاح',
        c: 'تم فتح واجهة إدارة الجهاز الداخلية عبر النفق المشفر دون الحاجة لـ Public IP حقيقي في البرج!',
        w: 'Shaban MikroCore — Remote Access Active',
        b: 'بوابة الإدارة / متصل عن بُعد',
        fields: [
          ['الجهاز المفتوح', 'Mimosa-C5c-East (10.10.20.25)', 'accent'],
          ['القناة', 'VPN Tunnel 204.152.220.44'],
          ['الحالة', 'متصل بالـ VPN 🟢', 'ok'],
        ],
        fl: 'إدارة كاملة عن بُعد بدون IP حقيقي',
        st: 'متصل بنجاح 🟢',
        tone: 'ok',
      },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 3. صحون Ubiquiti PowerBeam / LiteBeam airOS 8 — 11 STEPS              */
  /* ---------------------------------------------------------------------- */
  {
    id: 'ubiquiti_airos',
    titleAr: 'صحون Ubiquiti PowerBeam / LiteBeam airOS 8 (11 خطوة كاملة)',
    category: 'wireless_mimosa',
    summaryAr: 'إعداد كامل من الدخول على 192.168.1.20، تبويب Wireless، Wireless Mode، PTP Mode، SSID، عرض القناة، التردد، الطاقة، WPA2-AES، Save Changes، ومؤشرات Dashboard.',
    uiTheme: 'ubiquiti',
    badgeAr: 'airOS 8 · 11 خطوة',
    relatedModules: ['ubiquiti_pro'],
    copyScriptTitle: 'قائمة فحص سريعة لصحن Ubiquiti airOS 8',
    copyScript: `1. Login: https://192.168.1.20 (ubnt / ubnt)
2. Wireless Mode: Access Point PtMP (or Station PtMP)
3. Enable PTP Mode & WDS Transparent Bridge
4. Match SSID + WPA2-AES Passphrase exactly
5. Target Local/Remote Signal: -52/-53 dBm, CINR +41 dB`,
    steps: buildSteps('ub', ['Dashboard', 'Wireless', 'Network', 'Services'], [
      {
        t: 'تسجيل الدخول إلى 192.168.1.20',
        c: 'افتح المتصفح على https://192.168.1.20 وأدخل اسم المستخدم ubnt وكلمة المرور للوصول إلى واجهة airOS 8.',
        w: 'airOS 8 — Login',
        b: 'Login / 192.168.1.20',
        f: 'f1',
        fields: [
          ['Username', 'ubnt', 'accent'],
          ['Password', '••••••••'],
          ['Country', 'Licensed / Compliance'],
        ],
        btn: 'Login',
        fl: 'تسجيل الدخول لواجهة airOS 8',
      },
      {
        t: 'فتح تبويب Wireless من القائمة اليسرى',
        c: 'بعد الدخول، اضغط على أيقونة Wireless في الشريط الجانبي للوصول إلى جميع إعدادات البث والربط.',
        w: 'airOS 8 — Wireless',
        b: 'Wireless / Settings',
        fields: [
          ['Current Mode', 'Station PtMP'],
          ['Target Tab', 'Wireless Settings', 'accent'],
        ],
        fl: 'اضغط تبويب Wireless',
      },
      {
        t: 'تحديد Wireless Mode (AP PtMP / Station PtMP)',
        c: 'اختر Access Point PtMP للمرسل في البرج الرئيسي، أو Station PtMP للمستقبل عند المشترك.',
        w: 'airOS 8 — Wireless Mode',
        b: 'Wireless / Basic',
        fields: [
          ['Wireless Mode', 'Access Point PtMP', 'accent'],
          ['Device Name', 'PowerBeam-North-5AC'],
        ],
        fl: 'حدد دور الصحن AP أو Station',
      },
      {
        t: 'تفعيل PTP Mode و WDS Transparent Bridge',
        c: 'فعّل مفتاح PTP Mode للربط النقطي السريع مع WDS لتمرير عناوين MAC للمشتركين بشفافية كاملة.',
        w: 'airOS 8 — PTP Mode',
        b: 'Wireless / PTP',
        f: 'f1',
        fields: [
          ['PTP Mode', 'ON', 'accent'],
          ['WDS Transparent Bridge', 'ON'],
        ],
        fl: 'فعّل PTP Mode & WDS',
      },
      {
        t: 'إدخال اسم الشبكة SSID مطابق للطرفين',
        c: 'اكتب اسم الشبكة SSID بدقة مع مراعاة الأحرف الكبيرة والصغيرة ليتعرف الصحن المقابل عليه تلقائياً.',
        w: 'airOS 8 — SSID Setup',
        b: 'Wireless / SSID',
        fields: [
          ['SSID', 'SHABAN-5AC-BACKHAUL', 'accent'],
          ['Hide SSID', 'OFF'],
        ],
        fl: 'اكتب نفس SSID على الطرفين',
      },
      {
        t: 'ضبط عرض القناة Channel Width (20 / 40 / 80 MHz)',
        c: 'اختر 40 MHz للاستقرار العالي في البيئات المزدحمة أو 80 MHz لأقصى سرعة ممكنة على الروابط القصيرة.',
        w: 'airOS 8 — Channel Width',
        b: 'Wireless / Bandwidth',
        f: 'f1',
        fields: [
          ['Channel Width', '40 MHz (Recommended)', 'accent'],
          ['Center Frequency', 'Auto after scan'],
        ],
        fl: 'اختر عرض القناة المناسب',
      },
      {
        t: 'اختيار تردد نظيف Control Frequency (MHz)',
        c: 'استخدم أداة airView لاختيار أقل تردد تشويشاً ثم ثبّته يدوياً لمنع القفز المتكرر للقناة.',
        w: 'airOS 8 — Control Frequency',
        b: 'Wireless / Frequency',
        f: 'f1',
        fields: [
          ['Control Frequency', '5745 MHz (Clean)', 'accent'],
          ['Frequency List', 'Enabled'],
        ],
        fl: 'ثبّت تردداً نظيفاً بعيداً عن التشويش',
      },
      {
        t: 'ضبط طاقة الإرسال Output Power (dBm)',
        c: 'اضبط Output Power بشكل متوازن (20–24 dBm) مع مراجعة Calculate EIRP Limit لحماية جودة الإشارة.',
        w: 'airOS 8 — Output Power',
        b: 'Wireless / Power',
        f: 'f1',
        fields: [
          ['Output Power', '23 dBm', 'accent'],
          ['Calculate EIRP Limit', 'ON'],
        ],
        fl: 'اضبط طاقة الإرسال دون مبالغة',
      },
      {
        t: 'إدخال تشفير WPA2-AES وكلمة المرور',
        c: 'فعّل أمان WPA2-AES وأدخل كلمة مرور قوية ومطابقة تماماً في كلا الصحنين لحماية الرابط.',
        w: 'airOS 8 — Wireless Security',
        b: 'Wireless / Security',
        f: 'f2',
        fields: [
          ['Security', 'WPA2-AES'],
          ['WPA Preshared Key', 'Shaban@5AC#2026', 'accent'],
        ],
        fl: 'أدخل كلمة سر WPA2-AES مطابقة',
      },
      {
        t: 'الضغط على الشريط الأزرق Save Changes',
        c: 'راجع جميع الإعدادات ثم اضغط زر Save Changes الأزرق أسفل الشاشة ليتم تطبيق التغييرات وإعادة الربط.',
        w: 'airOS 8 — Save Changes',
        b: 'Wireless / Apply',
        fields: [
          ['Pending Changes', 'Mode · SSID · Freq · Key', 'warn'],
          ['Status', 'Ready to Save', 'accent'],
        ],
        btn: 'Save Changes',
        fl: 'اضغط Save Changes الأزرق',
      },
      {
        t: 'التحقق من مؤشرات Dashboard الدائرية (Local -52 / Remote -53 / CINR +41)',
        c: 'انتقل إلى Dashboard وتأكد من استقرار العدادين الدائريين باللون الأخضر مع LAN0 بسرعة 1000Mbps-Full.',
        w: 'airOS 8 — Dashboard Verified',
        b: 'Dashboard / Live RF',
        meter: {
          label: 'airOS 8 Dual RF Gauges',
          fromDbm: -70,
          toDbm: -52,
          fromPhyMbps: 160,
          toPhyMbps: 340,
          freqLabel: 'Local -52 · Remote -53 · CINR +41 dB',
        },
        fl: 'الرابط ممتاز باللون الأخضر 🟢',
        st: 'Connected 🟢',
        tone: 'ok',
        dur: 7,
      },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 4. صحون Mimosa C5c / B5c / B11 — 11 STEPS                              */
  /* ---------------------------------------------------------------------- */
  {
    id: 'mimosa_ptp_backhaul',
    titleAr: 'صحون Mimosa C5c / B5c / B11 (11 خطوة كاملة)',
    category: 'wireless_mimosa',
    summaryAr: 'إعداد رسمي كامل لواجهة Mimosa: تسجيل الدخول، Link، اختيار AP/Station، SSID، Channel & Power، العرض والتردد، Auto Gain، Network VLAN، Save Changes، ومراقبة Overview.',
    uiTheme: 'mimosa',
    badgeAr: 'Mimosa · 11 خطوة',
    relatedModules: ['towers', 'tower_map'],
    relatedSubKeys: ['mimosa_ptp'],
    copyScriptTitle: 'القيم الذهبية لربط Mimosa C5c / B5c / B11',
    copyScript: `# Mimosa Golden Values
- Mode: Side A = Access Point | Side B = Station
- Channel Width: 40 or 80 MHz (Clean Spectrum)
- Target Signal: -51 dBm | Noise: -93 dBm | SNR: 42 dB | EVM: -34 dB
- Keep Auto Gain enabled & Chain balance delta <= 2 dB`,
    steps: buildSteps('mp', ['Overview', 'Link', 'Channel & Power', 'Network'], [
      {
        t: 'تسجيل الدخول إلى واجهة Mimosa Web UI',
        c: 'افتح عنوان صحن Mimosa وأدخل بيانات الدخول الرسمية للانتقال إلى لوحة التحكم.',
        w: 'Mimosa C5c / B5c — Login',
        b: 'Login / Mimosa Web UI',
        fields: [
          ['IP Address', '192.168.1.20 / VPN IP', 'accent'],
          ['Password', '••••••••'],
        ],
        btn: 'Sign In',
        fl: 'تسجيل الدخول لواجهة Mimosa',
      },
      {
        t: 'فتح قائمة Wireless -> Link',
        c: 'من القائمة الجانبية الداكنة اختر Link لإعداد اسم الشبكة ودور الصحن في الربط النقطي.',
        w: 'Mimosa B5c / C5c — Link',
        b: 'Wireless / Link',
        sbIdx: 1,
        fields: [
          ['Section', 'Wireless -> Link', 'accent'],
          ['Link State', 'Configuring...'],
        ],
        fl: 'اختر Link من القائمة الجانبية',
      },
      {
        t: 'تحديد الدور Access Point مقابل Station',
        c: 'اجعل أحد الطرفين Access Point والطرف المقابل Station مع ضبط نفس نوع التزامن (TDD/Auto).',
        w: 'Mimosa B5c / C5c — Mode',
        b: 'Wireless / Link / Mode',
        sbIdx: 1,
        fields: [
          ['Wireless Mode', 'Access Point (Side A) / Station (Side B)', 'accent'],
          ['Traffic Split', '50 / 50 Auto'],
        ],
        fl: 'حدد AP على المرسل و Station على المستقبل',
      },
      {
        t: 'مطابقة SSID و Passphrase بين الطرفين',
        c: 'أدخل نفس اسم الشبكة SSID ونفس مفتاح التشفير WPA2/AES بدقة حرفية على كلا الصحنين.',
        w: 'Mimosa B5c / C5c — SSID & Key',
        b: 'Wireless / Link / Security',
        sbIdx: 1,
        f: 'f1',
        fields: [
          ['SSID', 'SHABAN-MIMOSA-01', 'accent'],
          ['Passphrase', 'Mimosa@2026#Secure'],
        ],
        fl: 'مطابقة SSID وكلمة السر حرفياً',
      },
      {
        t: 'فتح قسم Channel & Power',
        c: 'انتقل من القائمة الجانبية إلى Channel & Power لضبط عرض النطاق والتردد والطاقة.',
        w: 'Mimosa B5c / C5c — Channel & Power',
        b: 'Channel & Power',
        sbIdx: 2,
        fields: [
          ['Active Menu', 'Channel & Power', 'accent'],
          ['Spectrum Mode', 'Auto / Manual Clean'],
        ],
        fl: 'افتح Channel & Power',
      },
      {
        t: 'اختيار عرض القناة Channel & Bandwidth',
        c: 'اختر 40 MHz للاستقرار في الترددات المزدحمة أو 80 MHz لسعة تصل إلى أكثر من 700 Mbps.',
        w: 'Mimosa B5c / C5c — Bandwidth',
        b: 'Channel & Power / Width',
        sbIdx: 2,
        f: 'f1',
        fields: [
          ['Channel Width', '80 MHz', 'accent'],
          ['Band Mode', '5 GHz UNII-2e/3'],
        ],
        fl: 'اختر عرض القناة 20/40/80 MHz',
      },
      {
        t: 'تحديد التردد الأوسط Center Frequency',
        c: 'اختر Center Frequency نظيف من محلل الطيف لضمان أعلى SNR وأقل تداخل ممكن.',
        w: 'Mimosa B5c / C5c — Center Frequency',
        b: 'Channel & Power / Frequency',
        sbIdx: 2,
        f: 'f1',
        fields: [
          ['Center Frequency', '5620 MHz (Clean)', 'accent'],
          ['Noise Floor', '-93 dBm'],
        ],
        fl: 'ثبّت تردداً نظيفاً',
      },
      {
        t: 'تفعيل Auto Gain / Tx Power',
        c: 'فعّل Auto Gain ليضبط الصحن القدرة تلقائياً دون تشويش ويحافظ على استقرار الـ EVM.',
        w: 'Mimosa B5c / C5c — Auto Gain',
        b: 'Channel & Power / Power',
        sbIdx: 2,
        f: 'f1',
        fields: [
          ['Auto Gain / Tx Power', 'Enabled · 24 dBm Max', 'accent'],
          ['Target RX', '-50 to -56 dBm'],
        ],
        fl: 'تفعيل Auto Gain لموازنة القدرة',
      },
      {
        t: 'فتح Network للتحقق من IP و Management VLAN',
        c: 'افتح قائمة Network وتأكد من عنوان IP الخاص بالإدارة ورقم VLAN حتى يظل الصحن متاحاً عبر VPN.',
        w: 'Mimosa B5c / C5c — Network',
        b: 'Network / Management',
        sbIdx: 3,
        fields: [
          ['Management IP', '10.10.20.25/24', 'accent'],
          ['Gateway', '10.10.20.1'],
          ['Management VLAN', '100'],
        ],
        fl: 'تأكد من IP و VLAN الإدارة',
      },
      {
        t: 'الضغط على زر Save Changes البرتقالي',
        c: 'اضغط زر Save Changes البرتقالي (#FF6B00) أسفل الشاشة لتثبيت كافة الإعدادات على الصحن.',
        w: 'Mimosa B5c / C5c — Apply',
        b: 'Save & Reboot',
        sbIdx: 3,
        fields: [
          ['Changes Ready', 'Link · Channel · Power · IP', 'accent'],
        ],
        btn: 'Save Changes',
        fl: 'اضغط Save Changes البرتقالي',
      },
      {
        t: 'التحقق من Overview (PHY / Signal -51 dBm / SNR 42 dB / EVM -34 dB)',
        c: 'ارجع إلى Overview وتأكد من تحوّل مؤشرات الإشارة والـ PHY Rate إلى الأخضر (-51 dBm، SNR 42 dB، EVM -34 dB).',
        w: 'Mimosa B5c / C5c — Overview Live',
        b: 'Overview / Telemetry',
        sbIdx: 0,
        meter: {
          label: 'Mimosa RF Link Telemetry',
          fromDbm: -74,
          toDbm: -51,
          fromPhyMbps: 190,
          toPhyMbps: 720,
          freqLabel: 'Signal -51 dBm · SNR 42 · EVM -34 dB',
        },
        fl: 'الرابط أخضر ومستقر بأعلى كفاءة 🟢',
        st: 'Connected 🟢',
        tone: 'ok',
        dur: 7,
      },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 5. اكتشاف وإدارة Mimosa C5c عن بُعد — 10 STEPS                          */
  /* ---------------------------------------------------------------------- */
  {
    id: 'mimosa_c5c_discovery',
    titleAr: 'اكتشاف وإدارة صحن Mimosa C5c عن بُعد عبر WinBox 4 و VPN (10 خطوات)',
    category: 'wireless_mimosa',
    summaryAr: 'العثور على عنوان IP و MAC الخاص بصحن Mimosa C5c من Neighbors و ARP ثم فتحه والتحقق من إشارته عن بُعد.',
    uiTheme: 'mimosa',
    badgeAr: 'Mimosa C5c · 10 خطوات',
    relatedModules: ['towers', 'connection'],
    relatedSubKeys: ['mimosa_c5c'],
    copyScriptTitle: 'أوامر البحث السريع عن صحن Mimosa C5c في MikroTik',
    copyScript: `/ip neighbor print detail where platform~"Mimosa" or identity~"C5c"
/ip arp print where mac-address~"20:B5:C6"
/ping 10.10.20.25 count=5`,
    steps: buildSteps('mc', ['Neighbors', 'ARP', 'Ping', 'Web UI'], [
      { t: 'التأكد من تفعيل VPN في Shaban MikroCore', c: 'تحقق أولاً من ظهور مؤشر متصل بالـ VPN 🟢 لضمان الوصول إلى شبكة إدارة الأبراج.', w: 'Shaban MikroCore — VPN Status', b: 'الربط السحابي / VPN', fields: [['النفق', 'MikroCore-VPN'], ['الحالة', 'R (Running) 🟢', 'ok']], st: 'VPN OK', tone: 'ok' },
      { t: 'فتح WinBox 4 -> IP -> Neighbors', c: 'افتح قائمة Neighbors لعرض جميع الأجهزة المجاورة المتصلة مباشرة بالراوتر.', w: 'WinBox 4 — IP -> Neighbors', b: 'IP / Neighbors', th: ['Identity', 'IP', 'Platform'], tr: [['Mimosa-C5c-East', '10.10.20.25', 'Mimosa C5c'], ['LiteBeam-14', '10.10.20.41', 'airOS']] },
      { t: 'تصفية النتائج بكلمة Mimosa', c: 'اكتب Mimosa أو C5c في خانة البحث Find للوصول السريع للصحن المطلوب.', w: 'WinBox 4 — IP -> Neighbors (Filter)', b: 'IP / Neighbors / Find', fields: [['Find Filter', 'Mimosa', 'accent'], ['Matches', '1 Device Found']] },
      { t: 'نسخ MAC Address و IP Address الخاص بـ C5c', c: 'انسخ عنوان IP 10.10.20.25 و MAC 20:B5:C6:4A:11:9F لاستخدامهما في الفحص.', w: 'WinBox 4 — Neighbor Detail', b: 'IP / Neighbors / Detail', fields: [['IP Address', '10.10.20.25', 'accent'], ['MAC Address', '20:B5:C6:4A:11:9F']] },
      { t: 'البديل: فحص IP -> ARP عند إخفاء LLDP', c: 'إذا كان الاكتشاف معطلاً على الصحن افحص جدول ARP وحدد الصحن من بادئة MAC لشركة Mimosa.', w: 'WinBox 4 — IP -> ARP', b: 'IP / ARP', th: ['Address', 'MAC Address', 'Interface'], tr: [['10.10.20.25', '20:B5:C6:4A:11:9F', 'bridge-mgmt']] },
      { t: 'التأكد من المسار في IP -> Routes', c: 'تحقق أن شبكة 10.10.20.0/24 موجهة بشكل صحيح داخل الراوتر وتقبل الاتصال عبر النفق.', w: 'WinBox 4 — IP -> Routes', b: 'IP / Routes', th: ['Dst', 'Interface', 'Flag'], tr: [['10.10.20.0/24', 'bridge-mgmt', 'DAC Active']] },
      { t: 'اختبار الاستجابة بأمر Ping في New Terminal', c: 'شغّل أمر ping 10.10.20.25 للتأكد من عدم وجود فقد في الحزم قبل فتح واجهة الويب.', w: 'WinBox 4 — New Terminal (Ping)', b: 'New Terminal / Ping', term: ['[admin@Shaban-Core] > /ping 10.10.20.25 count=4', 'seq=0 ttl=64 time=2ms · packet-loss=0%'] },
      { t: 'فتح واجهة Mimosa C5c عن بُعد عبر VPN', c: 'افتح عنوان 10.10.20.25 عبر زر فتح الجهاز للوصول المباشر إلى واجهة Mimosa C5c.', w: 'Mimosa C5c — Remote Management', b: 'Overview / Remote', fields: [['URL', 'http://10.10.20.25', 'accent'], ['Access', 'Via Encrypted VPN']] },
      { t: 'فحص الإشارة والسرعة عن بُعد', c: 'راجع قيم Signal Strength و PHY Rate وتأكد من توازن Chain A و Chain B.', w: 'Mimosa C5c — Live Alignment', b: 'Overview / Telemetry', meter: { label: 'Mimosa C5c Remote Signal', fromDbm: -63, toDbm: -52, fromPhyMbps: 380, toPhyMbps: 680, freqLabel: '5540 MHz · 40 MHz' } },
      { t: 'حفظ النسخة الاحتياطية لـ C5c وإغلاق الجلسة بأمان', c: 'بعد التحقق من التردد والاستقرار احفظ إعدادات الصحن وأنهِ الجلسة مع بقاء النفق جاهزاً.', w: 'Mimosa C5c — Complete', b: 'Management / Backup', fields: [['Backup', 'Saved ✓', 'ok'], ['Status', 'Connected 🟢', 'ok']], btn: 'Save Changes', st: 'تم بنجاح 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 6. إعداد الراديوس السحابي — 10 STEPS                                   */
  /* ---------------------------------------------------------------------- */
  {
    id: 'radius_setup_guide',
    titleAr: 'إعداد الراديوس السحابي Cloud RADIUS (10 خطوات كاملة)',
    category: 'radius_vouchers',
    summaryAr: 'تهيئة خادم RADIUS السحابي، ربط Hotspot و PPPoE، تفعيل Accounting، وفحص المصادقة والرد المباشر.',
    uiTheme: 'radius',
    badgeAr: 'RADIUS · 10 خطوات',
    relatedModules: ['radius_setup'],
    copyScriptTitle: 'أوامر التحقق من ربط الراديوس في MikroTik',
    copyScript: `/radius print detail
/ip hotspot profile print
/ppp aaa print`,
    steps: buildSteps('rs', ['الإعداد والربط', 'Hotspot', 'PPPoE', 'الفحص'], [
      { t: 'الدخول إلى تبويب إعداد الراديوس السحابي', c: 'من القائمة الجانبية افتح الراديوس السحابي -> الإعداد والربط لعرض بيانات السيرفر.', w: 'Shaban MikroCore — Cloud RADIUS', b: 'الراديوس / الإعداد', fields: [['عنوان السيرفر', '204.152.220.44', 'accent'], ['المنافذ', '1812 Auth / 1813 Acct']] },
      { t: 'التأكد من اختيار نوع الخدمة (Hotspot / PPPoE)', c: 'حدد تفعيل المصادقة لخدمة الكروت Hotspot واشتراكات المنازل PPPoE معاً.', w: 'Shaban MikroCore — RADIUS Services', b: 'الراديوس / الخدمات', fields: [['Hotspot Auth', 'Enabled ✓'], ['PPPoE Auth', 'Enabled ✓']] },
      { t: 'نسخ أمر ربط RADIUS المخصص لحسابك', c: 'اضغط نسخ أمر الربط السحابي للراديوس المجهز تلقائياً بسر حسابك.', w: 'Shaban MikroCore — Copy Command', b: 'الراديوس / أمر الربط', fields: [['Secret', '•••••••• (Auto)'], ['Timeout', '3000ms']], btn: 'نسخ أمر ربط RADIUS' },
      { t: 'فتح WinBox 4 -> New Terminal ولصق الأمر', c: 'افتح New Terminal في WinBox 4 والصق أمر ربط الراديوس لتسجيل السيرفر داخل الراوتر.', w: 'WinBox 4 — New Terminal', b: 'New Terminal', term: ['[admin@Shaban-Core] > /radius add service=hotspot,ppp address=204.152.220.44 ...', 'RADIUS client added successfully!'] },
      { t: 'تفعيل Use RADIUS في ملف Hotspot Profile', c: 'تحقق من تفعيل use-radius=yes في IP -> Hotspot -> Server Profiles.', w: 'WinBox 4 — Hotspot Profile', b: 'IP / Hotspot / Profiles', fields: [['Use RADIUS', 'yes ✓', 'accent'], ['Accounting', 'yes ✓']] },
      { t: 'تفعيل Use RADIUS في PPP -> Secrets (AAA)', c: 'افتح PPP -> Secrets واضغط AAA لتفعيل use-radius=yes و accounting=yes.', w: 'WinBox 4 — PPP AAA', b: 'PPP / AAA', fields: [['Use RADIUS', 'yes ✓', 'accent'], ['Interim Update', '5m']] },
      { t: 'ضبط RADIUS Incoming (CoA Port 3799)', c: 'فعّل خيار Accept في RADIUS -> Incoming للسماح بقطع وتجديد الجلسات فوراً عن بُعد.', w: 'WinBox 4 — RADIUS Incoming', b: 'RADIUS / Incoming', fields: [['Accept', 'yes ✓', 'accent'], ['Port', '3799 (CoA)']] },
      { t: 'اختبار الاتصال المباشر في شاشة الراديوس', c: 'ارجع إلى التطبيق وشاهد مؤشرات الاستجابة لخادم المصادقة والمحاسبة.', w: 'Shaban MikroCore — RADIUS Test', b: 'الراديوس / فحص الاتصال', th: ['المنفذ', 'الخدمة', 'الحالة'], tr: [['1812', 'Authentication', '🟢 متصل'], ['1813', 'Accounting', '🟢 متصل']] },
      { t: 'تجربة دخول كرت تجريبي ومتابعة الجلسة', c: 'سجّل الدخول بأول بطاقة وتأكد من ظهور الوقت والاستهلاك المباشر داخل التقرير.', w: 'Shaban MikroCore — Live Session', b: 'الراديوس / الجلسات', th: ['الكود', 'السرعة', 'الحالة'], tr: [['TEST-101', '5M/2M', '🟢 Active']] },
      { t: 'اكتمال ربط الراديوس السحابي بنجاح', c: 'أصبح نظام الكروت والاشتراكات متزامناً لحظياً مع السحابة وجاهزاً لتوليد الباقات.', w: 'Shaban MikroCore — RADIUS Ready', b: 'الراديوس / مكتمل', fields: [['الحالة العامة', 'متصل بالراديوس 🟢', 'ok']], st: 'مكتمل 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 7. البروفايلات والباقات — 10 STEPS                                     */
  /* ---------------------------------------------------------------------- */
  {
    id: 'radius_profiles_guide',
    titleAr: 'إنشاء البروفايلات والباقات (10 خطوات كاملة)',
    category: 'radius_vouchers',
    summaryAr: 'تصميم باقات التحميل والسرعات بالساعة أو اليوم أو الجيجابايت مع تحديد السعر والمشاركة ومدة الصلاحية.',
    uiTheme: 'radius',
    badgeAr: 'الباقات · 10 خطوات',
    relatedModules: ['radius_profiles'],
    steps: buildSteps('rp', ['البروفايلات', 'السرعة', 'الحصة', 'المزامنة'], [
      { t: 'فتح قسم البروفايلات والباقات', c: 'ادخل إلى الراديوس السحابي -> البروفايلات والباقات لإنشاء باقة جديدة.', w: 'Shaban MikroCore — البروفايلات', b: 'الراديوس / البروفايلات', fields: [['عدد الباقات الحالية', '4 باقات نشطة']] },
      { t: 'إدخال اسم الباقة الواضح (مثال: VIP-10GB-5M)', c: 'اختر اسماً واضحاً يدل على السرعة والحصة ليسهل على الموزعين معرفته.', w: 'Shaban MikroCore — باقة جديدة', b: 'البروفايلات / الاسم', fields: [['اسم الباقة', 'VIP-10GB-5M', 'accent']] },
      { t: 'ضبط سرعة التنزيل والرفع (Rate Limit)', c: 'حدد السرعة القصوى للمشترك مثل 5M للتحميل و 2M للرفع لحماية كفاءة الخط.', w: 'Shaban MikroCore — السرعة', b: 'البروفايلات / Rate Limit', fields: [['Download / Upload', '5M / 2M', 'accent']] },
      { t: 'تحديد حد التحميل بالجيجابايت (Quota)', c: 'أدخل الحصة المسموحة بالجيجابايت (مثل 10 GB) أو اتركها مفتوحة للباقات اليومية.', w: 'Shaban MikroCore — الحصة', b: 'البروفايلات / Quota', fields: [['حجم الباقة', '10 GB', 'accent']] },
      { t: 'تحديد مدة الصلاحية الزمنية', c: 'اضبط عمر البطاقة بالساعات أو الأيام منذ أول تسجيل دخول للمشترك.', w: 'Shaban MikroCore — الصلاحية', b: 'البروفايلات / الصلاحية', fields: [['الصلاحية', '30 يوم', 'accent']] },
      { t: 'ضبط عدد الأجهزة المسموحة (Shared Users)', c: 'حدد جهازاً واحداً للكرت الفردي لمنع مشاركة الكرت بين عدة هواتف.', w: 'Shaban MikroCore — Shared Users', b: 'البروفايلات / المشاركة', fields: [['Shared Users', '1 Device', 'accent']] },
      { t: 'تحديد سعر البيع للعميل والموزع', c: 'سجل السعر الافتراضي لحساب الأرباح وتقارير الموزعين تلقائياً.', w: 'Shaban MikroCore — التسعير', b: 'البروفايلات / السعر', fields: [['سعر البيع', '2.50 $', 'accent'], ['سعر الموزع', '2.00 $']] },
      { t: 'مراجعة ملخص الباقة قبل الحفظ', c: 'راجع الاسم والسرعة والحصة والصلاحية والسعر في المعاينة النهائية.', w: 'Shaban MikroCore — مراجعة الباقة', b: 'البروفايلات / المراجعة', fields: [['الباقة', 'VIP-10GB-5M · 5M/2M · 10GB · 30d', 'ok']] },
      { t: 'الضغط على حفظ الباقة ومزامنتها', c: 'اضغط حفظ ليتم اعتماد الباقة فوراً في قاعدة بيانات الراديوس.', w: 'Shaban MikroCore — حفظ الباقة', b: 'البروفايلات / حفظ', btn: 'حفظ الباقة في الراديوس', fields: [['الحالة', 'جاهز للحفظ', 'accent']] },
      { t: 'التحقق من ظهور الباقة في جدول الباقات النشطة', c: 'الباقة جاهزة الآن للاستخدام داخل شاشة توليد البطاقات وحسابات الموزعين.', w: 'Shaban MikroCore — الباقات النشطة', b: 'البروفايلات / القائمة', th: ['الباقة', 'السرعة', 'الحد'], tr: [['VIP-10GB-5M', '5M/2M', '10 GB · 30d'], ['Day-Unlimited', '4M/1M', '24h']], st: 'مفعّلة 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 8. توليد البطاقات ومصمم الطباعة — 10 STEPS                             */
  /* ---------------------------------------------------------------------- */
  {
    id: 'radius_vouchers_designer',
    titleAr: 'توليد البطاقات ومصمم الطباعة QR / PIN / User+Pass (10 خطوات)',
    category: 'radius_vouchers',
    summaryAr: 'إنتاج دفعات الكروت، اختيار النمط، تخصيص مصمم الطباعة والهوية، وطباعة ورق A4 أو طابعة حرارية 80mm.',
    uiTheme: 'radius',
    badgeAr: 'QR · A4 · 80mm',
    relatedModules: ['radius_vouchers'],
    steps: buildSteps('rv', ['توليد البطاقات', 'مصمم الطباعة', 'معاينة QR', 'طباعة'], [
      { t: 'فتح قسم توليد البطاقات', c: 'من القائمة الجانبية ادخل إلى الراديوس السحابي -> توليد البطاقات.', w: 'Shaban MikroCore — توليد البطاقات', b: 'الراديوس / توليد البطاقات', fields: [['إجمالي البطاقات', '250 كرت نشط']] },
      { t: 'اختيار الباقة المطلوبة من القائمة', c: 'اختر باقة VIP-10GB-5M أو أي باقة قمت بإنشائها سابقاً.', w: 'Shaban MikroCore — اختيار الباقة', b: 'توليد / الباقة', fields: [['الباقة', 'VIP-10GB-5M', 'accent']] },
      { t: 'تحديد عدد الكروت وطول الكود', c: 'أدخل عدد الكروت بالدفعة (مثلاً 100 كرت) وطول الأرقام المطلوب.', w: 'Shaban MikroCore — العدد والطول', b: 'توليد / الإعدادات', fields: [['العدد', '100 كرت', 'accent'], ['طول الكود', '6 خانات']] },
      { t: 'اختيار نمط الكرت (QR / PIN / User+Pass)', c: 'اختر بين رمز QR للمسح السريع، أو كود PIN واحد، أو اسم مستخدم وكلمة مرور.', w: 'Shaban MikroCore — نمط الكرت', b: 'توليد / النمط', fields: [['النمط', 'QR + PIN موحد', 'accent']] },
      { t: 'الضغط على زر «توليد الدفعة»', c: 'تُنشأ البطاقات وترتبط تلقائياً بالراديوس السحابي خلال لحظات.', w: 'Shaban MikroCore — توليد', b: 'توليد / تنفيذ', btn: 'توليد 100 بطاقة الآن', fields: [['الدفعة', 'Batch #2026-14', 'accent']] },
      { t: 'فتح مصمم بطاقات الطباعة', c: 'انتقل إلى معاينة الطباعة لتخصيص شكل البطاقة وتوزيع الأعمدة.', w: 'Shaban MikroCore — مصمم الطباعة', b: 'مصمم الطباعة / التصميم', fields: [['اسم الشبكة', 'شبكة شعبان', 'accent'], ['لون القالب', 'أزرق نظيف']] },
      { t: 'تخصيص الشعار ورقم الدعم والسعر على الكرت', c: 'أضف رقم الدعم الفني والسعر ومعلومات الباقة ليظهر كل كرت بمظهر احترافي.', w: 'Shaban MikroCore — تخصيص الهوية', b: 'مصمم الطباعة / الهوية', fields: [['رقم الدعم', '09xxxxxxxx', 'accent'], ['عرض QR', 'مفعّل ✓']] },
      { t: 'اختيار مقاس الورق (A4 أو حراري 80mm)', c: 'بدّل بين شبكة ورق A4 للطابعات العادية أو مقاس 80mm للطابعات الحرارية.', w: 'Shaban MikroCore — مقاس الورق', b: 'مصمم الطباعة / الورق', fields: [['المقاس المختار', 'A4 (4 × 6 كروت)', 'accent']] },
      { t: 'معاينة الدفعة النهائية مع رموز QR', c: 'تأكد من وضوح الأرقام ورموز QR وحدود القص قبل الطباعة الفعلية.', w: 'Shaban MikroCore — معاينة نهائية', b: 'مصمم الطباعة / معاينة', th: ['الكود', 'الباقة', 'QR'], tr: [['SHB-884921', 'VIP-10GB', '▣ QR'], ['SHB-553109', 'VIP-10GB', '▣ QR']] },
      { t: 'طباعة البطاقات أو تصدير PDF بنجاح', c: 'اضغط زر الطباعة لإرسال الدفعة إلى الطابعة فوراً وتسليمها للموزعين.', w: 'Shaban MikroCore — طباعة 🖨️', b: 'مصمم الطباعة / طباعة', btn: 'طباعة البطاقات (A4 / 80mm)', fields: [['الحالة', 'جاهز للطباعة 🟢', 'ok']], st: 'جاهز 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 9. PPPoE والموزعين والتقارير — 10 STEPS                                */
  /* ---------------------------------------------------------------------- */
  {
    id: 'radius_pppoe_resellers_reports',
    titleAr: 'مشتركو PPPoE والموزعين ونقاط البيع والتقارير CSV (10 خطوات)',
    category: 'radius_vouchers',
    summaryAr: 'إضافة وتجديد اشتراكات PPPoE، حساب ذمم الموزعين، مراجعة تقارير اليوم والشهر، وتصدير CSV.',
    uiTheme: 'radius',
    badgeAr: 'PPPoE · POS · 10 خطوات',
    relatedModules: ['radius_pppoe', 'radius_resellers', 'radius_reports', 'radius_branches', 'finance'],
    steps: buildSteps('rpr', ['PPPoE', 'الموزعين POS', 'الفروع', 'التقارير'], [
      { t: 'فتح قسم مشتركي PPPoE', c: 'ادخل إلى قائمة مشتركي PPPoE لمتابعة خطوط المنازل والمتاجر.', w: 'Shaban MikroCore — PPPoE', b: 'الراديوس / PPPoE', th: ['المستخدم', 'الباقة', 'الحالة'], tr: [['ahmad_home', 'Home-8M', '🟢 فعال'], ['sami_shop', 'Biz-15M', '🟡 ينتهي']] },
      { t: 'إضافة مشترك PPPoE جديد', c: 'أدخل اسم المستخدم وكلمة المرور والباقة الشهرية وتاريخ البدء.', w: 'Shaban MikroCore — مشترك جديد', b: 'PPPoE / إضافة', fields: [['اسم المستخدم', 'tariq_home', 'accent'], ['الباقة', 'Home-8M']] },
      { t: 'تجديد أو إيقاف الخط بضغطة واحدة', c: 'يمكنك تجديد اشتراك العميل لشهر جديد أو إيقاف خطه مؤقتاً فوراً.', w: 'Shaban MikroCore — إدارة الخط', b: 'PPPoE / تجديد', btn: 'تجديد 30 يوم', fields: [['الحالة الجديدة', '🟢 فعال حتى الشهر القادم']] },
      { t: 'فتح قسم الموزعين ونقاط البيع POS', c: 'تابع أرصدة الموزعين وكميات الكروت المسلمة لكل نقطة بيع.', w: 'Shaban MikroCore — الموزعين POS', b: 'الراديوس / الموزعين', th: ['الموزع', 'الرصيد', 'الذمم'], tr: [['نقطة النور', '50 كرت', '120 $'], ['مكتبة السلام', '30 كرت', '45 $']] },
      { t: 'تسجيل دفعة مالية أو دين لموزع', c: 'سجّل المقبوضات النقدية ليخصم النظام المبلغ تلقائياً من رصيد ذمم الموزع.', w: 'Shaban MikroCore — تسوية ذمم', b: 'الموزعين / دفعة', fields: [['المبلغ المقبوض', '60.00 $', 'accent'], ['المتبقي', '60.00 $']] },
      { t: 'إدارة فروع الموزع الرئيسي', c: 'وزّع الصلاحيات والبطاقات على الفروع الفرعية بعزل بيانات كامل.', w: 'Shaban MikroCore — الفروع', b: 'الراديوس / الفروع', fields: [['الفرع', 'فرع المدينة الشرقية', 'accent'], ['الحالة', 'متصل 🟢']] },
      { t: 'فتح التقارير المالية اليومية والشهرية', c: 'اختر فترة اليوم أو آخر 30 يوماً لمعاينة إجمالي المبيعات والكروت المستخدمة.', w: 'Shaban MikroCore — التقارير', b: 'الراديوس / التقارير', fields: [['مبيعات اليوم', '145.00 $', 'ok'], ['آخر 30 يوم', '3,840.00 $', 'accent']] },
      { t: 'فلترة التقرير حسب الموزع أو الباقة', c: 'راجع أداء كل باقة لمعرفة الأكثر مبيعاً في شبكتك.', w: 'Shaban MikroCore — تحليل المبيعات', b: 'التقارير / تحليل', th: ['الباقة', 'المباع', 'الإيراد'], tr: [['VIP-10GB', '620 كرت', '1,550 $'], ['Day-Unlimited', '940 كرت', '940 $']] },
      { t: 'تصدير التقرير بصيغة CSV للطباعة أو Excel', c: 'اضغط تصدير CSV لتحميل ملف جاهز لفتح الحسابات والمراجعة المالية.', w: 'Shaban MikroCore — تصدير CSV', b: 'التقارير / تصدير', btn: 'تصدير CSV', fields: [['اسم الملف', 'radius-report-2026.csv', 'accent']] },
      { t: 'حفظ ومراجعة الأرشيف المالي بنجاح', c: 'جميع بيانات الاشتراكات والمبيعات والديون منظمة ودقيقة 100%.', w: 'Shaban MikroCore — مكتمل', b: 'التقارير / مكتمل', fields: [['حالة المحاسبة', 'مطابق 100% 🟢', 'ok']], st: 'مكتمل 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 10. أدوات حماية MikroTik — 10 STEPS                                    */
  /* ---------------------------------------------------------------------- */
  {
    id: 'mikrotik_tools_pack',
    titleAr: 'أدوات حماية MikroTik (Starlink، Quota، Loop، الصيانة، Public IP — 10 خطوات)',
    category: 'mikrotik_nth',
    summaryAr: 'تشغيل توفير حصة ستارلينك، الحماية الذكية من الاستهلاك، منع اللوب، وضع الصيانة الطارئة، وفحص Public IP/DDNS.',
    uiTheme: 'winbox',
    badgeAr: 'حماية · 10 خطوات',
    relatedModules: [
      'pcc_security', 'starlink_quota', 'quota_guard', 'loop_protect', 'maintenance_mode',
      'public_ip', 'daily_report', 'wizard', 'speedtest', 'troubleshooter', 'vault',
      'calculator', 'sandbox', 'mikrotik_workspace',
    ],
    copyScriptTitle: 'أوامر تفعيل Loop Protect وحماية الشبكة',
    copyScript: `/interface bridge settings set use-ip-firewall=yes
/interface ethernet set [find default-name~"ether"] loop-protect=on loop-protect-send-interval=5s`,
    steps: buildSteps('mt', ['Starlink Saver', 'Quota Guard', 'Loop Protect', 'الصيانة'], [
      { t: 'فتح أدوات MikroTik المتقدمة', c: 'اختر أداة الحماية المطلوبة مباشرة من القائمة الجانبية لـ MikroTik.', w: 'Shaban MikroCore — أدوات الحماية', b: 'MikroTik / Enterprise Tools', fields: [['عدد الأدوات', '6 أدوات حماية ذكية', 'accent']] },
      { t: 'تفعيل Starlink Quota Saver لتقييد التحديثات', c: 'اختر توفير حصة ستارلينك لحجب وتقييد تحديثات Windows و Steam في أوقات الذروة.', w: 'WinBox 4 — Firewall -> Address Lists', b: 'IP / Firewall / Starlink', fields: [['Windows Update Limit', 'Enabled ✓', 'accent'], ['Estimated Saving', '35% Monthly']] },
      { t: 'ضبط حد Smart Quota Guard بالجيجابايت', c: 'أدخل الحد الشهري للخط ليتم تنبيهك أو التحويل لخط احتياطي عند بلوغ 90%.', w: 'Shaban MikroCore — Smart Quota Guard', b: 'MikroTik / Quota Guard', fields: [['السقف الشهري', '1000 GB', 'accent'], ['التنبيه عند', '850 GB']] },
      { t: 'تفعيل Loop Protect على منافذ LAN', c: 'احمِ الشبكة من الانهيار عند توصيل كابل خطأ عبر إغلاق المنفذ المسبب للوب تلقائياً.', w: 'WinBox 4 — Interfaces (Loop Protect)', b: 'Interfaces / Ethernet', th: ['Interface', 'Loop Protect', 'Interval'], tr: [['ether3-Tower', 'on ✓', '5s'], ['ether4-LAN', 'on ✓', '5s']] },
      { t: 'توليد ونسخ سكريبت الحماية في WinBox 4', c: 'راجع السكريبت المولّد وادفعه عبر السحابة أو انسخه في New Terminal.', w: 'WinBox 4 — New Terminal', b: 'New Terminal', term: ['[admin@Shaban-Core] > /interface ethernet set [find] loop-protect=on', 'Loop protection enabled on all LAN ports!'] },
      { t: 'فحص Public IP وخدمة MikroTik DDNS', c: 'راجع عنوان IP العام للخط وتأكد من تفعيل IP -> Cloud DDNS لتحديث العنوان تلقائياً.', w: 'Shaban MikroCore — Public IP & DDNS', b: 'MikroTik / Public IP', fields: [['DDNS', 'Enabled ✓', 'accent'], ['Status', 'Updated 🟢']] },
      { t: 'تهيئة وضع الصيانة الطارئة (Emergency Mode)', c: 'اضبط منفذ الطوارئ الآمن لإغلاق وصول المشتركين مؤقتاً أثناء الصيانة دون فصل الإدارة.', w: 'Shaban MikroCore — وضع الصيانة', b: 'MikroTik / Maintenance', fields: [['منفذ الطوارئ', '8291 Safe Only', 'accent'], ['الحالة', 'جاهز للتفعيل']] },
      { t: 'تشغيل التيرمينال والتراجع التلقائي (Rollback)', c: 'نفذ أوامر الفحص من أداة التيرمينال الآمن مع ميزة استرجاع الإعداد عند أي خطأ.', w: 'WinBox 4 — Safe Mode Terminal', b: 'New Terminal / Safe Mode', term: ['[admin@Shaban-Core] > /log print where topics~"critical"', 'No critical errors found.'] },
      { t: 'مراجعة التقرير اليومي لاستهلاك السيرفر', c: 'استعرض إجمالي التحميل والرفع وساعات الذروة لموازنة الباقات والخطوط.', w: 'Shaban MikroCore — التقرير اليومي', b: 'MikroTik / Daily Report', fields: [['استهلاك اليوم', '184 GB', 'accent'], ['ساعة الذروة', '21:00']] },
      { t: 'حفظ نسخة احتياطية داخل خزنة النسخ الاحتياطي', c: 'احفظ ملف السكريبت والنسخة الاحتياطية في Backup Vault للرجوع إليها بأي وقت.', w: 'Shaban MikroCore — Backup Vault', b: 'MikroTik / Vault', btn: 'حفظ في الخزنة', fields: [['آخر نسخة', 'Backup-Today.rsc', 'ok']], st: 'محمي 100% 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 11. مصمم صفحة الدخول Hotspot — 10 STEPS                                */
  /* ---------------------------------------------------------------------- */
  {
    id: 'hotspot_portal_designer',
    titleAr: 'مصمم صفحة الدخول للـ Hotspot (10 خطوات كاملة)',
    category: 'mikrotik_nth',
    summaryAr: 'تصميم صفحة دخول متوافقة مع الجوال، إضافة الشعار والأسعار ورابط فحص السرعة، وتصدير ملف login.html.',
    uiTheme: 'hotspot',
    badgeAr: 'Hotspot · 10 خطوات',
    relatedModules: ['portal'],
    steps: buildSteps('hp', ['الهوية', 'الأسعار', 'المعاينة', 'التصدير'], [
      { t: 'فتح مصمم صفحة الدخول للـ Hotspot', c: 'افتح قسم Captive Portal Designer لبدء تصميم صفحة الكروت.', w: 'Shaban MikroCore — Hotspot Designer', b: 'MikroTik / Captive Portal', fields: [['القالب', 'Clean Light RTL', 'accent']] },
      { t: 'إدخال اسم الشبكة وعبارة الترحيب', c: 'اكتب اسم شبكتك الرسمي الذي سيظهر أعلى شاشة الهاتف لجميع المشتركين.', w: 'Shaban MikroCore — العنوان', b: 'Captive Portal / Brand', fields: [['اسم الشبكة', 'شبكة شعبان فائق السرعة', 'accent']] },
      { t: 'اختيار اللون الرئيسي المتناسق', c: 'حدد لون الهوية البصرية لصفحة الدخول والأزرار مع معاينة فورية.', w: 'Shaban MikroCore — الألوان', b: 'Captive Portal / Theme', fields: [['اللون الرئيسي', '#0284C7 Clean Blue', 'accent']] },
      { t: 'إضافة أرقام الدعم الفني وواتساب', c: 'أضف رقم الدعم الفني ليسهل على المشتركين التواصل عند انتهاء الكرت.', w: 'Shaban MikroCore — الدعم', b: 'Captive Portal / Support', fields: [['رقم الدعم', '09xxxxxxxx', 'accent']] },
      { t: 'إضافة جدول أسعار الباقات للمشتركين', c: 'أدرج أسعار الباقات اليومية والشهرية مباشرة أسفل مربع إدخال الكود.', w: 'Shaban MikroCore — الباقات', b: 'Captive Portal / Plans', th: ['الباقة', 'السرعة', 'السعر'], tr: [['يومي', '4M', '0.50$'], ['شهري 10GB', '5M', '2.50$']] },
      { t: 'تفعيل زر فحص السرعة الداخلي', c: 'فعّل رابط فحص السرعة داخل الصفحة ليتأكد المشترك من جودة اتصاله.', w: 'Shaban MikroCore — فحص السرعة', b: 'Captive Portal / Speedtest', fields: [['رابط Speedtest', 'Enabled ✓', 'accent']] },
      { t: 'معاينة الصفحة على شاشة الجوال RTL', c: 'تأكد من تناسق الخطوط والأزرار وتوسط الحقول على شاشة الهاتف.', w: 'Shaban MikroCore — معاينة الجوال', b: 'Captive Portal / Preview', fields: [['التوافق', 'Mobile + Desktop RTL ✓', 'ok']] },
      { t: 'حفظ التصميم في حساب المستأجر', c: 'اضغط حفظ للاحتفاظ بالتصميم وإعادة تعديله مستقبلاً بأي وقت.', w: 'Shaban MikroCore — حفظ القالب', b: 'Captive Portal / Save', btn: 'حفظ التصميم', fields: [['الحالة', 'جاهز للحفظ', 'accent']] },
      { t: 'تصدير ملف login.html الجاهز لراوتر MikroTik', c: 'اضغط تصدير لتحميل ملف login.html المهيأ بمتغيرات $(link-login-only).', w: 'Shaban MikroCore — تصدير HTML', b: 'Captive Portal / Export', btn: 'تصدير login.html', fields: [['الملف', 'login.html (Sanitized)', 'ok']] },
      { t: 'رفع login.html إلى مجلد Files -> hotspot في WinBox 4', c: 'اسحب الملف المحمّل إلى مجلد hotspot في نافذة Files بـ WinBox 4 ليتفعّل فوراً.', w: 'WinBox 4 — Files (hotspot/)', b: 'Files / hotspot', th: ['Name', 'Type', 'Size'], tr: [['hotspot/login.html', 'HTML File', '14.2 KiB']], st: 'مرفوع 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 12. خريطة الأبراج والقمر الصناعي — 10 STEPS                            */
  /* ---------------------------------------------------------------------- */
  {
    id: 'tower_map_satellite',
    titleAr: 'خريطة الأبراج والقمر الصناعي Google Hybrid HD (10 خطوات)',
    category: 'tower_map',
    summaryAr: 'التقريب الفائق على الأسطح، البحث عن المدن السورية، لصق موقع واتساب، إضافة الأبراج، وفحص خط النظر LOS.',
    uiTheme: 'tower_map',
    badgeAr: 'Map HD · 10 خطوات',
    relatedModules: ['tower_map', 'towers'],
    steps: buildSteps('tm', ['الطبقات HD', 'بحث المدن', 'موقع واتساب', 'فحص LOS'], [
      { t: 'فتح خريطة الأبراج والروابط', c: 'من القائمة الجانبية لـ MikroTik اختر خريطة الأبراج والروابط HD.', w: 'Shaban MikroCore — خريطة الأبراج', b: 'خريطة الأبراج / Google Hybrid', fields: [['المركز الافتراضي', 'سوريا (35.81, 36.32)', 'accent']] },
      { t: 'التبديل بين Hybrid و Satellite و Streets', c: 'استخدم مبدل الطبقات لإظهار القمر الصناعي مع الشوارع بدقة فائقة.', w: 'Shaban MikroCore — طبقات الخريطة', b: 'خريطة الأبراج / Layers', fields: [['الطبقة النشطة', 'Google Hybrid HD (Zoom 22)', 'accent']] },
      { t: 'استخدام شريط البحث للانتقال لأي محافظة أو قرية', c: 'اضغط على شريحة المدينة أو اكتب اسم القرية للتحليق الفوري إليها.', w: 'Shaban MikroCore — بحث المدن السورية', b: 'خريطة الأبراج / Search', fields: [['البحث', 'جسر الشغور / إدلب', 'accent']] },
      { t: 'التقريب الفائق حتى سطح المبنى (Zoom 22)', c: 'قرّب الخريطة حتى رؤية الأسطح والمباني لتحديد مكان البرج والصحن بدقة.', w: 'Shaban MikroCore — تقريب فائق', b: 'خريطة الأبراج / Zoom 22', fields: [['مستوى التقريب', 'Zoom 22 HD · Cached', 'ok']] },
      { t: 'إضافة برج جديد مع الارتفاع والقطاعات', c: 'انقر على موقع البرج وأدخل اسمه وارتفاعه ونطاق التغطية.', w: 'Shaban MikroCore — إضافة برج', b: 'خريطة الأبراج / Add Tower', fields: [['اسم البرج', 'البرج الرئيسي الشمالي', 'accent'], ['الارتفاع', '24 متر']] },
      { t: 'لصق موقع مرسل من واتساب أو Google Maps', c: 'اضغط «رفع / لصق موقع مرسل» والصق الرابط لإسقاط دبوس الزبون تلقائياً.', w: 'Shaban MikroCore — لصق موقع مرسل', b: 'خريطة الأبراج / Import URL', fields: [['الرابط', 'https://maps.google.com/?q=35.81,36.32', 'accent']] },
      { t: 'تثبيت دبوس موقع الزبون ومقارنته بالأبراج', c: 'يحسب التطبيق المسافة بالكيلومتر تلقائياً نحو كل برج في شبكتك.', w: 'Shaban MikroCore — أقرب برج', b: 'خريطة الأبراج / المسافة', th: ['البرج', 'المسافة', 'الاتجاه'], tr: [['الشمالي', '2.4 كم', 'Azimuth 138°'], ['الشرقي', '4.8 كم', 'Azimuth 224°']] },
      { t: 'فحص خط النظر LOS وتقييم جدوى التركيب', c: 'تحقق من تقييم خط النظر (ممتاز / متوسط / يحتاج ارتفاع إضافي).', w: 'Shaban MikroCore — فحص LOS', b: 'خريطة الأبراج / LOS Check', fields: [['النتيجة', '🟢 خط نظر واضح وممتاز', 'ok']] },
      { t: 'رسم خط الرابط بين البرج والزبون وحفظه', c: 'اربط الزبون بالبرج الأنسب لتظهر جميع روابط شبكتك منظمة على الخريطة.', w: 'Shaban MikroCore — حفظ الرابط', b: 'خريطة الأبراج / Save', btn: 'حفظ نقطة الزبون', fields: [['الحالة', 'تم التثبيت على الخريطة']] },
      { t: 'تصدير الإحداثيات أو مشاركة الاتجاه للفني الميداني', c: 'شارك الإحداثيات والاتجاه مباشرة مع فني التركيب لتوجيه الصحن بدقة من أول مرة.', w: 'Shaban MikroCore — مكتمل', b: 'خريطة الأبراج / Export', fields: [['الاتجاه للفني', '138° SE · 2.4 كم 🟢', 'ok']], st: 'جاهز 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 13. الألياف الضوئية FTTH & OLT — 10 STEPS                              */
  /* ---------------------------------------------------------------------- */
  {
    id: 'ftth_olt_fat_optical',
    titleAr: 'الألياف الضوئية FTTH (OLT/ONU، FAT، الحاسبة الضوئية، التذاكر — 10 خطوات)',
    category: 'ftth_olt',
    summaryAr: 'إدارة أجهزة OLT و ONU، توثيق علب FAT، حساب ميزانية الإشارة الضوئية dBm، ومعالجة تذاكر الأعطال.',
    uiTheme: 'ftth',
    badgeAr: 'FTTH · 10 خطوات',
    relatedModules: ['ftth_core'],
    copyScriptTitle: 'قيم الفقد الضوئي المرجعية FTTH',
    copyScript: `- Splitter 1:8  ≈ -10.5 dB
- Splitter 1:16 ≈ -13.8 dB
- Splitter 1:32 ≈ -17.0 dB
- Target ONU RX : -14 to -24 dBm`,
    steps: buildSteps('ft', ['OLT / ONU', 'علب FAT', 'الحاسبة', 'التذاكر'], [
      { t: 'فتح وحدة الألياف الضوئية FTTH Core', c: 'ادخل لقسم FTTH من القائمة الجانبية لإدارة الشبكة الضوئية.', w: 'FTTH Core — Overview', b: 'FTTH / Dashboard', fields: [['إجمالي ONUs', '128 متصل', 'ok']] },
      { t: 'إضافة جهاز OLT وكروت GPON', c: 'سجّل اسم OLT وعدد منافذ PON والطاقة الخارجة (TX dBm).', w: 'FTTH Core — OLT Setup', b: 'FTTH / OLT', fields: [['OLT TX Power', '+5.0 dBm (Class C+)', 'accent']] },
      { t: 'توثيق علب التوزيع FAT Boxes', c: 'أضف علبة FAT مع عنوان الحي وعدد المنافذ الكلي والمشغول.', w: 'FTTH Core — FAT Boxes', b: 'FTTH / FAT', th: ['العلبة', 'المنافذ', 'الإشارة'], tr: [['FAT-A12', '14 / 16', '🟢 -19.2 dBm'], ['FAT-B04', '8 / 8', '🟡 ممتلئة']] },
      { t: 'تحديد المنافذ المعطلة في علبة FAT', c: 'علّم المنافذ التالفة لتنبيه فرق الصيانة قبل تركيب مشترك جديد.', w: 'FTTH Core — FAT Faulty Ports', b: 'FTTH / FAT / Ports', fields: [['المنفذ 15', 'معطل — يحتاج لحام', 'warn']] },
      { t: 'فتح حاسبة ميزانية القدرة الضوئية Optical Budget', c: 'انتقل لتبويب الحاسبة للتأكد من وصول إشارة سليمة قبل تمديد الكابل.', w: 'FTTH Core — Optical Calculator', b: 'FTTH / Calculator', fields: [['طول الكابل', '3.2 km (1490nm)', 'accent']] },
      { t: 'اختيار نوع الـ Splitter (1:8 / 1:16 / 1:32)', c: 'أدخل نوع الموزع ليخصم النظام الفقد الضوئي تلقائياً (-17 dB لـ 1:32).', w: 'FTTH Core — Splitter Loss', b: 'FTTH / Calculator / Split', fields: [['Splitter', '1:32 (-17.0 dB)', 'accent'], ['Connectors', '4 (-1.2 dB)']] },
      { t: 'التحقق من النتيجة المتوقعة باللون الأخضر', c: 'الإشارة الواصلة للمشترك ضمن النطاق المثالي (-19 dBm).', w: 'FTTH Core — Signal Result', b: 'FTTH / Calculator / Result', meter: { label: 'Expected ONU RX Power', fromDbm: -27, toDbm: -19, fromPhyMbps: 200, toPhyMbps: 1000, freqLabel: '-19 dBm Optimal GPON' } },
      { t: 'فتح تذكرة عطل ميداني لمشترك', c: 'سجّل قراءة dBm قبل الإصلاح ووجّه الفني الميداني لموقع علبة FAT.', w: 'FTTH Core — Field Ticket', b: 'FTTH / Tickets', fields: [['القراءة قبل الإصلاح', '-29.5 dBm (LOS)', 'warn']] },
      { t: 'تحديث القراءة بعد اللحام وإغلاق التذكرة', c: 'سجّل القراءة الجديدة (-19.0 dBm) وأغلق التذكرة لتوثيق جودة الخدمة.', w: 'FTTH Core — Ticket Resolved', b: 'FTTH / Tickets / Close', fields: [['القراءة بعد الإصلاح', '-19.0 dBm 🟢', 'ok']], btn: 'إغلاق التذكرة' },
      { t: 'تصدير سجل الصيانة وحالة الشبكة الضوئية', c: 'جميع بيانات OLT وعلب FAT والتذاكر محفوظة ومحدثة لحظياً.', w: 'FTTH Core — Complete', b: 'FTTH / Done', fields: [['صحة الشبكة', '99.4% Online 🟢', 'ok']], st: 'مكتمل 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 14. Cisco IOS — 10 STEPS                                               */
  /* ---------------------------------------------------------------------- */
  {
    id: 'cisco_enterprise_guide',
    titleAr: 'Cisco IOS (VLANs، L2، LACP، OSPF/BGP Routing، QoS — 10 خطوات)',
    category: 'cisco_pfsense',
    summaryAr: 'توليد أوامر سيسكو IOS كاملة مع التحقق من نطاق VLAN (1–4094) و Port-Channel LACP والتوجيه و QoS.',
    uiTheme: 'cisco',
    badgeAr: 'Cisco IOS · 10 خطوات',
    relatedModules: ['cisco', 'cisco_vlans', 'cisco_l2', 'cisco_lacp', 'cisco_routing', 'cisco_qos'],
    copyScriptTitle: 'نموذج أوامر Cisco IOS VLAN & Trunk',
    copyScript: `configure terminal
vlan 100
 name CUSTOMERS
interface GigabitEthernet0/1
 switchport mode trunk
 switchport trunk allowed vlan 100,200
end
write memory`,
    steps: buildSteps('cs', ['VLANs', 'L2 Security', 'LACP', 'Routing'], [
      { t: 'فتح قسم Cisco Pro IOS', c: 'اختر أداة Cisco المناسبة من القائمة الجانبية (VLANs / L2 / LACP / Routing / QoS).', w: 'Cisco IOS — Workspace', b: 'Cisco / Overview', fields: [['Platform', 'Catalyst IOS / IOS-XE', 'accent']] },
      { t: 'تعريف VLAN ID (1–4094) واسم الشبكة', c: 'أدخل رقم VLAN مثل 100 واسم CUSTOMERS لفصل المشتركين عن الإدارة.', w: 'Cisco IOS — VLANs', b: 'Cisco / VLANs', fields: [['VLAN ID', '100', 'accent'], ['Name', 'CUSTOMERS']] },
      { t: 'ضبط منفذ Trunk والمنافذ Allowed VLANs', c: 'حدد واجهة الصاعد Trunk واسمح فقط للـ VLANs المطلوبة بالمرور.', w: 'Cisco IOS — Trunk Port', b: 'Cisco / VLANs / Trunk', fields: [['Interface', 'Gi0/1', 'accent'], ['Allowed VLANs', '100,200']] },
      { t: 'تفعيل حماية الطبقة الثانية L2 Security', c: 'فعّل DHCP Snooping و Port Security لمنع السيرفرات الوهمية في الشبكة.', w: 'Cisco IOS — L2 Security', b: 'Cisco / L2', fields: [['DHCP Snooping', 'Enabled ✓', 'accent'], ['BPDU Guard', 'Enabled ✓']] },
      { t: 'دمج المنافذ بـ LACP Port-Channel', c: 'اجمع Gi0/1 و Gi0/2 في Port-Channel 1 لمضاعفة السعة وتأمين الاحتياطي.', w: 'Cisco IOS — LACP', b: 'Cisco / LACP', fields: [['Port-Channel', 'Po1 (active)', 'accent'], ['Members', 'Gi0/1, Gi0/2']] },
      { t: 'إعداد التوجيه OSPF Area 0', c: 'أدخل الشبكات المعلنة ضمن OSPF لتبادل المسارات ديناميكياً.', w: 'Cisco IOS — OSPF Routing', b: 'Cisco / Routing / OSPF', fields: [['Process / Area', 'ospf 1 / area 0', 'accent']] },
      { t: 'إعداد رقم BGP ASN (1–4294967295)', c: 'أدخل رقم ASN الخاص بك وعنوان الجار BGP لتبادل المسارات الخارجية.', w: 'Cisco IOS — BGP Routing', b: 'Cisco / Routing / BGP', fields: [['Local ASN', '65001', 'accent'], ['Neighbor', '192.0.2.1']] },
      { t: 'ضبط جودة الخدمة QoS للمكالمات والألعاب', c: 'خصّص أولوية لحركة الصوت والألعاب لتخفيف الـ Ping تحت الضغط.', w: 'Cisco IOS — QoS Policy', b: 'Cisco / QoS', fields: [['Policy Map', 'ISP-CORE-QOS', 'accent']] },
      { t: 'نسخ أوامر CLI ولصقها على السويتش', c: 'انسخ السكريبت المتكامل والصقه داخل configure terminal.', w: 'Cisco IOS — Terminal Export', b: 'Cisco / CLI', term: ['SW-CORE(config)# vlan 100', 'SW-CORE(config-vlan)# name CUSTOMERS', 'SW-CORE(config)# interface Port-channel1'] },
      { t: 'حفظ الإعدادات بأمر write memory', c: 'لا تنس تنفيذ write memory للاحتفاظ بالتعديلات بعد أي إعادة تشغيل.', w: 'Cisco IOS — Save Config', b: 'Cisco / Save', term: ['SW-CORE# write memory', 'Building configuration... [OK]'], st: 'محفوظ 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 15. pfSense Multi-WAN & Huawei/ZTE OLT — 10 STEPS                      */
  /* ---------------------------------------------------------------------- */
  {
    id: 'pfsense_huawei_guide',
    titleAr: 'pfSense Multi-WAN & Huawei/ZTE OLT (ONT Auto-Find / Confirm / Service-Port — 10 خطوات)',
    category: 'cisco_pfsense',
    summaryAr: 'إعداد Gateway Groups في pfSense بالإضافة إلى اكتشاف وتأكيد ONT وربط Service-Port على Huawei / ZTE OLT.',
    uiTheme: 'pfsense',
    badgeAr: 'pfSense · OLT · 10 خطوات',
    relatedModules: ['pfsense_pro', 'huawei_zte_pro'],
    steps: buildSteps('pf', ['Multi-WAN', 'Firewall', 'Huawei OLT', 'Service-Port'], [
      { t: 'فتح قسم pfSense / OPNsense Multi-WAN', c: 'راجع جميع بوابات WAN المتصلة وحدد عنوان المراقبة لكل خط.', w: 'pfSense — Gateways', b: 'System / Routing / Gateways', th: ['Gateway', 'Monitor IP', 'Status'], tr: [['WAN1_GW', '8.8.8.8', '🟢 Online'], ['WAN2_GW', '1.1.1.1', '🟢 Online']] },
      { t: 'إنشاء Gateway Group لدمج الخطوط', c: 'اضبط WAN1 و WAN2 على Tier 1 للتوزيع المتساوي أو Tier 2 للتحويل الاحتياطي.', w: 'pfSense — Gateway Group', b: 'System / Routing / Groups', fields: [['Group Name', 'LB_FAILOVER', 'accent'], ['Trigger', 'Packet Loss / Down']] },
      { t: 'ربط قاعدة Firewall LAN بالمجموعة الجديدة', c: 'عدّل قاعدة الخروج الافتراضية على LAN واختر البوابة LB_FAILOVER.', w: 'pfSense — Firewall Rules', b: 'Firewall / Rules / LAN', fields: [['Gateway', 'LB_FAILOVER', 'accent'], ['State', 'Enabled ✓']] },
      { t: 'فتح وحدة Huawei / ZTE OLT', c: 'انتقل لتبويب OLT لتسجيل وتفعيل أجهزة المشتركين ONTs.', w: 'Huawei MA5800 — OLT', b: 'Huawei / OLT Overview', fields: [['Chassis', 'MA5800 / ZTE C320', 'accent'], ['PON Slots', '0/1/0..7 Active']] },
      { t: 'تنفيذ أمر ONT Auto-Find على المنفذ', c: 'ابحث تلقائياً عن الأجهزة الجديدة المتصلة على منفذ GPON 0/1/0.', w: 'Huawei OLT — ONT Auto-Find', b: 'Huawei / Auto-Find', term: ['MA5800(config-if-gpon-0/1)# display ont autofind all', 'F/S/P: 0/1/0 | SN: 48575443A1B2C3D4'] },
      { t: 'قراءة Serial Number الخاص بـ ONT الجديد', c: 'تحقق من تطابق السيريال مع الجهاز المركّب في منزل المشترك.', w: 'Huawei OLT — Auto-Find Table', b: 'Huawei / Confirm', th: ['Port', 'Serial Number', 'Status'], tr: [['0/1/0', '48575443A1B2C3D4', 'Discovered']] },
      { t: 'تأكيد وإضافة ONT (ONT Confirm)', c: 'نفذ أمر ont add مع line-profile و srv-profile لربط الجهاز بالمنفذ.', w: 'Huawei OLT — ONT Confirm', b: 'Huawei / Confirm', term: ['MA5800(config-if-gpon-0/1)# ont add 0 1 sn-auth 48575443A1B2C3D4 omci', 'Number of ONTs added: 1, success: 1'] },
      { t: 'إنشاء Service-Port وربطه بـ VLAN 100', c: 'ربط المنفذ الخدمي بـ VLAN المشتركين لتمرير PPPoE أو الإنترنت مباشرة.', w: 'Huawei OLT — Service-Port', b: 'Huawei / Service-Port', term: ['MA5800(config)# service-port vlan 100 gpon 0/1/0 ont 1 gemport 1 multi-service', 'Service-port created successfully!'] },
      { t: 'التحقق من حالة ONT وإشارته الضوئية', c: 'افحص optical-info للتأكد من أن الإشارة الواصلة مثالية (-18 dBm).', w: 'Huawei OLT — Optical Check', b: 'Huawei / Signal', meter: { label: 'ONT RX Optical Power', fromDbm: -25, toDbm: -18, fromPhyMbps: 300, toPhyMbps: 1000, freqLabel: '-18 dBm Online 🟢' } },
      { t: 'حفظ إعدادات OLT (save) بنجاح', c: 'احفظ التكوين على OLT لتبقى جميع ONTs متصلة تلقائياً بعد أي انقطاع كهرباء.', w: 'Huawei OLT — Saved', b: 'Huawei / Complete', term: ['MA5800# save', 'Configuration saved successfully [OK]'], st: 'مكتمل 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 16. لوحة التحكم والمراقبة الحية NOC — 10 STEPS                         */
  /* ---------------------------------------------------------------------- */
  {
    id: 'noc_dashboard_guide',
    titleAr: 'لوحة التحكم والمراقبة الحية NOC (10 خطوات كاملة)',
    category: 'permissions_lab',
    summaryAr: 'قراءة مؤشرات CPU والرام والسرعة اللحظية RX/TX، التنبيهات، خريطة الشبكة الحية، وتقرير السيرفر.',
    uiTheme: 'cloud_app',
    badgeAr: 'NOC Live · 10 خطوات',
    relatedModules: ['noc', 'topology'],
    steps: buildSteps('nc', ['نظرة عامة', 'خريطة الشبكة', 'التنبيهات', 'التقرير'], [
      { t: 'فتح لوحة التحكم والمراقبة الحية NOC', c: 'تابع حالة الراوتر الرئيسي وعدد المشتركين من شاشة واحدة واضحة.', w: 'Shaban MikroCore — Live NOC', b: 'لوحة التحكم / نظرة عامة', fields: [['الحالة', 'متصل بالـ Cloud Agent 🟢', 'ok']] },
      { t: 'قراءة بطاقة CPU والذاكرة ودرجة الحرارة', c: 'راقب ضغط المعالج والذاكرة لتجنب أي اختناق أثناء أوقات الذروة.', w: 'Shaban MikroCore — System Health', b: 'NOC / الموارد', fields: [['CPU / RAM', '21% / 38%', 'ok'], ['Uptime', '14d 06:22:18']] },
      { t: 'متابعة الرسم البياني للسرعة RX / TX', c: 'راقب تدفق التحميل والرفع لحظياً مع قياسات دقيقة بدون NaN.', w: 'Shaban MikroCore — Traffic Chart', b: 'NOC / RX & TX', fields: [['RX Download', '248 Mbps', 'accent'], ['TX Upload', '62 Mbps']] },
      { t: 'فحص عدد المتصلين Hotspot و PPPoE', c: 'شاهد عدد الجلسات الفعالة لكل خدمة لحظياً.', w: 'Shaban MikroCore — Sessions', b: 'NOC / المتصلون', fields: [['Hotspot', '142 متصل'], ['PPPoE', '42 متصل', 'accent']] },
      { t: 'فتح تبويب خريطة الشبكة Topology', c: 'اعرض الارتباط البصري بين الخطوط والراوتر الرئيسي والأجهزة.', w: 'Shaban MikroCore — Topology', b: 'NOC / خريطة الشبكة', th: ['العقدة', 'Ping', 'الحالة'], tr: [['Shaban-Core', '2 ms', '🟢 Online'], ['WAN1', '18 ms', '🟢 Online']] },
      { t: 'فحص قائمة التنبيهات الحية Alerts', c: 'تابع انقطاع أي خط أو ارتفاع الحرارة أو تعارض IP فوراً.', w: 'Shaban MikroCore — Alerts', b: 'NOC / التنبيهات', fields: [['التنبيهات النشطة', '0 أعطال حرجة 🟢', 'ok']] },
      { t: 'استعراض تقرير استهلاك السيرفر اليومي', c: 'تحقق من إجمالي الجيجابايت المسحوبة اليوم وأعلى سرعة مسجلة.', w: 'Shaban MikroCore — Daily Usage', b: 'NOC / التقرير اليومي', fields: [['الاستهلاك اليومي', '184 GB', 'accent'], ['الذروة', '498 Mbps']] },
      { t: 'فحص واجهات الشبكة Ethernet و VPN', c: 'تأكد أن جميع المنافذ الأساسية بحالة Running بدون توقف.', w: 'Shaban MikroCore — Interfaces', b: 'NOC / الواجهات', th: ['Interface', 'State'], tr: [['WAN1-ether1', '🟢 Running'], ['MikroCore-VPN', '🟢 Running']] },
      { t: 'تنفيذ نسخة احتياطية سريعة بضغطة واحدة', c: 'اضغط زر النسخ الاحتياطي السريع لحفظ نسخة من الإعدادات في الخزنة.', w: 'Shaban MikroCore — Quick Backup', b: 'NOC / Backup', btn: 'نسخ احتياطي سريع', fields: [['الحفظ', 'داخل Backup Vault']] },
      { t: 'مراقبة مستقرة على مدار الساعة', c: 'أصبحت لوحة NOC جاهزة لإدارة شبكتك باحتراف من الجوال أو الحاسوب.', w: 'Shaban MikroCore — NOC Ready', b: 'NOC / مكتمل', fields: [['صحة الشبكة', '99.9% 🟢', 'ok']], st: 'ممتاز 🟢', tone: 'ok' },
    ]),
  },

  /* ---------------------------------------------------------------------- */
  /* 17. المحاكي التفاعلي والصلاحيات — 10 STEPS                             */
  /* ---------------------------------------------------------------------- */
  {
    id: 'visual_lab_and_permissions',
    titleAr: 'المحاكي التفاعلي ومصفوفة الصلاحيات (عرض التفاصيل ▾ + مشاهدة فقط 👁️ — 10 خطوات)',
    category: 'permissions_lab',
    summaryAr: 'اختبار قواعد الشبكة في المحاكي الآمن ثم ضبط الصلاحيات الدقيقة لكل موزع أو موظف (كامل / مشاهدة فقط 👁️ / مقفل).',
    uiTheme: 'permissions',
    badgeAr: 'محاكي + RBAC · 10 خطوات',
    relatedModules: ['mikrotik_lab', 'rbac_center', 'admin', 'guide', 'ai_assistant'],
    steps: buildSteps('vl', ['المحاكي', 'الصلاحيات', 'عرض التفاصيل', 'مشاهدة فقط'], [
      { t: 'فتح المحاكي التفاعلي Visual Network Lab', c: 'ابدأ في المحاكي لاختبار أي إعداد جديد بأمان دون التأثير على المشتركين.', w: 'Shaban MikroCore — Visual Lab', b: 'المحاكي / نظرة عامة', fields: [['الوضع', 'Sandbox Safe 100%', 'ok']] },
      { t: 'اختبار مسار الحزم وقواعد NTH في المحاكي', c: 'تأكد من توزيع الحزم بين WAN1 و WAN2 ونجاح STICKY-HTTPS قبل التطبيق.', w: 'Shaban MikroCore — Packet Flow', b: 'المحاكي / Trace', th: ['المسار', 'القاعدة', 'النتيجة'], tr: [['LAN -> WAN1', 'NTH 2,1', '✓ ناجح'], ['LAN -> 443', 'STICKY', '✓ محمي']] },
      { t: 'فتح قسم الصلاحيات من القائمة الجانبية', c: 'ادخل لقسم الصلاحيات (للمالك أو الموزع الرئيسي فقط) لإدارة الحسابات.', w: 'Shaban MikroCore — الصلاحيات', b: 'الصلاحيات / إدارة الحسابات', fields: [['المستخدم الحالي', 'Super Admin / Master', 'accent']] },
      { t: 'اختيار حساب موزع أو موظف فرعي', c: 'حدد الحساب الذي تريد ضبط صلاحيات وصوله بدقة.', w: 'Shaban MikroCore — اختيار الحساب', b: 'الصلاحيات / الحسابات', th: ['الحساب', 'الدور', 'الحالة'], tr: [['reseller_east', 'موزع فرعي', '🟢 فعال']] },
      { t: 'الضغط على زر «عرض التفاصيل ▾»', c: 'افتح التفاصيل الدقيقة لظهور جميع الأقسام والميزات الفرعية للحساب.', w: 'Shaban MikroCore — عرض التفاصيل ▾', b: 'الصلاحيات / التفاصيل', btn: 'عرض التفاصيل ▾', fields: [['عدد الأقسام', '8 أقسام رئيسية + فروعها']] },
      { t: 'تعيين قسم كامل (مثال: الراديوس والبطاقات)', c: 'امح صلاحية التعديل الكامل لقسم الكروت حتى يتمكن الموزع من التوليد والطباعة.', w: 'Shaban MikroCore — صلاحية كاملة', b: 'الصلاحيات / كامل', fields: [['الراديوس والبطاقات', 'كامل 🟢 (Full Access)', 'ok']] },
      { t: 'تفعيل وضع «مشاهدة فقط 👁️» لميزة حساسة', c: 'اضبط قسم MikroTik والدمج على مشاهدة فقط 👁️ لمنع أي تعديل عرضي.', w: 'Shaban MikroCore — مشاهدة فقط 👁️', b: 'الصلاحيات / View Only', fields: [['MikroTik & LB', 'مشاهدة فقط 👁️', 'warn']] },
      { t: 'قفل قسم الإدارة العليا تماماً', c: 'أقفل أي قسم غير مطلوب ليختفي من صلاحية التعديل ويمنع الدخول إليه.', w: 'Shaban MikroCore — مقفل 🔒', b: 'الصلاحيات / Locked', fields: [['لوحة المالك', 'مقفل 🔒', 'neutral']] },
      { t: 'حفظ الصلاحيات وتزامنها لحظياً', c: 'اضغط حفظ ليتم تطبيق القواعد الثلاثية فوراً على حساب المستخدم.', w: 'Shaban MikroCore — حفظ RBAC', b: 'الصلاحيات / حفظ', btn: 'حفظ الصلاحيات الآن', fields: [['التطبيق', 'فوري ولحظي', 'accent']] },
      { t: 'التحقق من عزل البيانات وحماية الشبكة', c: 'كل حساب يرى فقط ما سمحت له به الإدارة بأمان تام ووضوح كامل.', w: 'Shaban MikroCore — RBAC Active', b: 'الصلاحيات / مكتمل', fields: [['الأمان', 'مفعل ومراقب 🟢', 'ok']], st: 'محمي 🟢', tone: 'ok' },
    ]),
  },
];

export function getTutorialTotalSeconds(tutorial: VideoTutorial): number {
  return tutorial.steps.reduce((sum, s) => sum + Math.max(1, s.durationSec), 0);
}

export function formatTutorialDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function filterTutorials(
  list: VideoTutorial[],
  query: string,
  category: TutorialCategory
): VideoTutorial[] {
  const q = query.trim().toLowerCase();
  return list.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    const haystack = [
      item.titleAr,
      item.summaryAr,
      item.badgeAr,
      ...item.steps.map((s) => `${s.titleAr} ${s.captionAr}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function getTutorialIdForView(
  moduleId: ModuleId,
  sub?: {
    mikrotikTab?: string;
    ftthTab?: string;
    connectivityTab?: string;
    nocTab?: string;
    ciscoTab?: string;
    multiVendorTab?: string;
  }
): string {
  if (moduleId === 'connection' || moduleId === 'vpn_l2tp') {
    return 'cloud_agent_vpn_radius';
  }
  if (moduleId === 'ismaeil_lb') return 'ismaeil_nth_lb';
  if (moduleId === 'tower_map') return 'tower_map_satellite';
  if (moduleId === 'towers') return 'mimosa_ptp_backhaul';
  if (moduleId === 'ubiquiti_pro') return 'ubiquiti_airos';
  if (moduleId === 'portal') return 'hotspot_portal_designer';
  if (moduleId === 'ftth_core') return 'ftth_olt_fat_optical';
  if (moduleId === 'radius_setup') return 'radius_setup_guide';
  if (moduleId === 'radius_profiles') return 'radius_profiles_guide';
  if (moduleId === 'radius_vouchers') return 'radius_vouchers_designer';
  if (
    moduleId === 'radius_pppoe' ||
    moduleId === 'radius_resellers' ||
    moduleId === 'radius_reports' ||
    moduleId === 'radius_branches' ||
    moduleId === 'finance'
  ) {
    return 'radius_pppoe_resellers_reports';
  }
  if (
    moduleId === 'cisco' ||
    moduleId === 'cisco_vlans' ||
    moduleId === 'cisco_l2' ||
    moduleId === 'cisco_lacp' ||
    moduleId === 'cisco_routing' ||
    moduleId === 'cisco_qos'
  ) {
    return 'cisco_enterprise_guide';
  }
  if (moduleId === 'pfsense_pro' || moduleId === 'huawei_zte_pro') {
    return 'pfsense_huawei_guide';
  }
  if (moduleId === 'noc' || moduleId === 'topology') {
    return 'noc_dashboard_guide';
  }
  if (
    moduleId === 'mikrotik_lab' ||
    moduleId === 'rbac_center' ||
    moduleId === 'admin' ||
    moduleId === 'guide' ||
    moduleId === 'ai_assistant'
  ) {
    return 'visual_lab_and_permissions';
  }
  if (moduleId === 'mikrotik_workspace') {
    if (sub?.mikrotikTab === 'load_balancing') return 'ismaeil_nth_lb';
    if (sub?.mikrotikTab === 'tower_map') return 'tower_map_satellite';
    if (sub?.mikrotikTab === 'portal') return 'hotspot_portal_designer';
    if (sub?.mikrotikTab === 'visual_lab') return 'visual_lab_and_permissions';
    return 'mikrotik_tools_pack';
  }
  return 'mikrotik_tools_pack';
}

export function getTutorialById(id: string): VideoTutorial {
  return VIDEO_TUTORIALS_CATALOG.find((t) => t.id === id) || VIDEO_TUTORIALS_CATALOG[0];
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function loadCustomVideoLinks(): CustomVideoLink[] {
  try {
    const raw = localStorage.getItem(CUSTOM_VIDEO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomVideoLink =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.titleAr === 'string' &&
        typeof item.url === 'string' &&
        isSafeHttpUrl(item.url)
    );
  } catch {
    return [];
  }
}

export function saveCustomVideoLinks(links: CustomVideoLink[]): void {
  try {
    localStorage.setItem(CUSTOM_VIDEO_STORAGE_KEY, JSON.stringify(links));
  } catch {
    // ignore storage quota errors
  }
}
