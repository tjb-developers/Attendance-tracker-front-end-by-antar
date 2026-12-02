import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { announcementsApi } from '../../services/apiClient';
import { appConfirm } from '../common/AppDialog';
import {
  Megaphone,
  FileText,
  Type,
  Upload,
  Trash2,
  Plus,
  X,
  CheckCircle2,
  AlertTriangle,
  FileCheck2,
  Building2,
  Edit2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Eye,
  Search,
} from 'lucide-react';
import { Announcement, AnnouncementType } from '../../types';

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function decompressBase64ToPdfBlob(base64: string): Promise<Blob> {
  const bytes = base64ToUint8(base64);
  return new Blob([bytes as unknown as BufferSource], { type: 'application/pdf' });
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const Announcements: React.FC = () => {
  const {
    currentUser,
    announcements,
    addAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    refreshData,
    offices,
    filteredEmployees,
    selectedOfficeId,
  } = useApp();

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [directAnnouncements, setDirectAnnouncements] = useState<Announcement[] | null>(null);
  const [viewingAnnouncement, setViewingAnnouncement] = useState<Announcement | null>(null);

  const cleanPdfValue = (val: any): string | null => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
      return null;
    }
    return trimmed;
  };

  const normalizeAnn = (a: any): Announcement => {
    const textVal = a.content ?? a.announcement_text ?? a.text ?? a.description ?? null;
    const pdfVal =
      cleanPdfValue(a.announcement_PDF) ??
      cleanPdfValue(a.announcement_pdf) ??
      cleanPdfValue(a.pdf_url) ??
      cleanPdfValue(a.pdf_base64);
    const hasText = Boolean(textVal && String(textVal).trim());
    const hasPdf = Boolean(pdfVal);
    return {
      ...a,
      id: a.id || a.announcement_id || '',
      title: a.title || a.announcement_title || '',
      announcement_title: a.announcement_title || a.title || '',
      content: hasText ? String(textVal) : null,
      announcement_text: hasText ? String(textVal) : null,
      pdf_base64: pdfVal,
      announcement_PDF: pdfVal,
      pdf_url: pdfVal,
      type: hasText && hasPdf ? 'both' : hasPdf ? 'pdf' : 'text',
      office_id: a.office_id ?? null,
      created_at: a.created_at || new Date().toISOString(),
    };
  };

  const fetchAnnouncementsDirect = useCallback(async () => {
    setLoadError(null);
    const res = await announcementsApi.getAll({ office_id: selectedOfficeId });
    if (res.error) {
      setLoadError(res.error);
      return;
    }
    const raw = res.data;
    const arr = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.data)
        ? raw.data
        : Array.isArray(raw?.announcements)
          ? raw.announcements
          : Array.isArray(raw?.items)
            ? raw.items
            : (raw && typeof raw === 'object' ? Object.values(raw).find(Array.isArray) : null) || [];
    setDirectAnnouncements((arr as any[]).map(normalizeAnn));
  }, [selectedOfficeId]);

  useEffect(() => {
    fetchAnnouncementsDirect();
  }, [fetchAnnouncementsDirect]);

  const effectiveAnnouncements = directAnnouncements ?? announcements;

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'text' | 'pdf' | 'both'>('all');

  const announcementStats = useMemo(() => {
    let textOnly = 0;
    let pdfOnly = 0;
    let both = 0;
    for (const ann of effectiveAnnouncements) {
      const hasText = Boolean(ann.content && ann.content.trim());
      const hasPdf = Boolean(
        cleanPdfValue(ann.announcement_PDF) ||
          cleanPdfValue(ann.pdf_url) ||
          cleanPdfValue(ann.pdf_base64)
      );
      if (hasText && hasPdf) both += 1;
      else if (hasPdf) pdfOnly += 1;
      else textOnly += 1;
    }
    return {
      total: effectiveAnnouncements.length,
      textOnly,
      pdfOnly,
      both,
    };
  }, [effectiveAnnouncements]);

  const filteredAnnouncements = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return effectiveAnnouncements.filter((ann) => {
      const hasText = Boolean(ann.content && ann.content.trim());
      const hasPdf = Boolean(
        cleanPdfValue(ann.announcement_PDF) ||
          cleanPdfValue(ann.pdf_url) ||
          cleanPdfValue(ann.pdf_base64)
      );
      const itemType: AnnouncementType = hasText && hasPdf ? 'both' : hasPdf ? 'pdf' : 'text';

      if (typeFilter !== 'all' && itemType !== typeFilter) return false;
      if (selectedOfficeId && selectedOfficeId !== 'all' && ann.office_id && ann.office_id !== selectedOfficeId) {
        return false;
      }

      if (q) {
        const offName = ann.office_id
          ? offices.find((o) => o.id === ann.office_id)?.office_name || ''
          : '';
        const matches =
          (ann.title || '').toLowerCase().includes(q) ||
          (ann.content || '').toLowerCase().includes(q) ||
          (ann.file_name || '').toLowerCase().includes(q) ||
          offName.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    }).sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return (isNaN(tB) ? 0 : tB) - (isNaN(tA) ? 0 : tA);
    });
  }, [effectiveAnnouncements, searchTerm, typeFilter, selectedOfficeId, offices]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, typeFilter, selectedOfficeId]);

  const totalPages = Math.max(1, Math.ceil(filteredAnnouncements.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAnnouncements = filteredAnnouncements.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([fetchAnnouncementsDirect(), refreshData()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const getDefaultOfficeId = () =>
    selectedOfficeId && selectedOfficeId !== 'all'
      ? selectedOfficeId
      : currentUser?.assigned_office_ids?.[0] || offices[0]?.id || '';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<AnnouncementType>('text');
  const [textContent, setTextContent] = useState('');
  const [targetType, setTargetType] = useState<'office' | 'employee'>('office');
  const [targetOfficeId, setTargetOfficeId] = useState<string>(getDefaultOfficeId);
  const [targetEmpIds, setTargetEmpIds] = useState<string[]>([]);
  const [empSearchTerm, setEmpSearchTerm] = useState('');

  // PDF state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [isCompressed, setIsCompressed] = useState(false);
  const [originalBytes, setOriginalBytes] = useState(0);
  const [compressedBytes, setCompressedBytes] = useState(0);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const showToast = (t: 'success' | 'error', text: string) => {
    setToast({ type: t, text });
    setTimeout(() => setToast(null), 4500);
  };

  const resetForm = () => {
    setEditingAnnouncement(null);
    setTitle('');
    setType('text');
    setTextContent('');
    setPdfFile(null);
    setPdfFileName('');
    setPdfBase64('');
    setIsCompressed(false);
    setOriginalBytes(0);
    setCompressedBytes(0);
    setFormError(null);
    setTargetType('office');
    setTargetOfficeId(getDefaultOfficeId());
    setTargetEmpIds([]);
    setEmpSearchTerm('');
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  const openEditModal = (ann: Announcement) => {
    setEditingAnnouncement(ann);
    setTitle(ann.announcement_title || ann.title || '');
    setTextContent(ann.announcement_text ?? ann.content ?? '');
    const existingPdf = ann.announcement_PDF || ann.pdf_url || ann.pdf_base64 || '';
    setPdfFile(null);
    setPdfBase64(existingPdf);
    setPdfFileName(ann.file_name || (existingPdf ? 'Attached PDF' : ''));
    setIsCompressed(Boolean(ann.is_compressed));
    setOriginalBytes(ann.original_size_bytes || 0);
    setCompressedBytes(ann.compressed_size_bytes || 0);
    const resolvedEmpIds = Array.isArray(ann.emp_ids)
      ? ann.emp_ids
      : ann.emp_id
        ? [ann.emp_id]
        : [];
    const resolvedType: 'office' | 'employee' =
      ann.target_type === 'employee' || resolvedEmpIds.length > 0 ? 'employee' : 'office';
    setTargetType(resolvedType);
    setTargetOfficeId(ann.office_id || getDefaultOfficeId());
    setTargetEmpIds(resolvedEmpIds);
    setEmpSearchTerm('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFormError('Only PDF files are allowed for PDF announcements.');
      return;
    }

    setFormError(null);
    setIsCompressing(true);
    try {
      const rawBuffer = await file.arrayBuffer();
      const rawBytes = new Uint8Array(rawBuffer);
      const dataUri = `data:application/pdf;base64,${uint8ToBase64(rawBytes)}`;
      setPdfFile(file);
      setPdfFileName(file.name);
      setPdfBase64(dataUri);
      setIsCompressed(false);
      setOriginalBytes(rawBytes.byteLength);
      setCompressedBytes(rawBytes.byteLength);
    } catch {
      setFormError('Failed to encode PDF file.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasText = Boolean(textContent.trim());
    const hasPdf = Boolean(pdfBase64);

    if (!title.trim()) {
      setFormError('Announcement title is required.');
      return;
    }
    if (!hasText && !hasPdf) {
      setFormError('Please enter announcement text or attach a PDF file (at least one is required).');
      return;
    }
    if (targetType === 'office' && (!targetOfficeId || targetOfficeId === 'all')) {
      setFormError('Please select a target office.');
      return;
    }
    if (targetType === 'employee' && targetEmpIds.length === 0) {
      setFormError('Please select at least one target employee.');
      return;
    }
    const resolvedEmpOffice =
      targetType === 'employee'
        ? filteredEmployees.find((emp) => emp.id === targetEmpIds[0])?.office_id ||
          (targetOfficeId && targetOfficeId !== 'all' ? targetOfficeId : offices[0]?.id || '')
        : targetOfficeId;
    if (!resolvedEmpOffice || resolvedEmpOffice === 'all') {
      setFormError('Please select a valid target office.');
      return;
    }
    setFormError(null);

    const computedType: AnnouncementType = hasText && hasPdf ? 'both' : hasPdf ? 'pdf' : 'text';

    setIsSubmitting(true);
    const ok = editingAnnouncement
      ? await updateAnnouncement(editingAnnouncement.id, {
          title: title.trim(),
          announcement_title: title.trim(),
          type: computedType,
          content: hasText ? textContent.trim() : null,
          announcement_text: hasText ? textContent.trim() : null,
          ...(hasPdf
            ? {
                pdf_base64: pdfBase64,
                announcement_PDF: pdfBase64,
                pdfFile,
              }
            : {}),
          target_type: targetType,
          target_scope: targetType === 'employee' ? 'employees' : 'office',
          office_id: resolvedEmpOffice,
          emp_ids: targetType === 'employee' ? targetEmpIds : [],
          target_emp_ids: targetType === 'employee' ? targetEmpIds : [],
          emp_id: targetType === 'employee' ? targetEmpIds[0] || null : null,
        })
      : await addAnnouncement({
          title: title.trim(),
          announcement_title: title.trim(),
          type: computedType,
          content: hasText ? textContent.trim() : null,
          announcement_text: hasText ? textContent.trim() : null,
          ...(hasPdf
            ? {
                pdf_base64: pdfBase64,
                announcement_PDF: pdfBase64,
                pdfFile,
                file_name: pdfFileName,
                original_size_bytes: originalBytes,
                compressed_size_bytes: compressedBytes,
              }
            : {}),
          target_type: targetType,
          target_scope: targetType === 'employee' ? 'employees' : 'office',
          office_id: resolvedEmpOffice,
          emp_ids: targetType === 'employee' ? targetEmpIds : [],
          target_emp_ids: targetType === 'employee' ? targetEmpIds : [],
          emp_id: targetType === 'employee' ? targetEmpIds[0] || null : null,
        });
    setIsSubmitting(false);

    if (ok) {
      const wasEdit = Boolean(editingAnnouncement);
      setIsModalOpen(false);
      resetForm();
      await fetchAnnouncementsDirect();
      showToast('success', wasEdit ? 'Announcement updated successfully!' : 'Announcement published successfully!');
    }
  };

  const handleOpenPdf = async (ann: Announcement, download = false) => {
    const pdfVal =
      cleanPdfValue(ann.pdf_url) ||
      cleanPdfValue(ann.announcement_PDF) ||
      cleanPdfValue(ann.pdf_base64);
    if (!pdfVal) return;
    try {
      if (/^https?:\/\//i.test(pdfVal)) {
        if (download) {
          const a = document.createElement('a');
          a.href = pdfVal;
          a.download = ann.file_name || `${ann.title}.pdf`;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } else {
          window.open(pdfVal, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      const blob = await decompressBase64ToPdfBlob(pdfVal);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = ann.file_name || `${ann.title}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      showToast('error', 'Unable to decode PDF file.');
    }
  };

  const handleDelete = async (id: string, annTitle: string) => {
    const confirmed = await appConfirm({
      title: 'Delete Announcement',
      message: `Are you sure you want to delete "${annTitle}"? This action cannot be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (confirmed) {
      const ok = await deleteAnnouncement(id);
      if (ok) {
        await fetchAnnouncementsDirect();
        showToast('success', 'Announcement deleted.');
      }
    }
  };

  const reductionPct =
    originalBytes > 0 && compressedBytes < originalBytes
      ? Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Announcements &amp; Circulars
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-100 text-blue-900">
              Official Notices
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Publish official Text notices or PDF circulars for staff.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-xs shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => {
              resetForm();
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Announcement</span>
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)} className="p-0.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Load Error */}
      {loadError && (
        <div className="p-3.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-900 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>Failed to load announcements: {loadError}</span>
          </div>
          <button onClick={() => setLoadError(null)} className="p-0.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 flex-shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Announcements
            </p>
            <p className="text-xl font-extrabold text-slate-900 font-mono">
              {announcementStats.total}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 flex-shrink-0">
            <Type className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Text Notices
            </p>
            <p className="text-xl font-extrabold text-slate-900 font-mono">
              {announcementStats.textOnly}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 flex-shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PDF Circulars
            </p>
            <p className="text-xl font-extrabold text-slate-900 font-mono">
              {announcementStats.pdfOnly}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 flex-shrink-0">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Text &amp; PDF
            </p>
            <p className="text-xl font-extrabold text-slate-900 font-mono">
              {announcementStats.both}
            </p>
          </div>
        </div>
      </div>

      {/* Announcements List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 space-y-3 bg-slate-50/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Published Announcements ({filteredAnnouncements.length}
                {filteredAnnouncements.length !== effectiveAnnouncements.length
                  ? ` of ${effectiveAnnouncements.length}`
                  : ''}
                )
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">Text &amp; PDF</span>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title, message, or office..."
                className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'text', label: 'Text' },
                    { id: 'pdf', label: 'PDF' },
                    { id: 'both', label: 'Text & PDF' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setTypeFilter(pill.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      typeFilter === pill.id
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {filteredAnnouncements.length === 0 ? (
          <div className="p-12 text-center">
            <Megaphone className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-bold text-slate-700">
              {effectiveAnnouncements.length === 0
                ? 'No Announcements Published Yet'
                : 'No Matching Announcements'}
            </h4>
            <p className="text-xs text-slate-400 mt-1 mb-4">
              {effectiveAnnouncements.length === 0
                ? 'Click "New Announcement" to post a text notice or upload a PDF circular.'
                : 'Try clearing your search or changing the format/office filter.'}
            </p>
            {effectiveAnnouncements.length === 0 ? (
              <button
                onClick={() => {
                  resetForm();
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Announcement</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setTypeFilter('all');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {paginatedAnnouncements.map((ann) => {
              const targetOffice = ann.office_id
                ? offices.find((o) => o.id === ann.office_id)?.office_name || 'Assigned Office'
                : 'All Offices (Global)';
              const hasText = Boolean(ann.content && ann.content.trim());
              const pdfVal =
                cleanPdfValue(ann.announcement_PDF) ||
                cleanPdfValue(ann.pdf_url) ||
                cleanPdfValue(ann.pdf_base64);
              const hasPdf = Boolean(pdfVal);
              const isBoth = hasText && hasPdf;

              return (
                <div
                  key={ann.id}
                  onClick={() => setViewingAnnouncement(ann)}
                  className="px-5 py-3.5 sm:h-[96px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div
                      className={`p-2.5 rounded-xl flex-shrink-0 ${
                        isBoth
                          ? 'bg-indigo-50 text-indigo-600'
                          : hasPdf
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      {hasPdf ? <FileText className="w-5 h-5" /> : <Type className="w-5 h-5" />}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{ann.title}</h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase flex-shrink-0 ${
                            isBoth
                              ? 'bg-indigo-100 text-indigo-800'
                              : hasPdf
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {isBoth ? 'Text & PDF' : hasPdf ? 'PDF Circular' : 'Text Notice'}
                        </span>
                      </div>

                      {hasText ? (
                        <p className="text-xs text-slate-600 truncate">
                          {ann.content}
                        </p>
                      ) : hasPdf ? (
                        <p className="text-xs font-mono text-slate-500 truncate">
                          {ann.file_name || 'circular.pdf'}
                        </p>
                      ) : null}

                      <div className="flex items-center gap-2.5 text-[11px] text-slate-400 min-w-0">
                        <span className="flex items-center gap-1 truncate">
                          <Building2 className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{targetOffice}</span>
                        </span>
                        <span className="flex-shrink-0">&bull;</span>
                        <span className="flex-shrink-0">{new Date(ann.created_at).toLocaleString()}</span>
                        {hasPdf && (
                          <>
                            <span className="flex-shrink-0">&bull;</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenPdf(ann, false);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer flex-shrink-0"
                            >
                              <FileText className="w-3 h-3" />
                              <span>View PDF</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 self-end sm:self-start"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setViewingAnnouncement(ann)}
                      title="View Full Announcement"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(ann)}
                      title="Edit Announcement"
                      className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ann.id, ann.title)}
                      title="Delete Announcement"
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination (10 per page) */}
        {filteredAnnouncements.length > PAGE_SIZE && (
          <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 font-medium">
              Showing{' '}
              <strong className="text-slate-800">
                {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredAnnouncements.length)}
              </strong>{' '}
              of <strong className="text-slate-800">{filteredAnnouncements.length}</strong> announcements
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2.5 py-1 font-mono font-bold text-slate-700">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Announcement Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-fade-in">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    {editingAnnouncement ? 'Edit Announcement' : 'Publish Announcement'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Add text, a PDF circular, or both (at least one required)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                    <span>{formError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormError(null)}
                    className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                  Announcement Title <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Revised Office Timings / Circular No. 14"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              {/* Text Message */}
              <div>
                <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                  Announcement Message
                </label>
                <textarea
                  rows={4}
                  value={textContent}
                  onChange={(e) => {
                    setTextContent(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Write your announcement text here..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              {/* PDF Attachment */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                    Attach PDF File
                  </label>
                  {pdfBase64 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPdfFile(null);
    setPdfFileName('');
                        setPdfBase64('');
                        setIsCompressed(false);
                        setOriginalBytes(0);
                        setCompressedBytes(0);
                        if (pdfInputRef.current) pdfInputRef.current.value = '';
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:text-rose-800 underline cursor-pointer"
                    >
                      Remove PDF
                    </button>
                  )}
                </div>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handlePdfSelect}
                  className="hidden"
                />

                <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 text-center space-y-2.5">
                  {isCompressing ? (
                    <p className="text-xs font-bold text-blue-700 animate-pulse">
                      Preparing PDF file...
                    </p>
                  ) : pdfBase64 ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                      <FileCheck2 className="w-4 h-4" />
                      <span>
                        {pdfFileName}
                        {originalBytes > 0 ? ` (${formatBytes(originalBytes)})` : ''}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Select any PDF file to attach.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-blue-600" />
                    <span>{pdfBase64 ? 'Change PDF File' : 'Choose PDF File'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1.5">
                    Target Audience <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetType('office');
                        if (formError) setFormError(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        targetType === 'office'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Specific Office
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetType('employee');
                        if (formError) setFormError(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        targetType === 'employee'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Specific Employee(s)
                    </button>
                  </div>
                </div>

                {targetType === 'office' && (
                  <div>
                    <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                      Target Office <span className="text-rose-600">*</span>
                    </label>
                    <select
                      required
                      value={targetOfficeId}
                      onChange={(e) => {
                        setTargetOfficeId(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold focus:bg-white focus:outline-none"
                    >
                      <option value="">Select Target Office</option>
                      {offices.map((off) => (
                        <option key={off.id} value={off.id}>
                          {off.office_name} {off.office_code ? `(${off.office_code})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {targetType === 'employee' && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                        Select Employees ({targetEmpIds.length} selected)
                      </span>
                      {targetEmpIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTargetEmpIds([])}
                          className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Clear Selection
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Search employee name or code..."
                      value={empSearchTerm}
                      onChange={(e) => setEmpSearchTerm(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 bg-white border border-slate-200 rounded-lg">
                      {filteredEmployees
                        .filter((emp) => {
                          const q = empSearchTerm.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            emp.full_name.toLowerCase().includes(q) ||
                            (emp.employee_code || '').toLowerCase().includes(q)
                          );
                        })
                        .map((emp) => {
                          const checked = targetEmpIds.includes(emp.id);
                          return (
                            <label
                              key={emp.id}
                              className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setTargetEmpIds((prev) => [...prev, emp.id]);
                                  } else {
                                    setTargetEmpIds((prev) => prev.filter((id) => id !== emp.id));
                                  }
                                  if (formError) setFormError(null);
                                }}
                                className="rounded border-slate-300 text-blue-600"
                              />
                              <span className="font-semibold text-slate-800 truncate">
                                {emp.full_name}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono ml-auto">
                                {emp.employee_code}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isCompressing}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? editingAnnouncement
                      ? 'Updating...'
                      : 'Publishing...'
                    : editingAnnouncement
                      ? 'Update Announcement'
                      : 'Publish Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Full Announcement Popup */}
      {viewingAnnouncement && (() => {
        const targetOffice = viewingAnnouncement.office_id
          ? offices.find((o) => o.id === viewingAnnouncement.office_id)?.office_name || 'Assigned Office'
          : 'All Offices (Global)';
        const hasText = Boolean(viewingAnnouncement.content && viewingAnnouncement.content.trim());
        const pdfVal =
          cleanPdfValue(viewingAnnouncement.announcement_PDF) ||
          cleanPdfValue(viewingAnnouncement.pdf_url) ||
          cleanPdfValue(viewingAnnouncement.pdf_base64);
        const hasPdf = Boolean(pdfVal);
        const isBoth = hasText && hasPdf;

        return (
          <div
            className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setViewingAnnouncement(null)}
          >
            <div
              className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-4 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center flex-shrink-0">
                    <Megaphone className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-base truncate">{viewingAnnouncement.title}</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/15 text-sky-200 border border-white/20">
                        {isBoth ? 'Text & PDF' : hasPdf ? 'PDF Circular' : 'Text Notice'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      {targetOffice} &bull; {new Date(viewingAnnouncement.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingAnnouncement(null)}
                  className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">
                {hasText && (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Announcement Message
                    </span>
                    <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                      {viewingAnnouncement.content}
                    </p>
                  </div>
                )}

                {hasPdf && (
                  <div className="p-4 bg-blue-50/60 rounded-xl border border-blue-200/80 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 rounded-lg bg-blue-100 text-blue-700 flex-shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase text-blue-700">
                          Attached PDF Document
                        </span>
                        <span className="font-mono text-xs text-slate-800 truncate block">
                          {viewingAnnouncement.file_name || 'circular.pdf'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenPdf(viewingAnnouncement, false)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Open PDF</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingAnnouncement;
                    setViewingAnnouncement(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingAnnouncement(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

