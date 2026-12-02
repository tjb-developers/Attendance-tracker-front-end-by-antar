import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { attendanceApi } from '../../services/apiClient';
import { SpecialAttendanceDate } from '../../types';
import { appAlert } from '../common/AppDialog';
import { Sparkles, Plus, Trash2, X, Building2 } from 'lucide-react';

interface SpecialDatesSectionProps {
  canManage: boolean;
}

export const SpecialDatesSection: React.FC<SpecialDatesSectionProps> = ({ canManage }) => {
  const { offices, selectedOfficeId } = useApp();
  const [items, setItems] = useState<SpecialAttendanceDate[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const todayIso = new Date().toLocaleDateString('en-CA');
  const [officeId, setOfficeId] = useState('');
  const [eventDate, setEventDate] = useState(todayIso);
  const [eventName, setEventName] = useState('');
  const [overtimeEnabled, setOvertimeEnabled] = useState(false);
  const [notes, setNotes] = useState('');

  const fetchSpecialDates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getSpecialDates({
        office_id: selectedOfficeId !== 'all' ? selectedOfficeId : undefined,
      });
      if (!res.error && Array.isArray(res.data?.special_dates)) {
        setItems(res.data.special_dates);
      } else if (!res.error && Array.isArray(res.data?.data)) {
        setItems(res.data.data);
      } else {
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedOfficeId]);

  useEffect(() => {
    fetchSpecialDates();
  }, [fetchSpecialDates]);

  const handleOpenAdd = () => {
    setOfficeId(selectedOfficeId !== 'all' ? selectedOfficeId : offices[0]?.id || '');
    setEventDate(todayIso);
    setEventName('');
    setOvertimeEnabled(false);
    setNotes('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!officeId) {
      setFormError('Please select an office.');
      return;
    }
    if (!eventDate || !eventName.trim()) {
      setFormError('Event date and event name are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await attendanceApi.setSpecialDate({
        office_id: officeId,
        event_date: eventDate,
        event_name: eventName.trim(),
        overtime_enabled: overtimeEnabled,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      if (res.error) {
        setFormError(res.error);
        return;
      }
      setIsModalOpen(false);
      await fetchSpecialDates();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: SpecialAttendanceDate) => {
    const id = item.special_date_id || item.id;
    if (!id) return;
    const res = await attendanceApi.deleteSpecialDate(id);
    if (res.error) {
      appAlert(`Failed to delete special date: ${res.error}`);
      return;
    }
    await fetchSpecialDates();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Special Programme / Function Dates
            </h3>
            <p className="text-[11px] text-slate-500">
              Override overtime rules for office programmes or special function dates.
            </p>
          </div>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Special Date</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-400">Loading special dates...</div>
      ) : items.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">
          No special programme or function dates configured.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((item) => {
            const id = item.special_date_id || item.id || `${item.office_id}-${item.event_date}`;
            const off = offices.find((o) => o.id === item.office_id);
            return (
              <div
                key={id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 text-xs">{item.event_name}</span>
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {item.event_date}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        item.overtime_enabled
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {item.overtime_enabled ? 'Overtime Enabled' : 'Overtime Disabled'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3 h-3" />
                      {off?.office_name || 'Assigned Office'}
                    </span>
                    {item.notes && (
                      <>
                        <span>&bull;</span>
                        <span>{item.notes}</span>
                      </>
                    )}
                  </div>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer self-end sm:self-center"
                    title="Delete Special Date"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canManage && isModalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-fade-in">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base">Add Special Programme Date</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                  Office *
                </label>
                <select
                  value={officeId}
                  onChange={(e) => setOfficeId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {offices.map((off) => (
                    <option key={off.id} value={off.id}>
                      {off.office_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                  Event Date *
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                  Event / Programme Name *
                </label>
                <input
                  type="text"
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="e.g. Annual Departmental Foundation Day"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">Allow Overtime on This Date</span>
                  <span className="text-[10px] text-slate-500">
                    Defaults to disabled on programme/function dates.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={overtimeEnabled}
                  onChange={(e) => setOvertimeEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600"
                />
              </label>

              <div>
                <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Special Date'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

