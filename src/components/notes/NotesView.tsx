import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Search,
  BookOpenCheck,
  PenTool,
  Download,
  Eye,
  X,
  LogIn,
  Calendar,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AdminNote, AdminNoteType } from '../../types';
import { SUBJECTS } from '../../data/mockData';
import { formatClassTrackLabel, formatSubjectLabel } from '../../utils/xpEngine';
import { downloadPdfFile, resolveMediaPlayableUrl } from '../../utils/imageUpload';
import { MathRenderer } from '../common/MathRenderer';

export const NotesView: React.FC = () => {
  const { adminNotes, isAuthenticated, setIsAuthModalOpen } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [activeNote, setActiveNote] = useState<AdminNote | null>(null);
  const [resolvedAttachmentUrl, setResolvedAttachmentUrl] = useState<string>('');
  const [resolvingAttachment, setResolvingAttachment] = useState<boolean>(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!activeNote?.attachmentUrl) {
      setResolvedAttachmentUrl('');
      setAttachmentError(null);
      setResolvingAttachment(false);
      return;
    }
    setResolvingAttachment(true);
    setAttachmentError(null);
    resolveMediaPlayableUrl(activeNote.attachmentUrl)
      .then((res) => {
        if (!active) return;
        setResolvedAttachmentUrl(res.url);
      })
      .catch((err: any) => {
        if (!active) return;
        setAttachmentError(err?.message || 'Unable to load attachment.');
      })
      .finally(() => {
        if (active) setResolvingAttachment(false);
      });
    return () => {
      active = false;
    };
  }, [activeNote]);

  const publishedNotes = useMemo(() => {
    return adminNotes.filter((note) => {
      if (!note.isPublished) return false;
      if (selectedClass !== 'all' && note.classLevel !== selectedClass) return false;
      if (selectedSubject !== 'all' && note.subjectId !== selectedSubject) return false;
      if (selectedType !== 'all' && note.noteType !== selectedType) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          note.title.toLowerCase().includes(q) ||
          note.chapter.toLowerCase().includes(q) ||
          note.topic.toLowerCase().includes(q) ||
          note.content.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [adminNotes, selectedClass, selectedSubject, selectedType, searchQuery]);

  const getTypeLabel = (noteType: AdminNoteType): string => {
    switch (noteType) {
      case 'text_note':
        return 'Study Note';
      case 'chapter_summary':
        return 'Chapter Summary';
      case 'handwritten_note':
        return 'Handwritten Note';
    }
  };

  const handleDownloadAttachment = async (note: AdminNote) => {
    if (!note.attachmentUrl) return;
    setDownloadingId(note.id);
    try {
      if (note.mimeType === 'application/pdf' || note.fileName?.toLowerCase().endsWith('.pdf')) {
        await downloadPdfFile(note.attachmentUrl, note.fileName || note.title);
      } else {
        const resolved = await resolveMediaPlayableUrl(note.attachmentUrl);
        const link = document.createElement('a');
        link.href = resolved.url || note.attachmentUrl;
        link.download = note.fileName || `${note.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 text-indigo-300 text-xs font-semibold">
            <BookOpenCheck className="w-4 h-4" />
            <span>Admin-Curated ICSE & JEE Study Notes</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Notes, Chapter Summaries & Handwritten Sheets
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Browse verified study notes, concise chapter summaries, and handwritten scan sheets organized strictly by class, subject, chapter, and topic.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes by title, chapter, or topic..."
            className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            aria-label="Filter notes by class"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            <option value="all">All Classes & Tracks</option>
            <option value="8">Class 8 ICSE</option>
            <option value="9">Class 9 ICSE</option>
            <option value="10">Class 10 ICSE</option>
            <option value="jee_foundation">JEE Foundation</option>
            <option value="jee_prep">JEE Preparation</option>
          </select>

          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Filter notes by subject"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            <option value="all">All Subjects</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            aria-label="Filter notes by format"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            <option value="all">All Note Formats</option>
            <option value="text_note">Text Study Notes</option>
            <option value="chapter_summary">Chapter Summaries</option>
            <option value="handwritten_note">Handwritten Notes</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {!isAuthenticated ? (
        <div className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Sign in to View Published Study Notes
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Registered students can read all Admin-published study notes, summaries, and handwritten sheets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : publishedNotes.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            No published notes match your filters yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Study notes, chapter summaries, and handwritten uploads published by the Administrator will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {publishedNotes.map((note) => {
            const isDownloading = downloadingId === note.id;
            return (
              <article
                key={note.id}
                className="flex flex-col justify-between p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs hover:shadow-md transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
                      {formatClassTrackLabel(note.classLevel)} • {formatSubjectLabel(note.subjectId)}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {getTypeLabel(note.noteType)}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      {note.noteType === 'handwritten_note' ? (
                        <PenTool className="w-5 h-5" />
                      ) : note.noteType === 'chapter_summary' ? (
                        <BookOpenCheck className="w-5 h-5" />
                      ) : (
                        <FileText className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-2">
                        {note.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {note.chapter}
                        {note.topic ? ` • ${note.topic}` : ''}
                      </p>
                    </div>
                  </div>

                  {note.content && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {note.content}
                    </p>
                  )}

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {note.uploadedAt}
                    </span>
                    <span className="font-semibold">ICSE</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveNote(note)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Read Note</span>
                  </button>
                  {note.attachmentUrl && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(note)}
                      disabled={isDownloading}
                      className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors cursor-pointer"
                    >
                      {isDownloading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Download</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Note Reader Modal */}
      {activeNote && (
        <div
          onClick={() => setActiveNote(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
                  {formatClassTrackLabel(activeNote.classLevel)} • {formatSubjectLabel(activeNote.subjectId)} • {getTypeLabel(activeNote.noteType)}
                </p>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {activeNote.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chapter: {activeNote.chapter}
                  {activeNote.topic ? ` • Topic: ${activeNote.topic}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNote(null)}
                aria-label="Close note reader"
                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {activeNote.attachmentUrl && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 overflow-hidden">
                  {resolvingAttachment ? (
                    <div className="h-[260px] flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                      <span>Loading attachment preview...</span>
                    </div>
                  ) : attachmentError ? (
                    <div className="p-6 text-center text-xs text-rose-500">
                      {attachmentError}
                    </div>
                  ) : activeNote.mimeType?.startsWith('image/') ? (
                    <img
                      src={resolvedAttachmentUrl || activeNote.attachmentUrl}
                      alt={activeNote.title}
                      className="w-full max-h-[420px] object-contain mx-auto"
                    />
                  ) : (
                    <iframe
                      src={resolvedAttachmentUrl || activeNote.attachmentUrl}
                      title={activeNote.title}
                      className="w-full h-[380px] border-0 bg-white"
                    />
                  )}
                  <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-500 truncate">{activeNote.fileName}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {resolvedAttachmentUrl && (
                        <a
                          href={resolvedAttachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Tab</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(activeNote)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeNote.content && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  <MathRenderer content={activeNote.content} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
