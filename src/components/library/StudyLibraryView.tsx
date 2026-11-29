import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderOpen,
  Search,
  Download,
  FileText,
  Image as ImageIcon,
  BookOpen,
  Eye,
  X,
  ExternalLink,
  Calendar,
  LogIn,
  Loader2,
  ShieldCheck,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AdminNote, AdminPdf } from '../../types';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';
import { MathRenderer } from '../common/MathRenderer';
import { ImageZoomViewerModal, ZoomableImageItem } from '../common/ImageZoomViewerModal';
import {
  filterAdminResourcesByClassAndSubject,
  normalizeSubjectId,
} from '../../utils/academicUtils';
import { downloadImageFile, downloadNoteAsText, downloadPdfFile } from '../../utils/downloadUtils';
import { resolveMediaPlayableUrl } from '../../utils/imageUpload';
import { formatClassTrackLabel, formatSubjectLabel } from '../../utils/xpEngine';
import {
  filterResourcesByClassAccess,
  isJeeTrack,
  normalizeStudentSchoolClass,
} from '../../utils/classPortalUtils';

type MaterialTypeTab = 'all' | 'images' | 'pdfs' | 'notes';

export const StudyLibraryView: React.FC = () => {
  const {
    user,
    isAdmin,
    adminImages,
    adminPdfs,
    adminNotes,
    activeClass,
    isAuthenticated,
    setIsAuthModalOpen,
  } = useApp();

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');
  const resolveInitialClassFilter = (track: string): string => {
    if (isAdmin) return track || 'all';
    if (isJeeTrack(track)) return 'jee';
    return studentClass;
  };

  const [materialTab, setMaterialTab] = useState<MaterialTypeTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>(() =>
    resolveInitialClassFilter(activeClass)
  );
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedChapter, setSelectedChapter] = useState<string>('all');

  const [zoomImage, setZoomImage] = useState<ZoomableImageItem | null>(null);
  const [activePdf, setActivePdf] = useState<AdminPdf | null>(null);
  const [resolvedActivePdfUrl, setResolvedActivePdfUrl] = useState<string>('');
  const [resolvingActivePdf, setResolvingActivePdf] = useState<boolean>(false);
  const [activePdfError, setActivePdfError] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [activeNote, setActiveNote] = useState<AdminNote | null>(null);

  useEffect(() => {
    setSelectedClass(resolveInitialClassFilter(activeClass));
    setSelectedChapter('all');
  }, [activeClass, studentClass, isAdmin]);

  useEffect(() => {
    let active = true;
    if (!activePdf) {
      setResolvedActivePdfUrl('');
      setActivePdfError(null);
      setResolvingActivePdf(false);
      return;
    }
    setResolvingActivePdf(true);
    setActivePdfError(null);
    resolveMediaPlayableUrl(activePdf.fileUrl)
      .then((res) => {
        if (!active) return;
        setResolvedActivePdfUrl(res.url);
      })
      .catch((err: any) => {
        if (!active) return;
        setActivePdfError(err?.message || 'Unable to open PDF viewer.');
      })
      .finally(() => {
        if (active) setResolvingActivePdf(false);
      });
    return () => {
      active = false;
    };
  }, [activePdf]);

  const classScopedImages = useMemo(
    () =>
      filterResourcesByClassAccess(adminImages, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: selectedClass,
      }),
    [adminImages, isAdmin, studentClass, selectedClass]
  );

  const classScopedPdfs = useMemo(
    () =>
      filterResourcesByClassAccess(adminPdfs, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: selectedClass,
      }),
    [adminPdfs, isAdmin, studentClass, selectedClass]
  );

  const classScopedNotes = useMemo(
    () =>
      filterResourcesByClassAccess(adminNotes, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: selectedClass,
      }),
    [adminNotes, isAdmin, studentClass, selectedClass]
  );

  // Dynamic chapter options strictly scoped to allowed class access & selectedSubject
  const availableChapters = useMemo(() => {
    const titles = new Set<string>();
    CHAPTERS_DATA.forEach((ch) => {
      if (!isAdmin && ch.classLevel !== studentClass) return;
      const classOk =
        selectedClass === 'all' ||
        (selectedClass === 'jee' ? isJeeTrack(ch.classLevel) : ch.classLevel === selectedClass);
      const subOk =
        selectedSubject === 'all' ||
        normalizeSubjectId(ch.subjectId) === normalizeSubjectId(selectedSubject);
      if (classOk && subOk) titles.add(ch.title);
    });
    [...classScopedImages, ...classScopedPdfs, ...classScopedNotes].forEach((item) => {
      const subOk =
        selectedSubject === 'all' ||
        (item.subjectId && normalizeSubjectId(item.subjectId) === normalizeSubjectId(selectedSubject));
      if (subOk && item.chapter) titles.add(item.chapter);
    });
    return Array.from(titles).sort();
  }, [
    selectedClass,
    selectedSubject,
    isAdmin,
    studentClass,
    classScopedImages,
    classScopedPdfs,
    classScopedNotes,
  ]);

  const filterCriteria = useMemo(
    () => ({
      classLevel: 'all',
      subjectId: selectedSubject,
      chapter: selectedChapter,
      searchQuery,
    }),
    [selectedSubject, selectedChapter, searchQuery]
  );

  const filteredImages = useMemo(
    () => filterAdminResourcesByClassAndSubject(classScopedImages, filterCriteria),
    [classScopedImages, filterCriteria]
  );

  const filteredPdfs = useMemo(
    () => filterAdminResourcesByClassAndSubject(classScopedPdfs, filterCriteria),
    [classScopedPdfs, filterCriteria]
  );

  const filteredNotes = useMemo(
    () => filterAdminResourcesByClassAndSubject(classScopedNotes, filterCriteria),
    [classScopedNotes, filterCriteria]
  );

  const visibleCount =
    (materialTab === 'all' || materialTab === 'images' ? filteredImages.length : 0) +
    (materialTab === 'all' || materialTab === 'pdfs' ? filteredPdfs.length : 0) +
    (materialTab === 'all' || materialTab === 'notes' ? filteredNotes.length : 0);

  const handleDownloadCloudPdf = async (pdf: AdminPdf) => {
    setDownloadingPdfId(pdf.id);
    try {
      await downloadPdfFile(pdf.fileUrl, pdf.fileName || pdf.title);
    } finally {
      setDownloadingPdfId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 text-indigo-300 text-xs font-semibold">
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Admin-Verified Study Materials Hub</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Study Materials Library
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Browse, zoom, read, and download official Diagrams &amp; Images, PDFs, and Chapter Notes published by the NEXORA Administrator — strictly isolated by ICSE Class, Subject, and Chapter.
          </p>
        </div>
      </div>

      {/* 2. Type Tabs & Filters */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {(
              [
                { id: 'all', label: `All (${filteredImages.length + filteredPdfs.length + filteredNotes.length})` },
                { id: 'images', label: `Images (${filteredImages.length})` },
                { id: 'pdfs', label: `PDFs (${filteredPdfs.length})` },
                { id: 'notes', label: `Notes (${filteredNotes.length})` },
              ] as Array<{ id: MaterialTypeTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMaterialTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  materialTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{visibleCount} Items Shown</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, chapter, topic..."
              className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none text-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedChapter('all');
            }}
            aria-label="Filter study materials by class"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            {isAdmin ? (
              <>
                <option value="all">All Classes &amp; Tracks</option>
                <option value="8">Class 8 ICSE</option>
                <option value="9">Class 9 ICSE</option>
                <option value="10">Class 10 ICSE</option>
                <option value="jee">NAXORA JEE (All)</option>
                <option value="jee_foundation">JEE Foundation</option>
                <option value="jee_prep">JEE Preparation</option>
              </>
            ) : (
              <>
                <option value="all">Class {studentClass} &amp; NAXORA JEE</option>
                <option value={studentClass}>Class {studentClass} ICSE</option>
                <option value="jee">NAXORA JEE</option>
              </>
            )}
          </select>

          <select
            value={selectedSubject}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              setSelectedChapter('all');
            }}
            aria-label="Filter study materials by subject"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            <option value="all">All 10 Subjects</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={selectedChapter}
            onChange={(e) => setSelectedChapter(e.target.value)}
            aria-label="Filter study materials by chapter"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            <option value="all">All Chapters</option>
            {availableChapters.map((chap) => (
              <option key={chap} value={chap}>
                {chap}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Sign-in Notice or Filtered Materials Grid */}
      {!isAuthenticated ? (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Sign in to View &amp; Download Official Study Materials
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Registered students can zoom diagrams, read chapter notes, preview PDFs, and download Admin-published materials to any device.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : visibleCount === 0 ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            No Admin-published study materials match your filters
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Only content explicitly assigned to this Class, Subject, and Chapter by the Administrator appears here.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Images & Diagrams */}
          {(materialTab === 'all' || materialTab === 'images') && filteredImages.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-purple-600" />
                <span>Visual Diagrams &amp; Study Images ({filteredImages.length})</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredImages.map((img) => (
                  <article
                    key={img.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs hover:border-purple-400 transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => setZoomImage(img)}
                      className="relative aspect-video bg-slate-100 dark:bg-slate-800 overflow-hidden group cursor-zoom-in"
                    >
                      <img
                        src={img.imageUrl}
                        alt={img.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-950/75 text-white text-[10px] font-bold flex items-center gap-1">
                        <ZoomIn className="w-3 h-3" /> Zoom Viewer
                      </span>
                    </button>

                    <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-bold text-purple-600 dark:text-purple-400">
                          <span>
                            {img.classLevel ? formatClassTrackLabel(img.classLevel) : 'ICSE'}
                            {img.subjectId ? ` • ${formatSubjectLabel(img.subjectId)}` : ''}
                          </span>
                          <span className="text-slate-400">{img.uploadedAt}</span>
                        </div>
                        <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1 line-clamp-1">
                          {img.title}
                        </h3>
                        {img.chapter && (
                          <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                            Chapter: {img.chapter}
                          </p>
                        )}
                        {img.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                            {img.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setZoomImage(img)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Open &amp; Zoom
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadImageFile(img.imageUrl, img.fileName || img.title)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* PDFs */}
          {(materialTab === 'all' || materialTab === 'pdfs') && filteredPdfs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileText className="w-4 h-4 text-rose-600" />
                <span>Official PDFs ({filteredPdfs.length})</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredPdfs.map((pdf) => {
                  const isDownloading = downloadingPdfId === pdf.id;
                  return (
                    <article
                      key={pdf.id}
                      className="flex flex-col justify-between p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 shadow-xs hover:shadow-md transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
                            {formatClassTrackLabel(pdf.classLevel)} • {formatSubjectLabel(pdf.subjectId)}
                          </span>
                          <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {pdf.board || 'ICSE'} {pdf.version > 1 ? `v${pdf.version}` : ''}
                          </span>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center font-black text-xs shrink-0">
                            PDF
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-2">
                              {pdf.title}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              Chapter: {pdf.chapter || 'General'}
                            </p>
                          </div>
                        </div>

                        {pdf.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {pdf.description}
                          </p>
                        )}

                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {pdf.uploadedAt}
                          </span>
                          <span className="font-mono font-semibold">{pdf.fileSize}</span>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActivePdf(pdf)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadCloudPdf(pdf)}
                          disabled={isDownloading}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>{isDownloading ? 'Downloading...' : 'Download PDF'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Notes & Summaries */}
          {(materialTab === 'all' || materialTab === 'notes') && filteredNotes.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                <span>Chapter Notes &amp; Summaries ({filteredNotes.length})</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredNotes.map((note) => (
                  <article
                    key={note.id}
                    className="flex flex-col justify-between p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 shadow-xs space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="text-indigo-600 dark:text-indigo-400 uppercase">
                          {formatClassTrackLabel(note.classLevel)} • {formatSubjectLabel(note.subjectId)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                          {note.noteType.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-2">
                        {note.title}
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Chapter: {note.chapter} {note.topic ? `• ${note.topic}` : ''}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                        {note.content}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveNote(note)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Read Note
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadNoteAsText(note)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 4. Zoomable Image Viewer Modal */}
      <ImageZoomViewerModal image={zoomImage} onClose={() => setZoomImage(null)} />

      {/* 5. Cloud PDF Reader Modal */}
      {activePdf && (
        <div
          onClick={() => setActivePdf(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[88vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-black text-xs shrink-0">
                  PDF
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {activePdf.title}
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate tabular-nums">
                    {formatClassTrackLabel(activePdf.classLevel)} • {formatSubjectLabel(activePdf.subjectId)} • {activePdf.chapter} • {activePdf.fileSize}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {resolvedActivePdfUrl && (
                  <a
                    href={resolvedActivePdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Tab</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadCloudPdf(activePdf)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePdf(null)}
                  aria-label="Close PDF viewer"
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-200 dark:bg-slate-950 flex flex-col">
              {resolvingActivePdf ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  <span>Loading PDF document...</span>
                </div>
              ) : activePdfError ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center text-xs text-rose-500">
                  <p>{activePdfError}</p>
                  <button
                    type="button"
                    onClick={() => handleDownloadCloudPdf(activePdf)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold"
                  >
                    Download PDF Instead
                  </button>
                </div>
              ) : (
                <iframe
                  src={resolvedActivePdfUrl}
                  title={activePdf.title}
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. Note Reader Modal */}
      {activeNote && (
        <div
          onClick={() => setActiveNote(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[86vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                  {formatClassTrackLabel(activeNote.classLevel)} • {formatSubjectLabel(activeNote.subjectId)} • {activeNote.chapter}
                </span>
                <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                  {activeNote.title}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadNoteAsText(activeNote)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNote(null)}
                  aria-label="Close note reader"
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {activeNote.attachmentUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setZoomImage({
                      title: activeNote.title,
                      imageUrl: activeNote.attachmentUrl!,
                      fileName: activeNote.fileName || activeNote.title,
                      description: activeNote.topic,
                      classLevel: activeNote.classLevel,
                      subjectId: activeNote.subjectId,
                      chapter: activeNote.chapter,
                    })
                  }
                  className="block rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 max-h-64 cursor-zoom-in"
                >
                  <img
                    src={activeNote.attachmentUrl}
                    alt={activeNote.title}
                    className="w-full h-full object-contain"
                  />
                </button>
              )}
              <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <MathRenderer content={activeNote.content} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
