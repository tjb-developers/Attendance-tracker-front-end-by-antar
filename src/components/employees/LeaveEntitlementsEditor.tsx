import React, { useState, useEffect, useCallback } from 'react';
import { employeesApi } from '../../services/apiClient';
import { EmployeeLeaveEntitlement, LeaveCategory } from '../../types';
import { CalendarCheck, Trash2, Plus, Save } from 'lucide-react';
import { appAlert } from '../common/AppDialog';

export interface DraftEntitlement {
  leave_category: LeaveCategory;
  is_applicable: boolean;
  period_type: 'monthly' | 'annual';
  period_year: number;
  period_month: number;
  allocated_days: number;
}

const CATEGORIES: { code: LeaveCategory; label: string }[] = [
  { code: 'CL', label: 'CL (Casual)' },
  { code: 'PL', label: 'PL (Paid Leave)' },
  { code: 'EL', label: 'EL (Earned)' },
];

export const getDefaultDraftEntitlements = (): DraftEntitlement[] => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return CATEGORIES.map((c) => ({
    leave_category: c.code,
    is_applicable: true,
    period_type: 'annual',
    period_year: y,
    period_month: m,
    allocated_days: c.code === 'CL' ? 12 : c.code === 'PL' ? 15 : 15,
  }));
};

export const serializeDraftEntitlements = (drafts: DraftEntitlement[]) =>
  drafts
    .filter((d) => d.is_applicable)
    .map((d) => ({
      leave_category: d.leave_category,
      period_type: d.period_type,
      period_year: Number(d.period_year) || new Date().getFullYear(),
      ...(d.period_type === 'monthly' ? { period_month: Number(d.period_month) || 1 } : {}),
      allocated_days: Math.max(0, Number(d.allocated_days) || 0),
      is_applicable: true,
    }));

interface CreateModeProps {
  mode: 'create';
  drafts: DraftEntitlement[];
  onChange: (next: DraftEntitlement[]) => void;
}

interface ManageModeProps {
  mode: 'manage';
  empId: string;
}

type LeaveEntitlementsEditorProps = CreateModeProps | ManageModeProps;

