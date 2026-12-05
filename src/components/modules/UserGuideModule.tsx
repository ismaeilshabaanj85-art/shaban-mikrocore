import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Language, ModuleId } from '../../types/mikrocore';

interface UserGuideModuleProps {
  lang: Language;
  onNavigateModule: (id: ModuleId) => void;
}

interface GuideCard {
  moduleId: ModuleId;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  stepsAr: string[];
  stepsEn: string[];
}

const GUIDE_CARDS: GuideCard[] = [
  {
    moduleId: 'connection',
    titleAr: '1. الربط السحابي الشامل (RouterOS v6 & v7 خلف CGNAT/ستارلينك)',
    titleEn: '1. Universal Cloud Agent Connection (v6 & v7 behind CGNAT/Starlink)',
    summaryAr: 'ربط أي راوتر مايكروتك خلال ثوانٍ خلف CGNAT أو ستارلينك بدون IP عام أو فتح بورتات عبر سطر MikroCore_CloudAgent.',
    summaryEn: 'Connect any RouterOS v6/v7 router behind CGNAT/Starlink with zero port-forwarding using MikroCore_CloudAgent.',
    stepsAr: [
      'أضف ملف الراوتر واختر الإصدار (RouterOS v7 أو v6) ثم انسخ سطر الربط السحابي.',
      'الصق السطر في Winbox -> New Terminal ليبدأ البث كل 8 ثوانٍ وسحب الأوامر كل 15 ثانية.',
      'تظهر القراءات الحقيقية فوراً (المعالج، الحرارة/الفولتية إن وُجدت، الترافيك rx/tx، والبينغ) مع حماية تلقائية عند انقطاع الحساسات.',
    ],
    stepsEn: [
      'Create a router profile, pick v6 or v7, and copy the one-line MikroCore_CloudAgent script.',
      'Paste into Winbox -> New Terminal; telemetry pushes every 8s and command polling runs every 15s.',
      'Live CPU, optional health sensors, interface rx/tx bps, and ping telemetry appear automatically.',
    ],
  },
  {
    moduleId: 'noc',
    titleAr: '2. لوحة القيادة الحية (5 تبويبات + جرد عند الطلب + اكتشاف الأطباق)',
    titleEn: '2. 5-Tab Live NOC & On-Demand Heavy Inventory / Dish Discovery',
    summaryAr: 'مراقبة المتصلين، رسم السرعة، التنبيهات الذكية، وسحب قوائم DHCP و PPPoE و Hotspot والأطباق المحيطة بالطلب.',
    summaryEn: 'Live gauges, traffic charts, smart alerts, plus on-demand DHCP/PPPoE/Hotspot & Neighbor Dish inventory.',
    stepsAr: [
      'تنقل بين تبويبات النظرة العامة، الواجهات والراديوس، مستكشف الشبكة والأطباق، السجلات والرسائل، والموقع الجغرافي.',
      'اضغط "تحديث القائمة من الراوتر 🔄" في التبويب الثالث لإرسال أمر SYNC_INVENTORY وقراءة المشتركين وأجهزة Ubiquiti/MikroTik.',
      'راقب تنبيهات هبوط الفولتية أو ارتفاع المعالج أو تراجع البينغ مع إشعار المتصفح الفوري.',
    ],
    stepsEn: [
      'Switch across Overview, Interfaces & RADIUS, Neighbor/Dish Discovery, Logs, and Geo Map tabs.',
      'Click "Refresh Inventory from Router 🔄" to trigger SYNC_INVENTORY for DHCP, Hotspot, PPPoE, and Neighbor dishes.',
      'Monitor automated alerts for high CPU, high latency, or low battery voltage.',
    ],
  },
  {
    moduleId: 'radius_vouchers',
    titleAr: '3. مصنع البطاقات واستوديو طباعة A4 الاحترافي (24 / 32 بطاقة + QR)',
    titleEn: '3. Pro Voucher Factory & A4 Print Studio (24/32 Cards + QR)',
    summaryAr: 'دفع البطاقات مباشرة إلى /ip hotspot user وطباعة صفحات A4 احترافية مقسمة للقص مع رمز QR واسم الشبكة ورقم الدعم.',
    summaryEn: 'Push generated vouchers straight to /ip hotspot user and print cut-ready 24 or 32-card A4 PDF sheets with QR.',
    stepsAr: [
      'ولّد دفعة بطاقات (1M–100M) واضغط "إرسال للسيرفر مباشرة 🚀" لحقنها في الراوتر عبر السحابة.',
      'افتح "طباعة صفحة A4 احترافية (PDF) 🖨️" واختر كثافة 24 (4×6) أو 32 (4×8) بطاقة في الصفحة.',
      'تعرض كل بطاقة اسم الشبكة ورقم الدعم والسعر والمدة والسرعة وبيانات الدخول ورمز QR الفوري.',
    ],
    stepsEn: [
      'Generate 1M–100M vouchers and click "Push Directly to Server 🚀" to deploy them to /ip hotspot user.',
      'Open "Pro A4 Print Studio (PDF) 🖨️" and choose 24 (4×6) or 32 (4×8) cut-ready cards per page.',
      'Every card shows Network Name, Support Phone, Price, Validity/Speed, credentials, and instant-login QR.',
    ],
  },
  {
    moduleId: 'pcc_security',
    titleAr: '4. الهندسة، CAKE / FQ-Codel، VRRP HA، ودرع Safe Family',
    titleEn: '4. Multi-WAN PCC, CAKE / FQ-Codel QoS, VRRP HA & Safe Family',
    summaryAr: 'دمج الخطوط، طوابير CAKE/FQ-Codel لمنع Bufferbloat، تكرار VRRP، ودرع حظر المواقع الإباحية مع التراجع الفوري.',
    summaryEn: 'PCC Multi-WAN, Carrier CAKE/FQ-Codel QoS, VRRP failover, Anti-Netcut, and Safe Family with Rollback.',
    stepsAr: [
      'استخدم تبويب "دمج الخطوط PCC" أو "محسّن ستارلينك والألعاب" مع توافق كامل بين RouterOS v6 و v7.',
      'من تبويب "جودة CAKE / FQ-Codel و VRRP" اضبط سرعة الخط لمنع Bufferbloat وأنشئ راوتر Master/Backup بتكرار VRRP.',
      'فعّل "درع حظر المواقع الإباحية" مع إمكانية التراجع الكامل عبر صندوق Rollback.',
    ],
    stepsEn: [
      'Configure 2–4 WAN PCC balancing or Starlink MSS/DoH optimization separated cleanly for v6 and v7.',
      'Use "Carrier QoS & VRRP HA" for CAKE/FQ-Codel bufferbloat control and Master/Backup VRRP redundancy.',
      'Deploy Safe Family DNS/Firewall filtering with an instant one-click Rollback script.',
    ],
  },
  {
    moduleId: 'cisco',
    titleAr: '5. سيسكو Enterprise (L2/OSPF/BGP) ومزامنة LACP مع مايكروتك',
    titleEn: '5. Cisco Enterprise (L2/OSPF/BGP) & Cisco <-> MikroTik LACP Sync',
    summaryAr: 'توليد أوامر VLAN/SVI، تشديد L2 (DHCP Snooping/DAI/BPDU Guard)، BGP/OSPF، ومزامنة Port-Channel LACP مع MikroTik.',
    summaryEn: 'Generate Cisco VLANs, DHCP Snooping/DAI/BPDU Guard, OSPF/BGP, and paired Cisco <-> MikroTik 802.3ad LACP trunks.',
    stepsAr: [
      'اختر L2/L3 Switch أو IOS Router وحدد خيارات تشديد الطبقة الثانية وتوجيه OSPF أو BGP.',
      'انتقل إلى تبويب "مزامنة Cisco <-> MikroTik (LACP)" لتوليد أوامر الطرفين معاً بضغطة واحدة.',
      'ارسل جزء مايكروتك (Bonding + Bridge VLAN Filtering) مباشرة إلى الراوتر عبر السحابة.',
    ],
    stepsEn: [
      'Configure VLANs, L2 security hardening (DHCP Snooping, DAI, BPDU Guard), and OSPF/BGP routing.',
      'Switch to "Cisco <-> MikroTik LACP Sync" for side-by-side EtherChannel & 802.3ad Bonding CLI.',
      'Push the MikroTik Bonding/VLAN configuration directly to your router via Cloud Agent.',
    ],
  },
  {
    moduleId: 'finance',
    titleAr: '6. الموزعون POS، فوترة PPPoE وتنبيهات واتساب والعملات',
    titleEn: '6. Reseller POS, PPPoE Home Billing & 1-Click WhatsApp Reminder',
    summaryAr: 'إدارة الموزعين بسقف الدين، فوترة مشتركي المنازل PPPoE مع تذكير واتساب وتحويل الانتهاء، ومحاسبة USD/SYP/TRY.',
    summaryEn: 'Manage reseller credit limits, home PPPoE subscribers with WhatsApp reminders/expiry redirects, and USD/SYP/TRY ledgers.',
    stepsAr: [
      'من تبويب "فوترة المنزلي PPPoE وتنبيهات واتساب" أضف المشتركين المنزليين وتاريخ الانتهاء والاشتراك الشهري.',
      'اضغط "تذكير واتساب 💬" لفتح رسالة تجديد عربية جاهزة باسم المشترك والمبلغ والباقة.',
      'اضغط "+30d" للتجديد وتسجيل الإيراد تلقائياً، أو "تحويل الانتهاء 🚀" لرفع قاعدة التحويل للراوتر.',
    ],
    stepsEn: [
      'Open "PPPoE Home Billing & WhatsApp" to track monthly subscribers, fees, and expiry dates.',
      'Click "WhatsApp 💬" to open a pre-filled Arabic renewal notice with client details.',
      'Click "+30d" to renew and record ledger revenue, or "Expiry Redirect 🚀" to push router redirect rules.',
    ],
  },
  {
    moduleId: 'towers',
    titleAr: '7. حارس البطارية الذكي، بوت تيليغرام، ومصفوفة بنق الألعاب و DNS',
    titleEn: '7. Smart Battery Guard, Telegram NOC Bot & Gaming Ping Matrix',
    summaryAr: 'حماية البطاريات بفصل المنافذ الثانوية وتنبيه تيليغرام عند هبوط الفولتية، وفحص بنغ PUBG و Discord و DNS.',
    summaryEn: 'Auto-disable secondary ports & send Telegram alerts on low voltage, plus benchmark PUBG/Discord/DNS latency.',
    stepsAr: [
      'من تبويب "الأبراج و PtP" اضغط "فحص مصفوفة الألعاب و DNS 🎮" لقياس زمن الاستجابة والتذبذب لـ 1.1.1.1 و 8.8.8.8 و PUBG EU.',
      'من تبويب "بوت تيليغرام والأتمتة" أدخل Bot Token و Chat ID وحدد حد الفولتية (مثل 22.5V) والمنافذ الثانوية.',
      'اضغط "إرسال حارس البطارية للراوتر 🚀" لتفعيل المراقبة الدورية والحماية التلقائية.',
    ],
    stepsEn: [
      'Click "Run Gaming & DNS Matrix 🎮" under Towers to check latency & jitter to 1.1.1.1, 8.8.8.8, PUBG EU, and Discord.',
      'In Telegram Bot tab, configure Bot Token, Chat ID, voltage threshold (e.g. 22.5V), and secondary ports.',
      'Click "Push Battery Guard to Router 🚀" to deploy scheduled voltage protection.',
    ],
  },
  {
    moduleId: 'troubleshooter',
    titleAr: '8. التعديلات، النيو تيرمينال، المحاكي، ومساعد ismaeil AI الحي',
    titleEn: '8. Smart Troubleshooter, Sandbox & Live-Aware ismaeil AI',
    summaryAr: 'تشخيص تفاعلي واختبار آمن في المحاكي، بالإضافة لمساعد ismaeil AI المرتبط بحالة راوترك الحية لتنفيذ الحلول فوراً.',
    summaryEn: 'Interactive Q&A troubleshooter, RB4011/Cisco Sandbox, plus live-aware ismaeil AI with 1-click router execution.',
    stepsAr: [
      'استخدم قسم التعديلات لإعداد قواعد Port Forward أو حظر التطبيقات واختبارها في Sandbox.',
      'افتح زر "ismaeil AI" العائم في أي وقت ليرى حالة راوترك النشط ويولّد كوداً مخصصاً لمنافذك.',
      'اضغط "تنفيذ مباشر على الراوتر 🚀" داخل محادثة المساعد لتطبيق الإصلاح فوراً.',
    ],
    stepsEn: [
      'Use Troubleshooter & Sandbox to validate RouterOS scripts safely before production rollout.',
      'Open "ismaeil AI" anytime—it reads your active router model, CPU, ping, and interface names.',
      'Click "Execute on Router 🚀" inside the AI chat bubble to apply generated fixes immediately.',
    ],
  },
  {
    moduleId: 'public_ip',
    titleAr: '9. جلب الآيبي العالمي واكتشاف CGNAT / ستارلينك 🌐',
    titleEn: '9. Public IP Discovery & CGNAT / Starlink Detector 🌐',
    summaryAr: 'فحص منافذ الراوتر (/ip address) لاستخراج الآيبي العالمي المباشر لـ WinBox و VPN، بجانب Cloud Exit IP و DDNS.',
    summaryEn: 'Extracts Direct Interface Public IP from /ip address (for WinBox/VPN) alongside Cloud Exit IP & DDNS.',
    stepsAr: [
      'افتح قسم "جلب الآيبي العالمي" واضغط "جلب الآيبي الخارجي للسيرفر الآن 🌐".',
      'يستخرج النظام الآيبي المباشر على المنفذ (مع استبعاد 10.x و 192.168.x و 172.16-31.x و 100.64-127.x) ويعرضه كأساسي للوصول عن بُعد.',
      'تُظهر البطاقات أيضاً عنوان خروج ستارلينك/السحابة Cloud Exit IP واسم النطاق Cloud DDNS مع أزرار نسخ فورية.',
    ],
    stepsEn: [
      'Open "Public IP & DDNS" and click "Fetch Server Public IP Now 🌐".',
      'Scans /ip address excluding private & CGNAT ranges so your Direct Interface Public IP stays primary even on Multi-WAN Starlink.',
      'Shows Cloud Exit IP, Cloud DDNS, and 1-click copy buttons for remote WinBox & L2TP VPN.',
    ],
  },
  {
    moduleId: 'vpn_l2tp',
    titleAr: '10. ربط VPN لميكروتك والوصول للصحون والأبراج 🔐',
    titleEn: '10. Tenant-Isolated MikroTik VPN & Dish Access 🔐',
    summaryAr: 'ربط نفق MikroCore-VPN معزول لكل مشترك على RouterOS v6/v7 (بيانات rtr_ و usr_ محفوظة في السحابة) للوصول الآمن لصحون 192.168.x.x و 10.x.x.x بدون التأثير على أي أنفاق أو بوابات حالية.',
    summaryEn: 'Tenant-isolated MikroCore-VPN L2TP client tunnel (rtr_ & usr_ credentials) for reaching internal 192.168.x.x / 10.x.x.x towers on v6/v7 with safe rollback.',
    stepsAr: [
      'اضغط "ربط VPN والوصول للصحون 🚀" لإنشاء واجهة MikroCore-VPN (L2TP) وقاعدة NAT Masquerade موسوومة بـ MikroCore_VPN فقط على RouterOS v6 و v7.',
      'من الزر الدائري الكبير داخل لوحة الهاتف والحاسوب: في تطبيق الأندرويد يبدأ نفق WireGuard مباشرة بضغطة واحدة (10.201.{subnet}.2/32 ← 204.152.220.44:51820)، وفي المتصفح يجهّز ملف WireGuard وبيانات L2TP مع فتح أي IP صحن.',
      'للتراجع النظيف وإزالة نفق MikroCore_VPN وقواعده من الراوتر دون لمس بقية إعداداتك اضغط "تراجع / إلغاء ربط VPN 🛑".',
    ],
    stepsEn: [
      'Click "Connect VPN & Access Dishes 🚀" to deploy the isolated MikroCore-VPN L2TP client interface and NAT masquerade tagged MikroCore_VPN (RouterOS v6 & v7).',
      'Tap the circular power button in the Client Access Panel: inside the Android APK it activates a 1-tap native WireGuard tunnel (10.201.{subnet}.2/32 -> 204.152.220.44:51820); on web it prepares WireGuard .conf & L2TP credentials.',
      'Click "Rollback / Disconnect VPN 🛑" anytime to remove only MikroCore_VPN items from the router safely.',
    ],
  },
  {
    moduleId: 'starlink_quota',
    titleAr: '11. حماية حصة الستارلينك وقت الذروة 🛰️',
    titleEn: '11. Starlink Peak Quota Saver (19:00–00:00) 🛰️',
    summaryAr: 'تقييد التحميلات الثقيلة ساعات الذروة (7م–12م) لتوفير حتى 40% من الحصة مع بقاء الألعاب والواتساب بسرعة كاملة.',
    summaryEn: 'Schedules heavy download capping during peak hours to save up to 40% quota while keeping PUBG/WhatsApp fast.',
    stepsAr: [
      'اضبط أوقات الذروة وسقف التحميل الثقيل (مثل 2M/2M) ثم اضغط "تفعيل توفير ذروة الستارلينك 🚀".',
      'يتم تمييز حزم الألعاب والواتساب بأولوية 1 وتحديد التحميلات الضخمة تلقائياً.',
      'يمكنك إزالة القواعد والمجدول بالكامل بضغطة على "إيقاف توفير الذروة 🛑".',
    ],
    stepsEn: [
      'Adjust peak window and bulk download cap, then click "Activate Starlink Peak Saver 🚀".',
      'Gaming/WhatsApp traffic stays fast while large downloads are capped automatically during peak hours.',
      'Click "Disable Peak Saver 🛑" to remove only MikroCore_StarlinkSaver rules.',
    ],
  },
  {
    moduleId: 'quota_guard',
    titleAr: '12. حارس الحصص والتصفير التلقائي (512kbps) 📊',
    titleEn: '12. Smart Quota Guard & Auto Reset (Daily/Monthly) 📊',
    summaryAr: 'خفض سرعة المتجاوزين للحصة إلى 512kbps لتشغيل الواتساب والتصفح بدلاً من الفصل المفاجئ، مع تصفير تلقائي.',
    summaryEn: 'Soft-throttles users exceeding GB quota to 512kbps for messaging with automated midnight/monthly reset.',
    stepsAr: [
      'اختر الخدمة (Hotspot أو PPPoE) والباقة وسقف الجيجابايت وجدول التصفير (يومي 00:00 أو شهري).',
      'اضغط "تفعيل حارس الحصص والتصفير 🚀" لإنشاء البروفايل البديل والمراقبة التلقائية.',
      'أوقف المراقبة والتصفير متى شئت عبر "إيقاف الحارس 🛑".',
    ],
    stepsEn: [
      'Select Hotspot/PPPoE profile, GB quota limit, fallback speed, and daily/monthly reset schedule.',
      'Click "Enable Quota Guard & Reset 🚀" to deploy automated monitoring & reset schedulers.',
      'Click "Disable Guard 🛑" to cleanly remove only MikroCore_QuotaGuard items.',
    ],
  },
  {
    moduleId: 'loop_protect',
    titleAr: '13. الحماية من الحلقات وعواصف البث (Loop & Storm) 🛡️',
    titleEn: '13. Loop Protect & Broadcast Storm Guard 🛡️',
    summaryAr: 'حماية منافذ الإيثرنت والجسر من الحلقات السلكية وعواصف Broadcast/ARP التي تسبب تجمد الراوتر.',
    summaryEn: 'Enables loop-protect on Ethernet ports plus Bridge ARP/Broadcast storm filters on v6 & v7.',
    stepsAr: [
      'أدخل اسم الـ Bridge الرئيسي واضغط "تفعيل الحماية من الحلقات 🚀".',
      'يفعّل loop-protect على جميع المنافذ ويضيف فلاتر منع عواصف البث في الجسر.',
      'يمكن إلغاء القواعد بالكامل بضغطة واحدة عبر "إيقاف الحماية 🛑".',
    ],
    stepsEn: [
      'Verify your Bridge interface name and click "Enable Loop Protect 🚀".',
      'Activates hardware port loop protection and bridge broadcast rate limits.',
      'Use "Disable Protection 🛑" to remove MikroCore_LoopProtect filters cleanly.',
    ],
  },
  {
    moduleId: 'maintenance_mode',
    titleAr: '14. وضع الصيانة الطارئة وتقرير الاستهلاك اليومي 🚧📈',
    titleEn: '14. Emergency Maintenance Mode & Daily Bandwidth Report 🚧📈',
    summaryAr: 'تحويل حركة التصفح مؤقتاً بضغطة واحدة أثناء الصيانة، بالإضافة لمتابعة استهلاك السيرفر اليومي بالجيجابايت.',
    summaryEn: 'One-click HTTP maintenance redirect during tower work plus live daily downloaded/uploaded GB reporting.',
    stepsAr: [
      'في "وضع الصيانة الطارئة" اضغط "تفعيل وضع الصيانة 🚧" مع استثناء IP الإدارة، وعند الانتهاء اضغط "إنهاء الصيانة وإعادة الخدمة ✅".',
      'في "تقرير استهلاك السيرفر اليومي" راقب الجيجابايت المسحوبة والمرفوعة مقارنة بسقف ستارلينك وصدّر التقرير CSV.',
      'من لوحة القيادة الحية استخدم Ping 📡 و Reboot 🔄 على الصحون و"ترحيل كل الحسابات للسيرفر النشط 🚀".',
    ],
    stepsEn: [
      'Toggle Emergency Maintenance with admin IP exemption and restore normal service in one click.',
      'Track accumulated daily Download/Upload GB and peak Mbps against your ISP quota target.',
      'In Live NOC, use Dish Ping 📡 / Reboot 🔄 and 1-click Bulk Account Migration.',
    ],
  },
  {
    moduleId: 'cisco_vlans',
    titleAr: '15. قسم سيسكو المتكامل (VLANs, L2, LACP, OSPF/BGP, Auto-QoS) 🖧',
    titleEn: '15. Cisco Enterprise Section (VLANs, L2 Shield, LACP, OSPF/BGP, QoS) 🖧',
    summaryAr: 'خمس أدوات احترافية مخصصة في القائمة الجانبية لقسم سيسكو لتوليد أوامر IOS وتشديد السويتشات وتوجيه OSPF MD5 و Auto-QoS.',
    summaryEn: 'Five dedicated Cisco sidebar tools covering VLANs/SVI, Layer-2 Shield, MikroTik LACP Sync, OSPF MD5/BGP, and Auto-QoS.',
    stepsAr: [
      'تنقل من قسم سيسكو في القائمة الجانبية بين VLANs و SVI، درع L2 (DHCP Snooping & DAI)، ومزامنة LACP مع تنفيذ مايكروتك.',
      'استخدم "التوجيه الديناميكي" لإعداد OSPF متعدد المناطق بمصادقة MD5 أو BGP مع Prefix-Lists.',
      'استخدم "Auto-QoS" لتوليد سياسات mls qos و class-map/policy-map لإعطاء الأولوية للألعاب و VoIP.',
    ],
    stepsEn: [
      'Switch directly between Cisco VLANs/SVI, L2 Shield, LACP Sync (with direct MikroTik push), OSPF/BGP, and Auto-QoS.',
      'Configure OSPF multi-area MD5 authentication and BGP prefix-list route filtering.',
      'Generate mls qos class-map/policy-map templates prioritizing Gaming UDP & VoIP flows.',
    ],
  },
  {
    moduleId: 'topology',
    titleAr: '16. خريطة الشبكة الحية التفاعلية (Live Network Topology) 🗺️',
    titleEn: '16. Interactive Live Network Topology Map 🗺️',
    summaryAr: 'رسم هرمي تفاعلي ثلاثي الطبقات يكتشف جميع منافذ أي راوتر مايكروتك (v6 و v7) تلقائياً ويعرض خطوط WAN والأطباق والراوترات الفرعية المرتبطة بكل منفذ.',
    summaryEn: 'Universal 3-tier visual network map that dynamically scans any MikroTik model (v6 & v7) to chart WAN uplinks, physical ports, and connected dishes/sub-routers.',
    stepsAr: [
      'افتح قسم "خريطة الشبكة الحية" من قائمة مايكروتك واضغط "مسح ورسم طوبولوجيا الشبكة الآن 🗺️" لقراءة المنافذ و /ip neighbor و /ip arp تلقائياً دون أي إعداد مسبق.',
      'شاهد خطوط الإنترنت WAN في الأعلى، والراوتر المركزي بالمنتصف، وكل منفذ فيزيائي والأطباق/السيكتورات المرتبطة به في الأسفل مع حالة الاتصال الخضراء أو الحمراء.',
      'انقر على أي طبق أو راوتر فرعي لفتح بطاقة الفحص والتحكم: نسخ IP، فحص البنق (Ping Dish 📡)، أو إعادة تشغيل الطبق (Reboot Dish 🔄).',
    ],
    stepsEn: [
      'Open "Live Network Topology" under MikroTik and click "Scan & Draw Network Topology Now 🗺️" to discover all router ports, /ip neighbor, and /ip arp entries dynamically.',
      'Inspect Tier 1 WAN uplinks, Tier 2 Core Router health, and Tier 3 physical ports branching to attached Ubiquiti, Mimosa, Cambium, and MikroTik devices.',
      'Click any node to open the Inspector Card for 1-click Copy IP, Ping Dish 📡, and PoE/Interface Reboot Dish 🔄.',
    ],
  },
  {
    moduleId: 'speedtest',
    titleAr: '17. قياس السرعة الاحترافي (SpeedTest Pro ⚡)',
    titleEn: '17. SpeedTest Pro ⚡ — Live Cyber Speedometer',
    summaryAr: 'عدّاد سرعة رقمي متطور لقياس التحميل (Download) والرفع (Upload) والبنق (Ping) والتذبذب (Jitter) عبر خادم VPS أو مباشرة من منفذ الميكروتك.',
    summaryEn: 'High-precision animated semicircular speedometer measuring Download, Upload, Ping, and Jitter via 204.152.220.44:8080 or MikroTik WAN interface.',
    stepsAr: [
      'اختر وضع الاختبار: "خادم القياس HTTP" لفحص السرعة من المتصفح إلى 204.152.220.44:8080 أو "منفذ راوتر ميكروتك" لقياس خط الراوتر المباشر.',
      'اضغط "بدء قياس السرعة الآن ⚡" لمتابعة حركة المؤشر الرقمي وتسجيل Ping و Jitter والتحميل والرفع بدقة.',
      'في وضع منفذ الراوتر، حدد منفذ الخط (مثل ether1 أو pppoe-out1) لقياس التدفق الفعلي على السيرفر مباشرة.',
    ],
    stepsEn: [
      'Choose "VPS HTTP Test" (204.152.220.44:8080) or toggle to "MikroTik WAN Interface" to measure throughput directly on your router.',
      'Click "Start SpeedTest Now ⚡" to watch the animated semicircular gauge measure Ping, Jitter, Download, and Upload.',
      'Select any active WAN interface when running in Router mode to sample live interface throughput.',
    ],
  },
  {
    moduleId: 'ismaeil_lb',
    titleAr: '18. طريقة اسماعيل بالدمج (PCC + Auto-Failover) 🚀',
    titleEn: "18. Ismaeil's Method Load Balancing (PCC + Failover) 🚀",
    summaryAr: 'دمج خطين أو 3 خطوط إنترنت (ستارلينك / فايبر) بتقنية PCC مع الحفاظ على ثبات البنوك و HTTPS وأولوية الألعاب والتبديل التلقائي عند الانقطاع.',
    summaryEn: 'Combines 2 or 3 WAN lines (Starlink / Fiber) using sticky PCC load balancing, gaming/VoIP priority, and check-gateway auto-failover.',
    stepsAr: [
      'اختر عدد الخطوط (خطان أو 3 خطوط) وأدخل اسم المنفذ و Gateway لكل خط واسم جسر المشتركين (bridge-LAN).',
      'اضغط "تطبيق طريقة اسماعيل بالدمج 🚀" لتطبيق قواعد PCC (both-addresses-and-ports) و NAT ومسارات Failover الموسومة جميعها بـ Ismaeil_LB.',
      'لإزالة الدمج والعودة لإعداداتك السابقة بأمان دون المساس بأي قاعدة أخرى اضغط "تراجع / إلغاء الدمج 🛑".',
    ],
    stepsEn: [
      'Select 2 or 3 WAN lines, fill in interface names, gateways, and LAN bridge.',
      'Click "Apply Ismaeil\'s Method 🚀" to push PCC mangle, NAT masquerade, and check-gateway failover routes tagged Ismaeil_LB.',
      'Click "Rollback / Remove Load Balancing 🛑" anytime to remove only Ismaeil_LB rules safely.',
    ],
  },
  {
    moduleId: 'radius_vouchers',
    titleAr: '19. النسخ الاحتياطي ونقل البيانات للراديوس (تصدير / استيراد Excel & DMA) 📊',
    titleEn: '19. Cloud RADIUS Backup & Bulk Migration (Excel & DMA) 📊',
    summaryAr: 'تصدير نسخة احتياطية كاملة لجميع بطاقات ومشتركي الراديوس بصيغة Excel (.xlsx) أو DMA (.csv)، واستيراد آلاف البطاقات فورياً من أي نظام راديوس آخر.',
    summaryEn: 'Export complete RADIUS cards/users to Excel (.xlsx) or DMA (.csv), and bulk-import thousands of cards atomically from external RADIUS systems.',
    stepsAr: [
      'في أعلى قسم الراديوس السحابي افتح لوحة "النسخ الاحتياطي ونقل البيانات (تصدير / استيراد)" واضغط "تصدير نسخة احتياطية Excel (.xlsx) 📊" أو "تصدير بصيغة DMA (.csv) 📄" لحفظ جميع البطاقات وتفاصيل الوقت والحصة وتاريخ الانتهاء على الويب أو الهاتف (APK).',
      'لنقل بطاقات من راديوس آخر اختر تبويب "استيراد بصيغة DMA (.csv / .txt)" أو "استيراد من ملف Excel (.xlsx / .xls)" وارفع الملف أو الصق البيانات مع اختيار مطابقة الباقة التلقائية أو ربطها بباقة محددة.',
      'اضغط "استيراد وحفظ فوري" ليتم رفع آلاف البطاقات ذرياً عبر PATCH إلى /radius_data/{tenantUuid}/cards خلال ثوانٍ وتفعيلها فوراً على خادم الراديوس 204.152.220.44.',
    ],
    stepsEn: [
      'Open the "Backup & Data Migration (Export / Import)" panel in Cloud RADIUS and click Export Excel (.xlsx) or Export DMA (.csv) on Web or Android APK.',
      'Switch between "Import DMA (.csv / .txt)" and "Import Excel (.xlsx / .xls)" to parse usernames, passwords, packages, remaining time/data, and expiry dates.',
      'Click Atomic Bulk Import to sync thousands of cards via Firebase PATCH to /radius_data/{tenantUuid}/cards in seconds with immediate RADIUS server activation.',
    ],
  },
  {
    moduleId: 'mikrotik_lab',
    titleAr: '20. المحاكي البصري التفاعلي للشبكات (Visual Packet Tracer Lab) 🧪',
    titleEn: '20. Interactive Visual Packet Tracer Lab (All 5 Vendors) 🧪',
    summaryAr: 'مختبر شبكات متكامل باللمس والماوس داخل كل قسم شركة (MikroTik، Cisco، Ubiquiti، pfSense، Huawei/ZTE) لربط الكابلات وفحص الحزم ودمج السرعات.',
    summaryEn: 'Touch & mouse interactive network topology and packet simulator embedded inside all 5 vendor workspaces.',
    stepsAr: [
      'اضغط "تحميل جاهز للـ Lab" أو أضف أجهزة (WAN، راوتر، OLT، سبلتر، ONU، سويتش، جهاز مشترك) واسحبها بحرية على اللوحة.',
      'اختر نوع الكابل (نحاسي Copper، فايبر Fiber، لاسلكي Wireless) ثم صل المنافذ — تظهر النقاط الخضراء 🟢 أو الحمراء 🔴 فوراً حسب التوافق.',
      'انقر أي جهاز لبرمجته عبر الواجهة الرسومية GUI أو تيرمينال CLI المباشر ثم اضغط "اختبار الاتصال والدمج والسرعة" لمشاهدة تدفق الحزم ودمج الخطوط (مثل 20+30 = 50 Mbps) أو تحديد العطل الدقيق.',
    ],
    stepsEn: [
      'Load any ready-made vendor preset or add WAN, Router, RADIUS, OLT, Splitter, ONU, Switch, and CPE devices on the canvas.',
      'Pick Copper, Fiber, or Wireless media to wire ports together with live green 🟢 / red 🔴 link validation.',
      'Click any node to configure via dual Visual GUI + Vendor CLI Terminal, then run the Live Packet & Speed Test to trace packets and Multi-WAN bonding.',
    ],
  },
  {
    moduleId: 'ubiquiti_pro',
    titleAr: '21. قسم Ubiquiti الاحترافي (EdgeOS / UniFi / AirMAX) 📡',
    titleEn: '21. Ubiquiti Pro Suite (EdgeOS / UniFi / AirMAX) 📡',
    summaryAr: 'توليد أوامر EdgeRouter لدمج الخطوط Multi-WAN و NAT و DHCP Option 43 وربط Cloud RADIUS، بجانب إعدادات أطباق AirMAX PtP.',
    summaryEn: 'Generate EdgeRouter Multi-WAN & RADIUS CLI, DHCP Option 43 TR-069 enrollment, and AirMAX PtP bridge configurations.',
    stepsAr: [
      'أدخل واجهات WAN1/WAN2 و LAN واضبط خيارات دمج الخطوط و TR-069 Option 43 و RADIUS Server (204.152.220.44).',
      'انتقل إلى تبويب AirMAX PtP لضبط وضع AP/Station والتردد وعرض القناة ومفتاح WPA2.',
      'جرب الربط الكامل بين EdgeRouter وطبق AirMAX داخل تبويب "المحاكي البصري التفاعلي".',
    ],
    stepsEn: [
      'Configure WAN1/WAN2, LAN CIDR, Load Balancing, TR-069 Option 43, and Cloud RADIUS authentication.',
      'Switch to AirMAX PtP for AP/Station WDS bridge parameters and TR-069 ACS enrollment.',
      'Test live packet flow from EdgeRouter through AirMAX wireless links in the embedded Visual Lab.',
    ],
  },
  {
    moduleId: 'pfsense_pro',
    titleAr: '22. قسم pfSense / OPNsense وبوابات Multi-WAN 🛡️',
    titleEn: '22. pfSense / OPNsense Multi-WAN & RADIUS Firewall 🛡️',
    summaryAr: 'توليد قواعد PF Outbound NAT و Gateway Group لدمج الخطوط وتكامل FreeRADIUS / Captive Portal وتمرير TR-069.',
    summaryEn: 'Generate PF Outbound NAT, Multi-WAN Gateway Groups, Cloud RADIUS Captive Portal settings, and firewall pass rules.',
    stepsAr: [
      'اختر المنصة (pfSense أو OPNsense) وحدد منافذ WAN و LAN وبوابات الإنترنت.',
      'فعّل Gateway Group Multi-WAN و Cloud RADIUS (204.152.220.44) لنسخ القواعد الجاهزة.',
      'اختبر الدمج وسيرفر PPPoE/RADIUS داخل تبويب "المحاكي البصري التفاعلي".',
    ],
    stepsEn: [
      'Choose pfSense or OPNsense and assign WAN1/WAN2/LAN interfaces and gateways.',
      'Enable Multi-WAN Gateway Group and Cloud RADIUS Captive Portal integration.',
      'Simulate multi-WAN packet splitting and RADIUS secret validation inside the Visual Lab tab.',
    ],
  },
  {
    moduleId: 'huawei_zte_pro',
    titleAr: '23. قسم Huawei / ZTE (OLT & BRAS Pro) 🔌',
    titleEn: '23. Huawei / ZTE (OLT & BRAS Pro) 🔌',
    summaryAr: 'برمجة Huawei MA5608T/MA5800 OLT و ZTE C320/C600 OLT و Huawei NE40E BRAS من الصفر مع ربط TR-069 ACS و RADIUS.',
    summaryEn: 'Zero-to-hero CLI generator for Huawei MA5608T/MA5800 OLT, ZTE C320/C600 OLT, and Huawei BRAS with TR-069 ACS.',
    stepsAr: [
      'اختر طراز الجهاز (Huawei OLT أو ZTE OLT أو Huawei BRAS) وحدد منفذ GPON و VLAN وسرعة DBA وسيريال ONT.',
      'يتم حقن خادم TR-069 ACS (http://204.152.220.44:7547) و Cloud RADIUS (204.152.220.44) تلقائياً في السكربت.',
      'انتقل إلى تبويب "المحاكي البصري التفاعلي" لمحاكاة إشارة الفايبر (dBm) وتسجيل ONU وتمرير الحزم حتى المشترك.',
    ],
    stepsEn: [
      'Select Huawei OLT, ZTE OLT, or Huawei BRAS and enter slot/port, Service VLAN, DBA speed, and ONT serial.',
      'TR-069 ACS (http://204.152.220.44:7547) and Cloud RADIUS endpoints are automatically configured.',
      'Open the Visual Lab tab to test optical RX dBm loss, ONT registration, and VLAN continuity.',
    ],
  },
];

