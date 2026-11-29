import React, { useMemo, useState } from 'react';
import {
  Image as ImageIcon,
  Search,
  Maximize2,
  X,
  Calendar,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AdminImage } from '../../types';
import { SUBJECTS } from '../../data/mockData';
import { formatClassTrackLabel, formatSubjectLabel } from '../../utils/xpEngine';

export const ImageGalleryView: React.FC = () => {
  const { adminImages, isAuthenticated, setIsAuthModalOpen } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedImage, setSelectedImage] = useState<AdminImage | null>(null);

  const publishedImages = useMemo(() => {
    return adminImages.filter((img) => {
      if (img.isPublished !== true) return false;
      if (selectedClass !== 'all' && img.classLevel !== selectedClass) return false;
      if (selectedSubject !== 'all' && img.subjectId !== selectedSubject) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        img.title.toLowerCase().includes(q) ||
        img.description.toLowerCase().includes(q) ||
        (img.chapter || '').toLowerCase().includes(q) ||
        (img.topic || '').toLowerCase().includes(q) ||
        img.fileName.toLowerCase().includes(q)
      );
    });
  }, [adminImages, searchQuery, selectedClass, selectedSubject]);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 text-indigo-300 text-xs font-semibold">
            <ImageIcon className="w-4 h-4" />
            <span>Official Visual Learning Resources</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            NEXORA Diagrams & Image Gallery
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Browse diagrams, labeled circuits, formula charts, and visual sheets published by the NEXORA Administrator.
          </p>
        </div>
      </div>

      {/* Search & Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search diagrams by title, chapter, or topic..."
            className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            aria-label="Filter gallery by class"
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
            aria-label="Filter gallery by subject"
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
          >
            <option value="all">All Subjects</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums px-1">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{publishedImages.length} Images</span>
          </div>
        </div>
      </div>

      {/* Gallery Grid */}
      {!isAuthenticated ? (
        <div className="p-8 sm:p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
            <ImageIcon className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Sign in to View Published Gallery Images
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Every registered user with a verified Google account can view official diagrams and visual study charts published by the administrator.
            </p>
          </div>
          <button
            onClick={() => setIsAuthModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : publishedImages.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {searchQuery.trim() || selectedClass !== 'all' || selectedSubject !== 'all'
              ? 'No matching published images found'
              : 'No published images yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? 'Try clearing your search filter.'
              : 'Images and diagrams uploaded and published by the Administrator will appear here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {publishedImages.map((img) => (
            <article
              key={img.id}
              onClick={() => setSelectedImage(img)}
              className="group flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <img
                  src={img.imageUrl}
                  alt={img.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  {(img.classLevel || img.subjectId) && (
                    <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
                      {[
                        img.classLevel ? formatClassTrackLabel(img.classLevel) : '',
                        img.subjectId ? formatSubjectLabel(img.subjectId) : '',
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  )}
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {img.title}
                  </h3>
                  {img.chapter && (
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {img.chapter}
                      {img.topic ? ` • ${img.topic}` : ''}
                    </p>
                  )}
                  {img.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {img.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {img.uploadedAt}
                  </span>
                  <span className="font-mono">{img.fileSize}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {selectedImage && (
        <div
          onClick={() => setSelectedImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0 pr-3">
                <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                  {selectedImage.title}
                </h4>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Published {selectedImage.uploadedAt} • {selectedImage.fileSize}
                </p>
              </div>
              <button
                onClick={() => setSelectedImage(null)}
                aria-label="Close image preview"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 bg-slate-100 dark:bg-slate-950 flex-1 overflow-auto flex items-center justify-center">
              <img
                src={selectedImage.imageUrl}
                alt={selectedImage.title}
                className="max-w-full max-h-[65vh] object-contain rounded-xl shadow-md"
              />
            </div>

            {selectedImage.description && (
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedImage.description}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