export const LeaveEntitlementsEditor: React.FC<LeaveEntitlementsEditorProps> = (props) => {
  if (props.mode === 'create') {
    const { drafts, onChange } = props;
    const updateRow = (cat: LeaveCategory, patch: Partial<DraftEntitlement>) => {
      onChange(drafts.map((d) => (d.leave_category === cat ? { ...d, ...patch } : d)));
    };

    return (
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
        <div className="flex items-center gap-2">
          <CalendarCheck className="w-4 h-4 text-indigo-600" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            Leave Entitlements Setup (CL / PL / EL)
          </span>
        </div>
        <div className="space-y-2">
          {drafts.map((row) => {
            const catMeta = CATEGORIES.find((c) => c.code === row.leave_category);
            return (
              <div
                key={row.leave_category}
                className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-wrap items-center gap-2.5 text-xs"
              >
                <label className="inline-flex items-center gap-1.5 min-w-[115px] font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={row.is_applicable}
                    onChange={(e) => updateRow(row.leave_category, { is_applicable: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{catMeta?.label || row.leave_category}</span>
                </label>

                {row.is_applicable && (
                  <>
                    <select
                      value={row.period_type}
                      onChange={(e) =>
                        updateRow(row.leave_category, {
                          period_type: e.target.value as 'monthly' | 'annual',
                        })
                      }
                      className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-semibold"
                    >
                      <option value="annual">Annual</option>
                      <option value="monthly">Monthly</option>
                    </select>
                    <input
                      type="number"
                      min={2020}
                      max={2100}
                      value={row.period_year}
                      onChange={(e) =>
                        updateRow(row.leave_category, { period_year: Number(e.target.value) })
                      }
                      className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono"
                      title="Year"
                    />
                    {row.period_type === 'monthly' && (
                      <select
                        value={row.period_month}
                        onChange={(e) =>
                          updateRow(row.leave_category, { period_month: Number(e.target.value) })
                        }
                        className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs"
                        title="Month"
                      >
                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                          <option key={m} value={m}>
                            M{String(m).padStart(2, '0')}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center gap-1 ml-auto">
                      <span className="text-[10px] text-slate-500 font-semibold">Days:</span>
                      <input
                        type="number"
                        min={0}
                        max={365}
                        step={0.5}
                        value={row.allocated_days}
                        onChange={(e) =>
                          updateRow(row.leave_category, { allocated_days: Number(e.target.value) })
                        }
                        className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono font-bold"
                      />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const { empId } = props;
  const [items, setItems] = useState<EmployeeLeaveEntitlement[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newCategory, setNewCategory] = useState<LeaveCategory>('CL');
  const [newPeriodType, setNewPeriodType] = useState<'monthly' | 'annual'>('annual');
  const [newYear, setNewYear] = useState<number>(new Date().getFullYear());
  const [newMonth, setNewMonth] = useState<number>(new Date().getMonth() + 1);
  const [newDays, setNewDays] = useState<number>(12);

  const loadEntitlements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await employeesApi.getLeaveEntitlements(empId);
      if (!res.error && Array.isArray(res.data?.leave_entitlements)) {
        setItems(res.data.leave_entitlements);
      } else {
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [empId]);

  useEffect(() => {
    loadEntitlements();
  }, [loadEntitlements]);

  const handleUpsert = async () => {
    setSaving(true);
    try {
      const entry = {
        leave_category: newCategory,
        period_type: newPeriodType,
        period_year: newYear,
        ...(newPeriodType === 'monthly' ? { period_month: newMonth } : {}),
        allocated_days: Math.max(0, Number(newDays) || 0),
        is_applicable: true,
      };
      const res = await employeesApi.setLeaveEntitlements(empId, [entry]);
      if (res.error) {
        appAlert(`Failed to save leave entitlement: ${res.error}`);
        return;
      }
      await loadEntitlements();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entId: string) => {
    const res = await employeesApi.deleteLeaveEntitlement(empId, entId);
    if (res.error) {
      appAlert(`Failed to delete leave entitlement: ${res.error}`);
      return;
    }
    await loadEntitlements();
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarCheck className="w-4 h-4 text-indigo-600" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            Leave Entitlements (CL / PL / EL)
          </span>
        </div>
        {loading && <span className="text-[10px] text-slate-400">Loading...</span>}
      </div>

      {items.length === 0 ? (
        <p className="text-[11px] text-slate-500">No leave quotas configured yet.</p>
      ) : (
        <div className="space-y-1.5">
          {items.map((ent) => {
            const entId = ent.entitlement_id || ent.id || '';
            const used = Number(ent.used_days ?? 0);
            const remaining = Number(
              ent.remaining_days ?? Math.max(0, Number(ent.allocated_days) - used)
            );
            return (
              <div
                key={entId || `${ent.leave_category}-${ent.period_year}-${ent.period_month}`}
                className="p-2 bg-white rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {ent.leave_category}
                  </span>
                  <span className="font-mono text-[11px] text-slate-700">
                    {ent.period_type === 'monthly'
                      ? `${ent.period_year}-${String(ent.period_month || 1).padStart(2, '0')}`
                      : `${ent.period_year} (Annual)`}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span>
                    Alloc: <strong>{ent.allocated_days}</strong>
                  </span>
                  <span className="text-amber-700">
                    Used: <strong>{used}</strong>
                  </span>
                  <span className="text-emerald-700">
                    Rem: <strong>{remaining}</strong>
                  </span>
                  {entId && used === 0 && (
                    <button
                      type="button"
                      onClick={() => handleDelete(entId)}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      title="Delete unused quota"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Update Quota Row */}
      <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value as LeaveCategory)}
          className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs font-bold"
        >
          <option value="CL">CL</option>
          <option value="PL">PL</option>
          <option value="EL">EL</option>
        </select>
        <select
          value={newPeriodType}
          onChange={(e) => setNewPeriodType(e.target.value as 'monthly' | 'annual')}
          className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs"
        >
          <option value="annual">Annual</option>
          <option value="monthly">Monthly</option>
        </select>
        <input
          type="number"
          min={2020}
          max={2100}
          value={newYear}
          onChange={(e) => setNewYear(Number(e.target.value))}
          className="w-20 px-2 py-1 bg-white border border-slate-200 rounded-md text-xs font-mono"
        />
        {newPeriodType === 'monthly' && (
          <select
            value={newMonth}
            onChange={(e) => setNewMonth(Number(e.target.value))}
            className="px-2 py-1 bg-white border border-slate-200 rounded-md text-xs"
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                M{String(m).padStart(2, '0')}
              </option>
            ))}
          </select>
        )}
        <input
          type="number"
          min={0}
          max={365}
          step={0.5}
          value={newDays}
          onChange={(e) => setNewDays(Number(e.target.value))}
          className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-md text-xs font-mono"
          placeholder="Days"
        />
        <button
          type="button"
          disabled={saving}
          onClick={handleUpsert}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60 cursor-pointer"
        >
          {saving ? <Save className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
          <span>{saving ? 'Saving...' : 'Save Quota'}</span>
        </button>
      </div>
    </div>
  );
};