const FAQS = [
  {
    qAr: 'هل يعمل النظام بدون إنترنت أو بدون أي مفتاح API خارجي؟',
    qEn: 'Does Shaban MikroCore work 100% offline without external AI API keys?',
    aAr: 'نعم، جميع المحركات الهندسية (MikroTik v6/v7، Cisco IOS، المساعد ismaeil AI، المحاكي، ومولد QR للطباعة) مدمجة محلياً وتعمل دون اتصال، بينما يتيح الربط السحابي التحكم الحي خلف CGNAT عبر Firebase RTDB.',
    aEn: 'Yes. All engineering engines (MikroTik v6/v7, Cisco IOS, ismaeil AI, Sandbox, and A4 QR generator) run 100% locally offline, while Firebase Cloud Agent adds optional live telemetry and push control behind CGNAT.',
  },
  {
    qAr: 'كيف تعمل طباعة صفحات A4 الاحترافية للبطاقات؟',
    qEn: 'How does the Pro A4 PDF Voucher Print Studio work?',
    aAr: 'بعد توليد البطاقات افتح استوديو الطباعة واختر 24 أو 32 بطاقة في الصفحة واضغط "طباعة صفحة A4 احترافية (PDF) 🖨️" لتنسيق صفحة قص قياسية بـ 4 أعمدة مع QR ورقم الدعم واسم الشبكة.',
    aEn: 'Open Print Studio after generating a voucher batch, pick 24 or 32 cards per A4 sheet, and click "Print Pro A4 Page (PDF) 🖨️" for a 4-column cut-ready grid with QR codes, support phone, and network title.',
  },
  {
    qAr: 'كيف يتم عزل بيانات كل مشترك عن المشتركين الآخرين؟',
    qEn: 'How is Multi-Tenant data isolation enforced?',
    aAr: 'كل حساب يمتلك Tenant UUID فريد يعزل الراوترات، البطاقات، الموزعين، المشتركين المنزليين، والفواتير داخل نطاق تخزين مستقل تماماً مع تشفير كلمات المرور بـ SHA-256.',
    aEn: 'Every customer receives a unique Tenant UUID isolating routers, vouchers, resellers, PPPoE subscribers, and backups in separate namespaces with SHA-256 hashed credentials.',
  },
];

