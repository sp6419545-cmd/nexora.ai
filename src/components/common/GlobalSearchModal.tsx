import React, { useState, useMemo, useEffect } from 'react';
import { Search, X, BookOpen, Atom, HelpCircle, FileText, Video, ArrowRight, Image as ImageIcon, Cpu, Dna, Presentation } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';

export const GlobalSearchModal: React.FC = () => {
  const {
    isSearchOpen,
    setIsSearchOpen,
    setActiveView,
    setSelectedSubjectId,
    adminPdfs,
    adminNotes,
    adminImages,
    quizzes,
    aiTools,
  } = useApp();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
      if (e.key === 'Escape' && isSearchOpen) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, setIsSearchOpen]);

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();

    const results: Array<{
      id: string;
      title: string;
      category: string;
      subtitle: string;
      icon: any;
      action: () => void;
    }> = [];

    // Subjects
    SUBJECTS.forEach((sub) => {
      if (sub.name.toLowerCase().includes(q) || sub.description.toLowerCase().includes(q)) {
        results.push({
          id: `sub-${sub.id}`,
          title: sub.name,
          category: 'Subject',
          subtitle: sub.description,
          icon: Atom,
          action: () => {
            setSelectedSubjectId(sub.id);
            setActiveView('classes');
            setIsSearchOpen(false);
          },
        });
      }
    });

    // Chapters
    CHAPTERS_DATA.forEach((chap) => {
      if (
        chap.title.toLowerCase().includes(q) ||
        chap.description.toLowerCase().includes(q) ||
        chap.topics.some((t) => t.title.toLowerCase().includes(q))
      ) {
        results.push({
          id: `chap-${chap.id}`,
          title: chap.title,
          category: `Class ${chap.classLevel} Chapter`,
          subtitle: chap.description,
          icon: BookOpen,
          action: () => {
            setSelectedSubjectId(chap.subjectId);
            setActiveView(chap.classLevel.startsWith('jee') ? 'jee' : 'classes');
            setIsSearchOpen(false);
          },
        });
      }
    });

    // Quizzes
    quizzes.forEach((quiz) => {
      if (quiz.title.toLowerCase().includes(q) || quiz.description.toLowerCase().includes(q)) {
        results.push({
          id: `quiz-${quiz.id}`,
          title: quiz.title,
          category: 'Quiz Lab',
          subtitle: `${quiz.timeLimitMinutes} min • ${quiz.totalMarks} Marks`,
          icon: HelpCircle,
          action: () => {
            setActiveView('quiz');
            setIsSearchOpen(false);
          },
        });
      }
    });

    // Admin-Published PDFs
    adminPdfs
      .filter((p) => p.isPublished)
      .forEach((pdf) => {
        if (
          pdf.title.toLowerCase().includes(q) ||
          (pdf.chapter || '').toLowerCase().includes(q) ||
          pdf.subjectId.toLowerCase().includes(q)
        ) {
          results.push({
            id: `pdf-${pdf.id}`,
            title: pdf.title,
            category: `PDF • Class ${pdf.classLevel}`,
            subtitle: `${pdf.chapter || pdf.subjectId} • ${pdf.fileSize}`,
            icon: FileText,
            action: () => {
              setActiveView('library');
              setIsSearchOpen(false);
            },
          });
        }
      });

    // Admin-Published Notes & Summaries
    adminNotes
      .filter((n) => n.isPublished)
      .forEach((note) => {
        if (
          note.title.toLowerCase().includes(q) ||
          note.chapter.toLowerCase().includes(q) ||
          note.topic.toLowerCase().includes(q)
        ) {
          results.push({
            id: `note-${note.id}`,
            title: note.title,
            category: `Notes • ${note.chapter}`,
            subtitle: `${note.subjectId} • ${note.topic}`,
            icon: BookOpen,
            action: () => {
              setActiveView('library');
              setIsSearchOpen(false);
            },
          });
        }
      });

    // Admin-Published Images
    adminImages
      .filter((img) => img.isPublished)
      .forEach((img) => {
        if (img.title.toLowerCase().includes(q) || img.description.toLowerCase().includes(q)) {
          results.push({
            id: `img-${img.id}`,
            title: img.title,
            category: 'Visual / Diagram',
            subtitle: img.description || img.fileName,
            icon: ImageIcon,
            action: () => {
              setActiveView('library');
              setIsSearchOpen(false);
            },
          });
        }
      });

    // AI Tools Hub
    aiTools.forEach((tool) => {
      if (
        tool.name.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q)
      ) {
        results.push({
          id: `aitool-${tool.id}`,
          title: tool.name,
          category: `AI Tool • ${tool.category}`,
          subtitle: tool.description,
          icon: Cpu,
          action: () => {
            setActiveView('aitools');
            setIsSearchOpen(false);
          },
        });
      }
    });

    // NAXORA AI STUDIO
    if (
      'naxora ai studio video explainer generator'.includes(q) ||
      'studio'.includes(q) ||
      'video'.includes(q)
    ) {
      results.push({
        id: 'tool-naxora-ai-studio',
        title: 'NAXORA AI STUDIO',
        category: 'AI Video Generator',
        subtitle: 'Create animated 9:16 educational explainer videos with AI voice-over & subtitles',
        icon: Video,
        action: () => {
          setActiveView('studio');
          setIsSearchOpen(false);
        },
      });
    }

    // BIO LAB
    if (
      'bio lab biology cell anatomy photosynthesis respiration punnett'.includes(q) ||
      'biology'.includes(q)
    ) {
      results.push({
        id: 'tool-nexora-bio-lab',
        title: 'BIO LAB — Interactive Biology Laboratory',
        category: 'Interactive STEM Lab',
        subtitle: '3D cells, human anatomy, Punnett squares, photosynthesis & respiration labs',
        icon: Dna,
        action: () => {
          setActiveView('biolab');
          setIsSearchOpen(false);
        },
      });
    }

    // Google Slides Studio
    if (
      'google slides presentation deck drive workspace'.includes(q) ||
      'slides'.includes(q)
    ) {
      results.push({
        id: 'tool-google-slides-studio',
        title: 'Google Slides Studio',
        category: 'Google Workspace Integration',
        subtitle: 'Create study presentations, browse Drive slide decks, and edit slides',
        icon: Presentation,
        action: () => {
          setActiveView('googleslides');
          setIsSearchOpen(false);
        },
      });
    }

    return results.slice(0, 10);
  }, [query, adminPdfs, adminNotes, adminImages, quizzes, aiTools, setActiveView, setSelectedSubjectId, setIsSearchOpen]);

  if (!isSearchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Search Input */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 gap-3">
          <Search className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <input
            type="text"
            placeholder="Search chapters, ICSE subjects, Admin PDFs, notes, quizzes... (Esc to close)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            className="w-full bg-transparent text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none text-base font-medium"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => setIsSearchOpen(false)}
            className="text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-500 font-mono"
          >
            ESC
          </button>
        </div>

        {/* Results */}
        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-slate-100 dark:divide-slate-800/50">
          {query.trim() === '' ? (
            <div className="p-6 text-center text-slate-400 text-sm">
              <p className="font-medium text-slate-600 dark:text-slate-300">Quick suggestions</p>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {['Force and Pressure', 'Sound', 'Rational Numbers', 'Linear Equations', 'Gauss Law', 'JEE Main'].map(
                  (term) => (
                    <button
                      key={term}
                      onClick={() => setQuery(term)}
                      className="px-3 py-1 text-xs rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/50 transition-colors"
                    >
                      {term}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
              No results found for &ldquo;<span className="font-semibold">{query}</span>&rdquo;. Try searching for &lsquo;Physics&rsquo;, &lsquo;Calculus&rsquo;, or &lsquo;Quiz&rsquo;.
            </div>
          ) : (
            searchResults.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={item.action}
                  className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 text-left transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-transform group-hover:translate-x-1" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
