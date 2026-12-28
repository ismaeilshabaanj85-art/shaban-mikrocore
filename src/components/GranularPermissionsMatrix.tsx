import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Lock } from 'lucide-react';
import {
  Language,
  ModuleAccessLevel,
  RbacModuleGroup,
  SubModulePermissionsMap,
} from '../types/mikrocore';
import {
  RBAC_GROUP_DEFINITIONS,
  RBAC_SUB_FEATURES,
  capAccessLevel,
  resolveSubModuleLevel,
} from '../utils/rbac';

const ACCESS_RANK: Record<ModuleAccessLevel, number> = {
  locked: 0,
  view_only: 1,
  full: 2,
};

const LEVEL_OPTIONS: ReadonlyArray<{
  id: ModuleAccessLevel;
  ar: string;
  en: string;
  activeCls: string;
}> = [
  {
    id: 'full',
    ar: 'مفعّل ✅',
    en: 'Full ✅',
    activeCls: 'bg-emerald-600 text-white border-emerald-600',
  },
  {
    id: 'view_only',
    ar: 'مشاهدة فقط 👁️',
    en: 'View Only 👁️',
    activeCls: 'bg-amber-500 text-white border-amber-500',
  },
  {
    id: 'locked',
    ar: 'مقفل 🔒',
    en: 'Locked 🔒',
    activeCls: 'bg-rose-600 text-white border-rose-600',
  },
];

interface GranularPermissionsMatrixProps {
  lang: Language;
  groupPermissions: Record<RbacModuleGroup, ModuleAccessLevel>;
  subPermissions: SubModulePermissionsMap;
  onChangeGroupLevel: (group: RbacModuleGroup, level: ModuleAccessLevel) => void;
  onChangeSubLevel: (group: RbacModuleGroup, subKey: string, level: ModuleAccessLevel) => void;
  parentGroupPermissions?: Record<RbacModuleGroup, ModuleAccessLevel>;
  testIdPrefix?: string;
}

export const GranularPermissionsMatrix: React.FC<GranularPermissionsMatrixProps> = ({
  lang,
  groupPermissions,
  subPermissions,
  onChangeGroupLevel,
  onChangeSubLevel,
  parentGroupPermissions,
  testIdPrefix = 'rbac-matrix',
}) => {
  const isAr = lang === 'ar';
  // Strictly collapsed by default behind "عرض التفاصيل ▾"
  const [expandedGroups, setExpandedGroups] = useState<Partial<Record<RbacModuleGroup, boolean>>>({});

  const toggleGroup = (group: RbacModuleGroup) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  return (
    <div className="space-y-2.5" data-testid={`${testIdPrefix}-container`}>
      {RBAC_GROUP_DEFINITIONS.map((grp) => {
        const parentMax: ModuleAccessLevel = parentGroupPermissions?.[grp.key] ?? 'full';
        const parentLocked = parentMax === 'locked';
        const currentGroupLevel = capAccessLevel(
          parentMax,
          groupPermissions[grp.key] ?? parentMax
        );
        const isExpanded = Boolean(expandedGroups[grp.key]);
        const subFeatures = RBAC_SUB_FEATURES[grp.key] ?? [];

        return (
          <div
            key={grp.key}
            data-testid={`${testIdPrefix}-row-${grp.key}`}
            className={`rounded-xl border transition ${
              parentLocked
                ? 'border-slate-200 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-800/70 opacity-80'
                : currentGroupLevel === 'full'
                ? 'border-emerald-200 bg-emerald-50/55 dark:border-emerald-500/35 dark:bg-emerald-950/35'
                : currentGroupLevel === 'view_only'
                ? 'border-amber-200 bg-amber-50/55 dark:border-amber-500/35 dark:bg-amber-950/30'
                : 'border-rose-200 bg-rose-50/55 dark:border-rose-500/35 dark:bg-rose-950/30'
            }`}
          >
            {/* Main Group Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                {parentLocked && <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {isAr ? grp.labelAr : grp.labelEn}
                </span>

                {subFeatures.length > 0 && (
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-expand-${grp.key}`}
                    onClick={() => toggleGroup(grp.key)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition active:scale-[0.98] cursor-pointer shrink-0"
                  >
                    <span>
                      {isExpanded
                        ? isAr
                          ? 'إخفاء التفاصيل ▴'
                          : 'Hide Details ▴'
                        : isAr
                        ? 'عرض التفاصيل ▾'
                        : 'Show Details ▾'}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>

              {parentLocked ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200">
                  🔒 {isAr ? 'مقفل من الإدارة' : 'Locked by Admin'}
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  {LEVEL_OPTIONS.map((opt) => {
                    const disabled = ACCESS_RANK[opt.id] > ACCESS_RANK[parentMax];
                    const selected = currentGroupLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        data-testid={`${testIdPrefix}-level-${grp.key}-${opt.id}`}
                        onClick={() => onChangeGroupLevel(grp.key, capAccessLevel(parentMax, opt.id))}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold transition active:scale-[0.98] ${
                          disabled
                            ? 'border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500 opacity-50 cursor-not-allowed'
                            : selected
                            ? `${opt.activeCls} cursor-pointer shadow-xs`
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer'
                        }`}
                      >
                        {isAr ? opt.ar : opt.en}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Collapsible Granular Sub-Features */}
            {isExpanded && subFeatures.length > 0 && (
              <div
                data-testid={`${testIdPrefix}-sublist-${grp.key}`}
                className="border-t border-slate-200/80 bg-white/85 dark:border-slate-700/80 dark:bg-slate-900/90 px-3 py-2.5 space-y-1.5 rounded-b-xl"
              >
                {subFeatures.map((sub) => {
                  const subLevel = resolveSubModuleLevel(subPermissions, currentGroupLevel, sub.key);
                  return (
                    <div
                      key={sub.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/75 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {isAr ? sub.labelAr : sub.labelEn}
                      </span>
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        {LEVEL_OPTIONS.map((opt) => {
                          const disabled =
                            parentLocked || ACCESS_RANK[opt.id] > ACCESS_RANK[currentGroupLevel];
                          const selected = subLevel === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              data-testid={`${testIdPrefix}-sub-${sub.key}-${opt.id}`}
                              onClick={() =>
                                onChangeSubLevel(
                                  grp.key,
                                  sub.key,
                                  capAccessLevel(currentGroupLevel, opt.id)
                                )
                              }
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition active:scale-[0.98] ${
                                disabled
                                  ? 'border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500 opacity-50 cursor-not-allowed'
                                  : selected
                                  ? `${opt.activeCls} cursor-pointer`
                                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer'
                              }`}
                            >
                              {isAr ? opt.ar : opt.en}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