export const UserGuideModule: React.FC<UserGuideModuleProps> = ({ lang, onNavigateModule }) => {
  const [query, setQuery] = useState('');

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GUIDE_CARDS;
    return GUIDE_CARDS.filter(
      (c) =>
        c.titleAr.toLowerCase().includes(q) ||
        c.titleEn.toLowerCase().includes(q) ||
        c.summaryAr.toLowerCase().includes(q) ||
        c.summaryEn.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-cyan-400" />
            <span>
              {lang === 'ar'
                ? 'الدليل التعليمي التفاعلي الشامل'
                : 'Interactive Engineering User Guide'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {lang === 'ar'
              ? 'أكاديمية متكاملة لشرح كل وحدات المنصة، طرق الربط، RADIUS، Cisco IOS، والإدارة المالية.'
              : 'Bilingual interactive academy covering all 14 platform modules, linking methods, RADIUS, Cisco CLI, and WISP finance.'}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'ar' ? 'ابحث في الدليل...' : 'Search user guide...'}
            className="w-full rounded-xl border border-slate-700 bg-[#050A18] ps-9 pe-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* Attribution & Permissions Banner */}
      <div
        data-testid="user-guide-attribution-banner"
        className="noc-glass rounded-2xl border border-cyan-400/45 bg-gradient-to-r from-cyan-500/12 via-indigo-500/10 to-emerald-500/12 p-4 flex items-start gap-3"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-extrabold text-cyan-200">
            {lang === 'ar'
              ? 'تفعيل الأقسام والميزات المتقدمة — Shaban MikroCore'
              : 'Advanced Modules & Features Activation — Shaban MikroCore'}
          </p>
          <p className="text-xs text-slate-200 leading-relaxed">
            {lang === 'ar'
              ? 'جميع الوحدات الهندسية المتقدمة وأقسام النظام في منصة Shaban MikroCore يتم تفعيلها وإتاحتها لكل مشترك أو موزع فرعي حسب الصلاحيات التي يمنحها السيد إسماعيل شعبان.'
              : 'All advanced engineering modules and platform sections in Shaban MikroCore are activated and delegated according to permissions granted by Mr. Ismaeil Shaban.'}
          </p>
        </div>
      </div>

      {/* Guide Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCards.map((card) => (
          <div key={`${card.moduleId}-${card.titleEn}`} className="noc-glass rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-extrabold text-cyan-300">
                  {lang === 'ar' ? card.titleAr : card.titleEn}
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateModule(card.moduleId)}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 shrink-0 cursor-pointer"
                >
                  <span>{lang === 'ar' ? 'فتح القسم' : 'Open'}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {lang === 'ar' ? card.summaryAr : card.summaryEn}
              </p>
              <ul className="space-y-1.5 text-xs text-slate-400">
                {(lang === 'ar' ? card.stepsAr : card.stepsEn).map((st) => (
                  <li key={st} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{st}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>

      {/* FAQ Section */}
      <div className="noc-glass rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-cyan-400" />
          <span>{lang === 'ar' ? 'الأسئلة الشائعة (FAQ)' : 'Frequently Asked Questions'}</span>
        </h3>
        <div className="space-y-3">
          {FAQS.map((item) => (
            <div
              key={item.qEn}
              className="rounded-xl border border-slate-800 bg-[#050A18]/75 p-4 space-y-1.5"
            >
              <p className="text-xs font-bold text-cyan-200">
                {lang === 'ar' ? item.qAr : item.qEn}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {lang === 'ar' ? item.aAr : item.aEn}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
