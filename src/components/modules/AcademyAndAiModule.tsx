import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  FlaskConical,
  Loader2,
  Play,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  AppMode,
  Language,
  ModuleId,
  RouterProfile,
  SystemAiConfig,
} from '../../types/mikrocore';
import {
  LiveRouterAiContext,
  queryHybridIsmaeilAi,
} from '../../engine/assistantEngine';
import {
  DEFAULT_SYSTEM_AI_CONFIG,
  RouterCloudTelemetry,
  cloudFetchSystemAiConfig,
  cloudSendAndAwaitRouterCommand,
} from '../../utils/firebaseCloud';
import { UserGuideModule } from './UserGuideModule';

export type AcademySubTab = 'guide' | 'ai_architect';

interface AiChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  suggestedModule?: ModuleId;
  suggestedLabel?: string;
  executableScript?: string;
  source?: 'cloud_gemini' | 'cloud_groq' | 'offline';
}

interface AcademyAndAiModuleProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid: string;
  liveTelemetry: RouterCloudTelemetry | null;
  onNavigateModule: (id: ModuleId) => void;
  onTestInSandbox: (script: string) => void;
  initialSubTab?: AcademySubTab;
  onSubTabChange?: (tab: AcademySubTab) => void;
}

export const AcademyAndAiModule: React.FC<AcademyAndAiModuleProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  liveTelemetry,
  onNavigateModule,
  onTestInSandbox,
  initialSubTab = 'guide',
  onSubTabChange,
}) => {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<AcademySubTab>(initialSubTab);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [aiConfig, setAiConfig] = useState<SystemAiConfig>(() => ({ ...DEFAULT_SYSTEM_AI_CONFIG }));
  const [pushingMsgId, setPushingMsgId] = useState<string | null>(null);
  const [execFeedback, setExecFeedback] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [messages, setMessages] = useState<AiChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'ai',
      text: isAr
        ? 'مرحباً بك في مكتب المهندس الذكي (Senior Multi-Vendor AI Architect). اسألني عن برمجة MikroTik v6/v7، توجيه Cisco OSPF/BGP، ربط صحون Ubiquiti، قواعد pfSense، أعطال FTTH OLT، أو تحسين Starlink وسأولّد لك أوامر جاهزة للتنفيذ الفوري.'
        : 'Welcome to the Senior Multi-Vendor AI Architect workspace. Ask about MikroTik v6/v7, Cisco OSPF/BGP, Ubiquiti AirMAX links, pfSense Multi-WAN, Huawei/ZTE OLT provisioning, or Starlink tuning for ready-to-run commands.',
    },
  ]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await cloudFetchSystemAiConfig();
      if (active && res.ok) {
        setAiConfig(res.config);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (subTab === 'ai_architect') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, subTab, thinking]);

  const routerContext: LiveRouterAiContext = {
    routerName: activeRouter.name,
    routerId: activeRouter.id,
    osVersion: activeRouter.osVersion,
    board: liveTelemetry?.board || activeRouter.model,
    version: liveTelemetry?.version,
    cpu: liveTelemetry?.cpu,
    temp: liveTelemetry?.temp,
    volt: liveTelemetry?.volt,
    pingMs: liveTelemetry?.pingMs,
    activeHotspot: liveTelemetry?.hotspot,
    activePppoe: liveTelemetry?.ppp,
    interfaces: liveTelemetry?.interfaces,
  };

  const quickPrompts = isAr
    ? [
        'كيف أدمج خطي Starlink + ADSL بتقنية PCC في مايكروتك؟',
        'تحليل أعطال FTTH Dying Gasp و LOS على Huawei OLT',
        'إعداد ربط Ubiquiti Rocket5AC PtP مع مايكروتك',
        'أوامر Cisco VLAN SVI + LACP مع MikroTik',
        'حظر المواقع الإباحية وتفعيل أولوية ألعاب UDP',
        'إصدار بطاقات Hotspot مع طباعة A4 و QR',
      ]
    : [
        'How to combine Starlink + ADSL using MikroTik PCC?',
        'Diagnose FTTH Dying Gasp vs LOS on Huawei OLT',
        'Configure Ubiquiti Rocket5AC PtP wireless link',
        'Cisco VLAN SVI + LACP port-channel with MikroTik',
        'Enable Safe Family DNS filter & Gaming UDP QoS',
        'Generate Cloud RADIUS Hotspot vouchers with A4 QR',
      ];

  const handleAskAi = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || thinking) return;

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setThinking(true);

    const reply = await queryHybridIsmaeilAi({
      question: q,
      lang,
      routerContext,
      aiConfig,
    });

    setThinking(false);
    setMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}`,
        sender: 'ai',
        text: reply.text,
        suggestedModule: reply.suggestedModule,
        suggestedLabel: reply.suggestedLabel,
        executableScript: reply.executableScript,
        source: reply.source,
      },
    ]);
  };

  const handleExecuteScript = async (msgId: string, script: string) => {
    if (!tenantUuid || mode !== 'live') {
      onTestInSandbox(script);
      setExecFeedback((prev) => ({
        ...prev,
        [msgId]: {
          ok: true,
          msg: isAr
            ? 'تم نقل السكربت إلى محاكي الأوامر للتجربة الآمنة ✅'
            : 'Loaded script into CLI Sandbox for safe testing ✅',
        },
      }));
      return;
    }

    setPushingMsgId(msgId);
    const res = await cloudSendAndAwaitRouterCommand(tenantUuid, activeRouter.id, script);
    setPushingMsgId(null);
    setExecFeedback((prev) => ({
      ...prev,
      [msgId]: {
        ok: res.ok,
        msg: res.ok
          ? isAr
            ? 'تم تنفيذ الأمر مباشرة على الراوتر عبر السحابة ✅'
            : 'Executed command directly on live router via Cloud Agent ✅'
          : res.error || (isAr ? 'تعذر إرسال الأمر للراوتر.' : 'Failed to push command.'),
      },
    }));
  };

  return (
    <div className="space-y-5" data-testid="workspace-academy-ai">
      {/* Header + 2 Strictly Isolated Sub-Tabs */}
      <div className="noc-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/15 text-indigo-300 shrink-0">
              {subTab === 'guide' ? <BookOpen className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {isAr
                  ? 'الأكاديمية التعليمية والمساعد الهندسي الذكي AI'
                  : 'Illustrated Guide & Senior Multi-Vendor AI Architect'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? 'شرح تطبيقي خطوة بخطوة لجميع الأنظمة مع مهندس ذكاء اصطناعي متصل ببيانات راوترك.'
                  : 'Step-by-step illustrated engineering guide paired with telemetry-aware Multi-Vendor AI.'}
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label={isAr ? 'أقسام الدليل والمساعد الذكي' : 'Guide and AI Tabs'}
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'guide'}
              data-testid="academy-subtab-guide"
              onClick={() => {
                setSubTab('guide');
                onSubTabChange?.('guide');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 min-h-[40px] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'guide'
                  ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                  : 'border-slate-800 bg-[#060B19]/80 text-slate-300 hover:border-cyan-400/40'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{isAr ? 'الدليل التعليمي المصوّر' : 'Illustrated User Guide'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'ai_architect'}
              data-testid="academy-subtab-ai"
              onClick={() => {
                setSubTab('ai_architect');
                onSubTabChange?.('ai_architect');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 min-h-[40px] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'ai_architect'
                  ? 'border-indigo-400 bg-indigo-400 text-slate-950'
                  : 'border-slate-800 bg-[#060B19]/80 text-slate-300 hover:border-indigo-400/40'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isAr ? 'المساعد الهندسي الذكي AI' : 'Senior AI Architect'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Strictly Isolated Active Tab */}
      {subTab === 'guide' && (
        <UserGuideModule lang={lang} onNavigateModule={onNavigateModule} />
      )}

      {subTab === 'ai_architect' && (
        <div className="noc-glass rounded-2xl overflow-hidden flex flex-col min-h-[560px]">
          <div className="border-b border-slate-800/80 bg-[#050A18]/80 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-indigo-300">
              <Bot className="h-4 w-4" />
              <span>
                {isAr
                  ? `السياق النشط: ${activeRouter.name} (${liveTelemetry?.board || activeRouter.model})`
                  : `Active Context: ${activeRouter.name} (${liveTelemetry?.board || activeRouter.model})`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]" dir="ltr">
              {typeof liveTelemetry?.cpu === 'number' && (
                <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                  CPU: {liveTelemetry.cpu}%
                </span>
              )}
              {typeof liveTelemetry?.pingMs === 'number' && (
                <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                  Ping: {liveTelemetry.pingMs} ms
                </span>
              )}
            </div>
          </div>

          <div className="p-4 border-b border-slate-800/60 flex flex-wrap gap-2 bg-[#060B19]/50">
            {quickPrompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => void handleAskAi(p)}
                className="rounded-xl border border-slate-700/80 bg-[#0B142B]/85 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-indigo-400/50 hover:text-indigo-200 transition cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[460px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-2xl border p-4 space-y-3 text-xs leading-relaxed ${
                    m.sender === 'user'
                      ? 'border-cyan-500/35 bg-cyan-500/15 text-white'
                      : 'border-slate-700/80 bg-[#050A18]/85 text-slate-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>

                  {m.executableScript && (
                    <div className="space-y-2 rounded-xl border border-slate-800 bg-[#030712] p-3">
                      <pre
                        dir="ltr"
                        className="overflow-x-auto font-mono text-[11px] text-emerald-300 whitespace-pre-wrap"
                      >
                        {m.executableScript}
                      </pre>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onTestInSandbox(m.executableScript!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                        >
                          <FlaskConical className="h-3 w-3" />
                          <span>{isAr ? 'تجربة في المحاكي' : 'Test in Sandbox'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={pushingMsgId === m.id}
                          onClick={() => void handleExecuteScript(m.id, m.executableScript!)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-300 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          <span>
                            {mode === 'live'
                              ? isAr
                                ? 'تنفيذ على السيرفر'
                                : 'Push to Router'
                              : isAr
                              ? 'تحميل للمحاكي'
                              : 'Load Sandbox'}
                          </span>
                        </button>
                      </div>
                      {execFeedback[m.id] && (
                        <p
                          className={`text-[11px] font-bold ${
                            execFeedback[m.id].ok ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {execFeedback[m.id].msg}
                        </p>
                      )}
                    </div>
                  )}

                  {m.suggestedModule && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule(m.suggestedModule!)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/25 cursor-pointer"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      <span>{m.suggestedLabel || m.suggestedModule}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {thinking && (
              <div className="flex items-center gap-2 text-xs text-indigo-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isAr ? 'جارٍ التحليل وتوليد الأوامر...' : 'Analyzing telemetry & generating commands...'}</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAskAi(input);
            }}
            className="border-t border-slate-800/80 bg-[#050A18]/85 p-3.5 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isAr
                  ? 'اكتب سؤالك الهندسي (MikroTik / Cisco / Ubiquiti / pfSense / FTTH / RADIUS)...'
                  : 'Ask your networking question (MikroTik / Cisco / Ubiquiti / pfSense / FTTH / RADIUS)...'
              }
              className="flex-1 rounded-xl border border-slate-700 bg-[#0B142B] px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-400 to-cyan-400 px-4 py-2.5 min-h-[40px] text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isAr ? 'إرسال' : 'Ask AI'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
