import React, { useMemo, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Film,
  Layers,
  Play,
  Plus,
  Search,
  Trash2,
  VolumeX,
} from 'lucide-react';
import type { SessionUser } from '../../types/mikrocore';
import {
  CustomVideoLink,
  TUTORIAL_CATEGORIES,
  TutorialCategory,
  VIDEO_TUTORIALS_CATALOG,
  VideoTutorial,
  filterTutorials,
  formatTutorialDuration,
  getTutorialTotalSeconds,
  isSafeHttpUrl,
  loadCustomVideoLinks,
  saveCustomVideoLinks,
} from '../../engine/videoTutorialsEngine';
import { SilentVideoPlayer, VideoPlayerLiveContext } from '../SilentVideoPlayer';

export interface VideoTutorialsLibraryModuleProps {
  user: SessionUser;
  initialTutorialId?: string;
  liveContext?: VideoPlayerLiveContext;
}

export function VideoTutorialsLibraryModule({
  user,
  initialTutorialId,
  liveContext,
}: VideoTutorialsLibraryModuleProps) {
  const isSuperAdmin = user.role === 'superadmin';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<TutorialCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(
    initialTutorialId || VIDEO_TUTORIALS_CATALOG[0].id
  );
  const [autoPlayTrigger, setAutoPlayTrigger] = useState(false);

  // Admin custom external links (stored locally in localStorage — zero RTDB changes)
  const [customLinks, setCustomLinks] = useState<CustomVideoLink[]>(() =>
    loadCustomVideoLinks()
  );
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<Exclude<TutorialCategory, 'all'>>('mikrotik_nth');
  const [formError, setFormError] = useState('');

  React.useEffect(() => {
    if (initialTutorialId && VIDEO_TUTORIALS_CATALOG.some((t) => t.id === initialTutorialId)) {
      setSelectedId(initialTutorialId);
      setAutoPlayTrigger(true);
    }
  }, [initialTutorialId]);

  const filtered = useMemo(
    () => filterTutorials(VIDEO_TUTORIALS_CATALOG, searchQuery, selectedCategory),
    [searchQuery, selectedCategory]
  );

  const filteredCustomLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customLinks.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return `${item.titleAr} ${item.descriptionAr}`.toLowerCase().includes(q);
    });
  }, [customLinks, searchQuery, selectedCategory]);

  const activeTutorial: VideoTutorial = useMemo(() => {
    return (
      VIDEO_TUTORIALS_CATALOG.find((t) => t.id === selectedId) ||
      filtered[0] ||
      VIDEO_TUTORIALS_CATALOG[0]
    );
  }, [selectedId, filtered]);

  const handleSelectTutorial = (id: string) => {
    setSelectedId(id);
    setAutoPlayTrigger(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddCustomLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    const title = newTitle.trim();
    const url = newUrl.trim();
    if (!title) {
      setFormError('يرجى إدخال عنوان الشرح.');
      return;
    }
    if (!isSafeHttpUrl(url)) {
      setFormError('يرجى إدخال رابط فيديو صحيح يبدأ بـ https:// أو http://');
      return;
    }
    const next: CustomVideoLink[] = [
      {
        id: `cv-${Date.now()}`,
        titleAr: title,
        url,
        descriptionAr: newDesc.trim() || 'رابط فيديو خارجي مضاف بواسطة المالك إسماعيل شعبان.',
        category: newCat,
        createdAt: new Date().toISOString(),
      },
      ...customLinks,
    ];
    setCustomLinks(next);
    saveCustomVideoLinks(next);
    setNewTitle('');
    setNewUrl('');
    setNewDesc('');
    setFormError('');
  };

  const handleDeleteCustomLink = (id: string) => {
    if (!isSuperAdmin) return;
    const next = customLinks.filter((item) => item.id !== id);
    setCustomLinks(next);
    saveCustomVideoLinks(next);
  };

  return (
    <div dir="rtl" className="space-y-6">
      {/* Header & Search */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Film className="h-3.5 w-3.5" />
                مكتبة الشروحات والفيديو 🎬
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300">
                <VolumeX className="h-3.5 w-3.5" />
                بصري صامت HD بدون صوت
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              شروحات خطوة بخطوة لكل ميزة في Shaban MikroCore + صحون Mimosa
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              شاهد حركة المؤشر والإطارات الحمراء التوضيحية مع نسخ السكريبت مباشرة أسفل المشغل.
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 px-4 py-2.5 text-center">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">عدد الشروحات</p>
            <p className="text-xl font-extrabold text-sky-700 dark:text-sky-400">
              {VIDEO_TUTORIALS_CATALOG.length + customLinks.length}
            </p>
          </div>
        </div>

        {/* Instant Arabic Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث فوراً: Mimosa C5c، B5c، دمج NTH، VPN، بطاقات QR، خريطة الأبراج، FTTH..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 ps-10 pe-4 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap gap-2">
          {TUTORIAL_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-300 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:bg-slate-700'
                }`}
              >
                {cat.labelAr}
              </button>
            );
          })}
        </div>
      </div>

      {/* Featured Active Interactive Silent Video Player */}
      <SilentVideoPlayer
        tutorial={activeTutorial}
        autoPlay={autoPlayTrigger}
        liveContext={liveContext}
      />

      {/* Tutorial Cards Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            قائمة الشروحات ({filtered.length})
          </h2>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-bold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              مسح البحث
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-8 text-center text-sm font-bold text-slate-500 dark:text-slate-300">
            لا توجد شروحات مطابقة لبحثك حالياً — جرّب كلمة أخرى مثل «Mimosa» أو «دمج» أو «راديوس».
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => {
              const isSelected = item.id === activeTutorial.id;
              const duration = formatTutorialDuration(getTutorialTotalSeconds(item));
              return (
                <article
                  key={item.id}
                  className={`flex flex-col rounded-2xl border p-4 transition shadow-sm ${
                    isSelected
                      ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-200 dark:border-sky-400 dark:bg-sky-950/35 dark:ring-sky-500/30'
                      : 'border-slate-200 bg-white hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sky-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {item.badgeAr}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <Clock className="h-3.5 w-3.5" />
                      {duration}
                    </span>
                  </div>

                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-snug mb-1.5">
                    {item.titleAr}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-4 flex-1">
                    {item.summaryAr}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <Layers className="h-3.5 w-3.5" />
                      {item.steps.length} خطوات
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectTutorial(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-sky-600 text-white hover:bg-sky-700'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{isSelected ? 'قيد العرض' : 'تشغيل الشرح 🎬'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Custom External Video Links (visible to all, editable strictly by SuperAdmin) */}
      {(filteredCustomLinks.length > 0 || isSuperAdmin) && (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                شروحات فيديو إضافية مخصصة (روابط خارجية)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                روابط YouTube أو Google Drive أو MP4 يضيفها المالك إسماعيل شعبان.
              </p>
            </div>
            {isSuperAdmin && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200">
                إدارة المالك فقط
              </span>
            )}
          </div>

          {isSuperAdmin && (
            <form
              onSubmit={handleAddCustomLink}
              className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 p-4"
            >
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="عنوان الفيديو (مثال: شرح Mimosa B11 ميداني)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
              <input
                type="url"
                dir="ltr"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as Exclude<TutorialCategory, 'all'>)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              >
                {TUTORIAL_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.labelAr}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="وصف مختصر (اختياري)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
              {formError && (
                <p className="md:col-span-2 text-xs font-bold text-rose-600 dark:text-rose-400">{formError}</p>
              )}
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة رابط فيديو جديد</span>
                </button>
              </div>
            </form>
          )}

          {filteredCustomLinks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCustomLinks.map((link) => (
                <div
                  key={link.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/75 p-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {link.titleAr}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{link.descriptionAr}</p>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 dark:text-sky-400 hover:underline pt-1"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>فتح الفيديو الخارجي</span>
                    </a>
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomLink(link.id)}
                      aria-label="حذف رابط الفيديو"
                      className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/60 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
