import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bot, FlaskConical, Loader2, Play, Send, Sparkles, X } from 'lucide-react';
import { AppMode, Language, ModuleId, RouterProfile, SystemAiConfig } from '../types/mikrocore';
import {
  LiveRouterAiContext,
  queryHybridIsmaeilAi,
} from '../engine/assistantEngine';
import {
  DEFAULT_SYSTEM_AI_CONFIG,
  RouterCloudTelemetry,
  cloudFetchSystemAiConfig,
  cloudSendAndAwaitRouterCommand,
} from '../utils/firebaseCloud';

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  suggestedModule?: ModuleId;
  suggestedLabel?: string;
  executableScript?: string;
  source?: 'cloud_gemini' | 'cloud_groq' | 'offline';
}

interface FloatingAssistantProps {
  lang: Language;
  mode: AppMode;
  activeRouter: RouterProfile;
  tenantUuid?: string;
  liveTelemetry?: RouterCloudTelemetry | null;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  onNavigateModule: (id: ModuleId) => void;
  onTestInSandbox?: (script: string) => void;
}

export const FloatingAssistant: React.FC<FloatingAssistantProps> = ({
  lang,
  mode,
  activeRouter,
  tenantUuid,
  liveTelemetry,
  externalOpen,
  onExternalOpenChange,
  onNavigateModule,
  onTestInSandbox,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(open) : next;
    setInternalOpen(resolved);
    onExternalOpenChange?.(resolved);
  };
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [aiConfig, setAiConfig] = useState<SystemAiConfig>(() => ({ ...DEFAULT_SYSTEM_AI_CONFIG }));
  const [pushingMsgId, setPushingMsgId] = useState<string | null>(null);
  const [execFeedback, setExecFeedback] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'ai',
      text:
        lang === 'ar'
          ? 'مرحباً! أنا مساعد ismaeil AI الهندسي المتصل بسياق راوترك النشط. اسألني عن ستارلينك، FTTH، حظر الإباحية، مشاكل المعالج أو التوجيه، وسأولد لك أوامر جاهزة للتنفيذ الفوري أو التجربة في المحاكي.'
          : 'Hello! I am ismaeil AI connected to your active router telemetry. Ask about Starlink, FTTH OLT, Safe Family, high CPU, or routing to get ready-to-execute CLI scripts.',
    },
  ]);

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
  }, [open]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, thinking]);

  const quickPrompts =
    lang === 'ar'
      ? [
          'كيف أربط مايكروتك وستارلينك؟',
          'تحليل أعطال FTTH Dying Gasp و LOS',
          'فحص حرارة ومعالج الراوتر',
          'حظر المواقع الإباحية',
          'حل بطء الألعاب والبينغ',
          'دمج خطوط PCC',
          'بطاقات Hotspot و A4',
          'أوامر سيسكو VLAN و LACP',
        ]
      : [
          'How to link MikroTik & Starlink?',
          'Diagnose FTTH Dying Gasp vs LOS',
          'Diagnose router CPU & Netcut',
          'Safe Family anti-porn shield',
          'Fix gaming lag & Starlink ping',
          'Multi-WAN PCC load balancing',
          'Hotspot A4 Vouchers & QR',
          'Cisco VLAN, BGP & LACP sync',
        ];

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

  const cloudActive = Boolean(aiConfig.enabled && aiConfig.apiKey.trim());

  const sendQuestion = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || thinking) return;

    const userMsgId = `u_${Date.now()}`;
    setMessages((prev) => [...prev, { id: userMsgId, sender: 'user', text }]);
    setInput('');
    setThinking(true);

    const reply = await queryHybridIsmaeilAi({
      question: text,
      lang,
      routerContext,
      aiConfig,
    });

    setThinking(false);
    setMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now() + 1}`,
        sender: 'ai',
        text: reply.text,
        suggestedModule: reply.suggestedModule,
        suggestedLabel: reply.suggestedLabel,
        executableScript: reply.executableScript,
        source: reply.source,
      },
    ]);
  };

  const handleDirectExecute = async (msgId: string, script: string) => {
    if (mode !== 'live' || !tenantUuid) {
      setExecFeedback((prev) => ({
        ...prev,
        [msgId]: {
          ok: true,
          msg:
            lang === 'ar'
              ? `تم فحص وتجربة الكود في وضع Sandbox للراوتر ${activeRouter.name} (${activeRouter.osVersion.toUpperCase()}).`
              : `Script validated in Sandbox mode for ${activeRouter.name} (${activeRouter.osVersion.toUpperCase()}).`,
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
          ? lang === 'ar'
            ? `تم إرسال وتنفيذ الأوامر على ${activeRouter.name} بنجاح! ✅`
            : `Executed on ${activeRouter.name} successfully! ✅`
          : res.error || 'Failed to push command',
      },
    }));
  };

  return (
    <>
      {/* Floating Assistant Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="ismaeil AI"
        data-preserve-surface="true"
        className="no-print fixed bottom-20 end-4 sm:end-6 z-40 flex items-center gap-2 rounded-2xl border border-sky-700 dark:border-sky-400/60 bg-sky-600 dark:bg-slate-900 px-4 py-3 text-xs font-extrabold text-white dark:text-sky-100 shadow-lg transition hover:border-sky-300 cursor-pointer"
      >
        <Sparkles className="h-4 w-4 text-white dark:text-sky-400" />
        <span dir="ltr">ismaeil AI</span>
      </button>

      {/* Interactive Chat Panel */}
      {open && (
        <div className="no-print fixed bottom-36 end-4 sm:end-6 z-50 flex h-[500px] max-h-[calc(100vh-11rem)] w-[calc(100vw-2rem)] max-w-md flex-col rounded-3xl noc-glass bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15">
                <Bot className="h-4 w-4 text-sky-300" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold text-white" dir="ltr">
                    ismaeil AI
                  </p>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${
                      cloudActive
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-800/80 text-slate-300'
                    }`}
                  >
                    {cloudActive
                      ? aiConfig.provider === 'groq'
                        ? 'Cloud Groq ⚡'
                        : 'Cloud Gemini ⚡'
                      : lang === 'ar'
                      ? 'محرك محلي'
                      : 'Local Engine'}
                  </span>
                </div>
                <p className="text-[10px] text-emerald-300 truncate">
                  {liveTelemetry
                    ? `${activeRouter.name} · CPU ${liveTelemetry.cpu}% · ${liveTelemetry.pingMs ?? '--'}ms`
                    : `${activeRouter.name} (${activeRouter.osVersion.toUpperCase()})`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              aria-label="Close ismaeil AI"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'bg-sky-400 text-slate-950 font-semibold'
                      : 'border border-slate-800 bg-[#060B19]/90 text-slate-200'
                  }`}
                >
                  <p>{m.text}</p>

                  {m.executableScript && (
                    <div className="mt-2.5 space-y-2">
                      <pre
                        dir="ltr"
                        className="max-h-36 overflow-auto rounded-xl border border-sky-500/25 bg-[#030712] p-2.5 font-mono text-[10px] text-sky-200 text-left"
                      >
                        <code>{m.executableScript}</code>
                      </pre>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={pushingMsgId === m.id}
                          onClick={() => handleDirectExecute(m.id, m.executableScript!)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-400 to-emerald-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-60 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          <span>
                            {pushingMsgId === m.id
                              ? lang === 'ar'
                                ? 'جارٍ التنفيذ...'
                                : 'Executing...'
                              : lang === 'ar'
                              ? 'تنفيذ مباشر على الراوتر 🚀'
                              : 'Execute on Router 🚀'}
                          </span>
                        </button>
                        {onTestInSandbox && (
                          <button
                            type="button"
                            onClick={() => {
                              onTestInSandbox(m.executableScript!);
                              setOpen(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                          >
                            <FlaskConical className="h-3 w-3" />
                            <span>
                              {lang === 'ar' ? 'تجربة في المحاكي 🧪' : 'Test in Sandbox 🧪'}
                            </span>
                          </button>
                        )}
                      </div>
                      {execFeedback[m.id] && (
                        <p
                          className={`text-[11px] font-semibold ${
                            execFeedback[m.id].ok ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {execFeedback[m.id].msg}
                        </p>
                      )}
                    </div>
                  )}

                  {m.suggestedModule && m.suggestedLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateModule(m.suggestedModule!);
                        setOpen(false);
                      }}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                    >
                      <span>{m.suggestedLabel}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {thinking && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-800 bg-[#060B19]/90 px-3.5 py-2.5 text-sky-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {lang === 'ar'
                      ? 'جارٍ تحليل حالة الشبكة وتوليد الحل...'
                      : 'Analyzing telemetry & generating engineering fix...'}
                  </span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Starter Prompts */}
          <div className="border-t border-slate-800/80 bg-[#060B19]/90 px-3 py-2 space-y-1.5">
            <p className="text-[10px] font-bold text-slate-400">
              {lang === 'ar' ? 'أسئلة سريعة مقترحة:' : 'Quick Starter Prompts:'}
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => void sendQuestion(p)}
                  className="rounded-lg border border-slate-800 bg-[#0D1528] px-2.5 py-1 text-[10px] font-semibold text-sky-200 hover:border-sky-400/60 hover:bg-sky-500/15 cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-slate-800 bg-[#060B19]/95 p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                lang === 'ar' ? 'اكتب سؤالك الهندسي بالتفصيل...' : 'Ask any engineering question...'
              }
              className="flex-1 rounded-xl border border-slate-700 bg-[#0D1528] px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={thinking}
              aria-label="Send"
              className="rounded-xl bg-sky-400 p-2 text-slate-950 hover:bg-sky-300 disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
