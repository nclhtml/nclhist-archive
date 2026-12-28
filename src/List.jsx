import React, { useState, useEffect, useRef } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { loadAccessibleArchives } from './archiveAccessClient.js';
import { useAuth } from './main.jsx';
import { useLanguage } from './LanguageContext.jsx';
import { BookOpen, Star, CheckCircle, Download, Loader2, FileText, Layers, Eye, FolderPlus, Folder, Trash2, Edit2, ChevronDown, X } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { drawDseCoverPage, drawDsePaper2Questions, embedDseFonts, readResponseWithProgress, textNeedsCjkFont } from './dseCombinedPdf.js';
import { Viewer, Worker } from '@react-pdf-viewer/core';
import { defaultLayoutPlugin } from '@react-pdf-viewer/default-layout';
import '@react-pdf-viewer/core/lib/styles/index.css';
import '@react-pdf-viewer/default-layout/lib/styles/index.css';

const pdfjsVersion = '3.4.120';
const workerUrl = `https://unpkg.com/pdfjs-dist@${pdfjsVersion}/build/pdf.worker.min.js`;

const CustomPDFViewer = ({ fileUrl }) => {
  const defaultLayoutPluginInstance = defaultLayoutPlugin();
  return (
    <div className="absolute inset-0 bg-slate-200 flex flex-col items-center z-50">
      <Worker workerUrl={workerUrl}>
        <div className="w-full h-full" style={{ height: '100%', width: '100%' }}>
          <Viewer fileUrl={fileUrl} plugins={[defaultLayoutPluginInstance]} theme="light" />
        </div>
      </Worker>
    </div>
  );
};

export default function List({ renderGame = null } = {}) {
  const { user, authLoading } = useAuth();
  const { t, language } = useLanguage();
  const isZh = language === 'zh' || language === 'zh-HK' || language === 'zh-TW';
  const [activeTab, setActiveTab] = useState('dse');
  const [archives, setArchives] = useState([]);
  const [starredItems, setStarredItems] = useState([]);
  const [doneItems, setDoneItems] = useState([]);
  const [folders, setFolders] = useState({ favourites: [], done: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [isCombining, setIsCombining] = useState(false);
  const [exportProgress, setExportProgress] = useState(null);
  const [previewPdfUrl, setPreviewPdfUrl] = useState(null);
  const [activeFolderId, setActiveFolderId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);

  // Invalidate unfinished loads/exports when this account or page changes.
  const listSessionRef = useRef(0);
  const combineBusyRef = useRef(false);

  const DSE_YEARS = [...new Set(
    archives
      .filter(item =>
        item.origin === 'DSE Pastpaper' &&
        /^\d{4}$/.test(String(item.year))
      )
      .map(item => Number(item.year))
  )].sort((a, b) => b - a);

  // Reset active folder when switching tabs
  useEffect(() => {
    setActiveFolderId(null);
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    listSessionRef.current += 1;

    setIsLoading(true);
    setLoadError('');
    setArchives([]);
    setStarredItems([]);
    setDoneItems([]);
    setFolders({ favourites: [], done: [] });
    setActiveFolderId(null);
    setPreviewPdfUrl(null);
    setIsCombining(false);
    setExportProgress(null);
    combineBusyRef.current = false;

    const cleanup = () => {
      cancelled = true;
      listSessionRef.current += 1;
    };

    if (authLoading) return cleanup;

    if (!user?.email || !user?.isAuthorized) {
      setIsLoading(false);
      return cleanup;
    }

    const fetchData = async () => {
      let stage = 'permitted archive documents';

      try {
        const loadedArchives = await loadAccessibleArchives({
          effectiveEmail: user.email
        });

        if (cancelled) return;

        stage = 'your saved favourites and completed items';

        const progressSnap = await getDoc(
          doc(db, 'user_progress', user.email.toLowerCase().trim())
        );

        if (cancelled) return;

        const progress = progressSnap.exists()
          ? progressSnap.data()
          : {};

        setArchives(loadedArchives);
        setStarredItems(
          Array.isArray(progress.starredItems)
            ? progress.starredItems
            : []
        );
        setDoneItems(
          Array.isArray(progress.doneItems)
            ? progress.doneItems
            : []
        );
        setFolders({
          favourites: Array.isArray(progress.favouriteFolders)
            ? progress.favouriteFolders
            : [],
          done: Array.isArray(progress.doneFolders)
            ? progress.doneFolders
            : []
        });
      } catch (error) {
        if (cancelled) return;

        console.error(`List loading failed at ${stage}:`, error);

        setLoadError(
          `Could not load ${stage}.\n` +
          `${error.code || 'load-error'}: ` +
          (error.message || 'Please try again.')
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchData();
    return cleanup;
  }, [
    authLoading,
    user?.email,
    user?.role,
    user?.isAdmin,
    user?.isAuthorized,
    reload
  ]);

  useEffect(() => {
    return () => {
      if (previewPdfUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(previewPdfUrl);
      }
    };
  }, [previewPdfUrl]);

  const saveFoldersToFirebase = async (newFolders) => {
    if (!user?.email) return;
    setFolders(newFolders);
    try {
      await setDoc(doc(db, "user_progress", user.email.toLowerCase().trim()), {
        favouriteFolders: newFolders.favourites,
        doneFolders: newFolders.done
      }, { merge: true });
    } catch (error) {
      console.error("Error saving folders:", error);
    }
  };

  const getDsePaperData = (
    year,
    paperType,
    sourceArchives = archives
  ) => {
    const records = sourceArchives.filter(item =>
      item.origin === 'DSE Pastpaper' &&
      String(item.year) === String(year) &&
      item.paperType === paperType &&
      item.archiveAccess?.policyVersion === 2 &&
      item.archiveAccess?.full === true
    );

    const unavailable = reason => ({
      ready: false,
      reason,
      documents: [],
      questions: []
    });

    if (paperType === 'Paper 1 (DBQ)') {
      const documents = [];

      for (let number = 1; number <= 4; number++) {
        const matches = records.filter(item => {
          const savedNumber = String(item.questionNumber || '').trim();

          const titleMatch = String(item.title || '')
            .match(/\bQ\s*([1-4])\b/i);

          const actualNumber = /^[1-4]$/.test(savedNumber)
            ? savedNumber
            : titleMatch?.[1];

          return actualNumber === String(number);
        });

        if (matches.length !== 1) {
          return unavailable(
            matches.length === 0
              ? `Q${number} is unavailable, locked, or not identifiable.`
              : `More than one record represents Q${number}; ask the administrator to check duplicates.`
          );
        }

        const record = matches[0];
        const fileUrl = isZh ? record.fileUrlChi : record.fileUrl;

        if (!fileUrl) {
          return unavailable(
            `Q${number} has no accessible ${isZh ? 'Chinese' : 'English'} question PDF.`
          );
        }

        documents.push(record);
      }

      return {
        ready: true,
        reason: '',
        documents,
        questions: []
      };
    }

    const questions = [];

    for (let number = 1; number <= 7; number++) {
      const matches = [];

      records.forEach(record => {
        (record.subQuestions || []).forEach(question => {
          const label = String(question.label || '')
            .trim()
            .replace(/^Q\s*/i, '');

          if (label === String(number)) {
            matches.push(question);
          }
        });
      });

      if (matches.length !== 1) {
        return unavailable(
          matches.length === 0
            ? `Essay Q${number} is unavailable or locked.`
            : `More than one essay represents Q${number}; ask the administrator to check duplicates.`
        );
      }

      const question = matches[0];
      const content = isZh ? question.contentChi : question.content;

      if (!String(content || '').trim()) {
        return unavailable(
          `Essay Q${number} has no ${isZh ? 'Chinese' : 'English'} question text.`
        );
      }

      questions.push(question);
    }

    return {
      ready: true,
      reason: '',
      documents: records,
      questions
    };
  };

  const fetchQuestionPdf = async (fileUrl, effectiveEmail, onProgress) => {
    let response;

    if (fileUrl.startsWith('/archive-pdf?')) {
      const signedInUser = auth.currentUser;

      if (!signedInUser) {
        throw new Error('Please sign in again.');
      }

      const parameters = new URLSearchParams(
        fileUrl.slice(fileUrl.indexOf('?') + 1)
      );

      const requestParameters = new URLSearchParams({
        bucket: parameters.get('bucket') || '',
        path: parameters.get('path') || '',
        as: effectiveEmail
      });

      const token = await signedInUser.getIdToken();

      response = await fetch(
        'https://us-central1-nclhist.cloudfunctions.net/archiveVersionPdf?' +
        requestParameters.toString(),
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        }
      );
    } else {
      // Never send Firebase authentication headers to an arbitrary URL.
      response = await fetch(fileUrl);
    }

    if (!response.ok) {
      throw new Error(`Question PDF request failed: HTTP ${response.status}.`);
    }

    return readResponseWithProgress(response, onProgress);
  };

  const handleCombineAndDownload = async (year, paperType, action = 'download') => {
    if (
      authLoading ||
      !user?.isAuthorized ||
      !user?.email ||
      combineBusyRef.current
    ) return;

    const operationSession = listSessionRef.current;

    const assertCurrentSession = () => {
      if (listSessionRef.current !== operationSession) {
        throw new Error('The account or page changed. Export cancelled.');
      }
    };

    combineBusyRef.current = true;
    setIsCombining(true);

    let lastPercent = -1;
    let lastLabel = '';
    const updateProgress = (percent, label, params = {}) => {
      if (listSessionRef.current !== operationSession) return;
      const rounded = Math.max(0, Math.min(100, Math.round(percent)));
      const labelKey = `${label}|${JSON.stringify(params)}`;
      if (rounded === lastPercent && labelKey === lastLabel) return;
      lastPercent = rounded;
      lastLabel = labelKey;
      setExportProgress({ year, paperType, action, percent: rounded, label, params });
    };

    // Lets React paint the latest progress before CPU-heavy PDF work.
    const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 30));

    updateProgress(2, 'Checking access…');

    try {
      // Recheck the current server policy before preparing an export.
      const freshArchives = await loadAccessibleArchives({
        effectiveEmail: user.email
      });

      assertCurrentSession();

      const paperData = getDsePaperData(
        year,
        paperType,
        freshArchives
      );

      if (!paperData.ready) {
        throw new Error(paperData.reason);
      }

      const mergedPdf = await PDFDocument.create();
      const isPaper1 = paperType.includes('1');
      const questionText = paperData.questions
        .map(question => (isZh ? question.contentChi || question.content : question.content) || '')
        .join('\n');
      const includeCjk = isZh || textNeedsCjkFont(questionText);
      const fontsEnd = includeCjk ? (isPaper1 ? 45 : 85) : 8;
      const documentsEnd = 90;

      updateProgress(5, includeCjk ? 'Loading Chinese fonts…' : 'Preparing fonts…');

      const fonts = await embedDseFonts(mergedPdf, {
        includeCjk,
        onProgress: fraction =>
          updateProgress(5 + fraction * (fontsEnd - 5), 'Loading Chinese fonts…')
      });

      assertCurrentSession();

      drawDseCoverPage(mergedPdf, fonts, { year, isZh, isPaper1 });

      // Add only complete, permitted content.
      if (isPaper1) {
        const documentCount = paperData.documents.length;
        const documentShare = (documentsEnd - fontsEnd) / Math.max(documentCount, 1);

        for (const [index, document] of paperData.documents.entries()) {
          assertCurrentSession();

          const fileUrl = isZh
            ? document.fileUrlChi
            : document.fileUrl;

          const documentStart = fontsEnd + index * documentShare;
          const documentLabel = 'Loading question {current} of {total}…';
          const documentParams = { current: index + 1, total: documentCount };

          updateProgress(documentStart, documentLabel, documentParams);

          const arrayBuffer = await fetchQuestionPdf(
            fileUrl,
            user.email,
            fraction => updateProgress(documentStart + fraction * documentShare * 0.9, documentLabel, documentParams)
          );

          assertCurrentSession();

          const pdf = await PDFDocument.load(arrayBuffer);

          if (pdf.getPageCount() === 0) {
            throw new Error(`${document.title} contains no PDF pages.`);
          }

          const copiedPages = await mergedPdf.copyPages(
            pdf,
            pdf.getPageIndices()
          );

          copiedPages.forEach(page => mergedPdf.addPage(page));
          updateProgress(documentStart + documentShare, documentLabel, documentParams);
        }
      } else {
        drawDsePaper2Questions(mergedPdf, fonts, {
          year,
          isZh,
          questions: paperData.questions
        });
      }

      updateProgress(documentsEnd + 2, 'Building the PDF…');
      await yieldToBrowser();

      const mergedPdfBytes = await mergedPdf.save();
      assertCurrentSession();
      updateProgress(100, action === 'view' ? 'Opening preview…' : 'Starting download…');

      const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      if (action === 'view') {
        setPreviewPdfUrl(url);
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = `DSE_${year}_${paperType.includes('1') ? 'Paper1' : 'Paper2'}_${isZh ? 'CH' : 'EN'}_Combined.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Error combining PDFs:', error);

      if (listSessionRef.current === operationSession) {
        alert(
          'The paper was not exported.\n\n' +
          (error.message || 'Please try again.')
        );
      }
    } finally {
      if (listSessionRef.current === operationSession) {
        combineBusyRef.current = false;
        setIsCombining(false);
        setExportProgress(null);
      }
    }
  };

  // Folder Management Handlers
  const handleCreateFolder = () => {
    const name = prompt("Enter new folder name:");
    if (!name) return;
    const target = activeTab === 'favourites' ? 'favourites' : 'done';
    const newFolders = { ...folders, [target]: [...folders[target], { id: Date.now().toString(), name, items: [] }] };
    saveFoldersToFirebase(newFolders);
  };

  const handleRenameFolder = (folderId) => {
    const name = prompt("Enter new folder name:");
    if (!name) return;
    const target = activeTab === 'favourites' ? 'favourites' : 'done';
    const newFolders = { ...folders, [target]: folders[target].map(f => f.id === folderId ? { ...f, name } : f) };
    saveFoldersToFirebase(newFolders);
  };

  const handleDeleteFolder = (folderId) => {
    if (!window.confirm("Delete this folder? Items inside will remain in the main list.")) return;
    const target = activeTab === 'favourites' ? 'favourites' : 'done';
    const newFolders = { ...folders, [target]: folders[target].filter(f => f.id !== folderId) };
    saveFoldersToFirebase(newFolders);
  };

  const handleMoveToFolder = (itemId, folderId) => {
    const target = activeTab === 'favourites' ? 'favourites' : 'done';
    const newFolders = { ...folders };

    // Remove from all folders first
    newFolders[target] = newFolders[target].map(f => ({ ...f, items: f.items.filter(id => id !== itemId) }));

    // Add to new folder if folderId is provided
    if (folderId) {
      const folderIndex = newFolders[target].findIndex(f => f.id === folderId);
      if (folderIndex > -1) newFolders[target][folderIndex].items.push(itemId);
    }
    saveFoldersToFirebase(newFolders);
  };

  // Saved stars/completion IDs never grant access.
  // Resolve them only against the server-permitted catalogue.
  const getFilteredList = (idList) => {
    const results = [];

    [...new Set(idList)].forEach(id => {
      if (typeof id !== 'string') return;

      const exactParent = archives.find(archive => archive.id === id);

      if (exactParent) {
        results.push({ ...exactParent, uniqueId: id });
        return;
      }

      for (const parent of archives) {
        const child = (parent.subQuestions || []).find(
          question => `${parent.id}_${question.id}` === id
        );

        if (child) {
          results.push({
            ...parent,
            specificChild: child,
            uniqueId: id
          });
          break;
        }
      }
    });

    return results;
  };

  // The game room reuses the export pipeline and only replaces the layout.
  if (renderGame) {
    if (authLoading || isLoading) return renderGame({ status: 'loading' });
    if (!user?.isAuthorized) return renderGame({ status: 'signedOut' });
    if (loadError) return renderGame({ status: 'error', error: loadError, retry: () => setReload(value => value + 1) });

    const progressLabel = exportProgress
      ? Object.entries(exportProgress.params || {}).reduce(
        (label, [key, value]) => label.replace(`{${key}}`, value),
        t(exportProgress.label)
      )
      : '';

    return renderGame({
      status: 'ready',
      years: DSE_YEARS,
      hasAccess: archives.some(archive => archive.origin === 'DSE Pastpaper'),
      isZh,
      availability: (year, paperType) => getDsePaperData(year, paperType),
      busy: isCombining,
      progress: exportProgress ? { ...exportProgress, text: progressLabel } : null,
      run: (year, paperType, action) => handleCombineAndDownload(year, paperType, action),
      preview: previewPdfUrl ? <CustomPDFViewer fileUrl={previewPdfUrl} /> : null,
      closePreview: () => {
        if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
        setPreviewPdfUrl(null);
      }
    });
  }

  if (authLoading || isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="animate-spin text-blue-600 w-10 h-10" />
      </div>
    );
  }

  if (!user?.isAuthorized) {
    return (
      <div className="max-w-xl mx-auto my-8 rounded-xl border border-slate-200 bg-white p-5 text-center">
        <h2 className="font-bold text-slate-800">
          Sign in to view your lists
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Use an account with saved website access.
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="max-w-xl mx-auto my-8 rounded-xl border border-red-200 bg-red-50 p-5">
        <h2 className="font-bold text-red-800">
          Lists could not be loaded
        </h2>
        <p className="mt-2 text-sm text-red-700 whitespace-pre-wrap">
          {loadError}
        </p>
        <button
          type="button"
          onClick={() => setReload(value => value + 1)}
          className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  // Eligibility comes from returned document permissions,
  // not a hard-coded role name such as "s6dse".
  const hasAccess = archives.some(
    archive => archive.origin === 'DSE Pastpaper'
  );

  const favouriteList = getFilteredList(starredItems);
  const completedList = getFilteredList(doneItems);

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Layers className="text-blue-600" />
          {t("Saved Lists & DSE Papers")}
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 mb-6 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('dse')}
          className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'dse' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          <BookOpen size={16} /> {t("DSE Full Papers")}
        </button>
        <button
          onClick={() => setActiveTab('favourites')}
          className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'favourites' ? 'border-yellow-500 text-yellow-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          <Star size={16} /> {t("Favourites")} ({favouriteList.length})
        </button>
        <button
          onClick={() => setActiveTab('done')}
          className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'done' ? 'border-green-500 text-green-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          <CheckCircle size={16} /> {t("Completed")} ({completedList.length})
        </button>
      </div>

      {/* TAB 1: DSE PAPERS */}
      {activeTab === 'dse' && (
        hasAccess ? (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs sm:text-sm uppercase">
                <tr>
                  <th className="p-2 sm:p-4 w-12 sm:w-24 text-center">{t("Year")}</th>
                  <th className="p-2 sm:p-4">{t("Paper 1 (DBQ)")}</th>
                  <th className="p-2 sm:p-4">{t("Paper 2 (Essay)")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DSE_YEARS.length === 0 && (
                  <tr>
                    <td colSpan={3} className="p-6 text-center text-sm text-slate-500">
                      No numbered examination years are available.
                    </td>
                  </tr>
                )}

                {DSE_YEARS.map(year => (
                  <tr key={year} className="hover:bg-slate-50">
                    <td className="p-2 sm:p-4 text-center font-bold text-slate-700 border-r border-slate-100">
                      {year}
                    </td>

                    {['Paper 1 (DBQ)', 'Paper 2 (Essay)'].map(paperType => {
                      const availability = getDsePaperData(year, paperType);
                      const progress =
                        exportProgress?.year === year && exportProgress?.paperType === paperType
                          ? exportProgress
                          : null;
                      const progressLabel = progress
                        ? Object.entries(progress.params || {}).reduce(
                          (label, [key, value]) => label.replace(`{${key}}`, value),
                          t(progress.label)
                        )
                        : '';

                      return (
                        <td key={paperType} className="p-2 sm:p-4 align-top">
                          <div className="space-y-2">
                            <p className="text-xs text-slate-600">
                              {paperType === 'Paper 1 (DBQ)'
                                ? 'Combined Q1–Q4'
                                : 'All seven essay questions'}
                              {' — '}
                              {isZh ? 'Chinese' : 'English'}
                            </p>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={isCombining || !availability.ready}
                                onClick={() =>
                                  handleCombineAndDownload(year, paperType, 'view')
                                }
                                className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
                              >
                                {progress?.action === 'view'
                                  ? <Loader2 size={14} className="animate-spin" />
                                  : <Eye size={14} />}
                                {t('View')}
                              </button>

                              <button
                                type="button"
                                disabled={isCombining || !availability.ready}
                                onClick={() =>
                                  handleCombineAndDownload(year, paperType, 'download')
                                }
                                className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-40"
                              >
                                {progress?.action === 'download'
                                  ? <Loader2 size={14} className="animate-spin" />
                                  : <Download size={14} />}
                                {t('Download')}
                              </button>
                            </div>

                            {progress && (
                              <div
                                className="max-w-xs space-y-1"
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={progress.percent}
                                aria-label={progressLabel}
                              >
                                <div className="flex items-center justify-between gap-2 text-xs font-medium text-blue-700">
                                  <span className="flex items-center gap-1">
                                    <Loader2 size={12} className="animate-spin" />
                                    {progressLabel}
                                  </span>
                                  <span className="tabular-nums">{progress.percent}%</span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className="h-full rounded-full bg-blue-600 transition-[width] duration-300 ease-out"
                                    style={{ width: `${progress.percent}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            {!availability.ready && (
                              <p className="max-w-sm text-xs text-amber-800">
                                {availability.reason}
                              </p>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-xl border border-slate-200 shadow-sm text-center">
            <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mb-4">
              <X size={32} />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">{t("Access Denied")}</h2>
            <p className="text-slate-500 mb-6">
              No DSE documents are currently available under this account's
              saved tier or assignment permissions. Personal marks are not
              required.
            </p>

            <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
              <p className="text-slate-700 font-medium mb-4">{t("You can still review your saved individual questions here:")}</p>
              <div className="flex flex-wrap justify-center gap-4">
                <button onClick={() => setActiveTab('favourites')} className="flex items-center gap-2 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 px-5 py-2.5 rounded-lg font-bold transition-colors">
                  <Star size={18} /> {t("Go to Favourites")}
                </button>
                <button onClick={() => setActiveTab('done')} className="flex items-center gap-2 bg-green-50 text-green-700 hover:bg-green-100 px-5 py-2.5 rounded-lg font-bold transition-colors">
                  <CheckCircle size={18} /> {t("Go to Completed")}
                </button>
              </div>
            </div>
          </div>
        )
      )}

      {/* TAB 2 & 3: FAVOURITES & COMPLETED (Google Drive Style) */}
      {(activeTab === 'favourites' || activeTab === 'done') && (
        <div className="space-y-6">
          {/* Header & Controls */}
          <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              {activeFolderId ? (
                <>
                  <button onClick={() => setActiveFolderId(null)} className="text-slate-500 hover:text-blue-600 font-medium text-sm flex items-center gap-1">
                    {t("My Drive")}
                  </button>
                  <span className="text-slate-400">/</span>
                  <span className="font-bold text-slate-800">
                    {(activeTab === 'favourites' ? folders.favourites : folders.done).find(f => f.id === activeFolderId)?.name}
                  </span>
                </>
              ) : (
                <h2 className="text-lg font-bold text-slate-800">{t("My Drive")} ({activeTab === 'favourites' ? t('Favourites') : t('Completed')})</h2>
              )}
            </div>
            {!activeFolderId && (
              <button onClick={handleCreateFolder} className="flex items-center gap-1 text-sm bg-blue-50 text-blue-700 px-4 py-2 rounded-lg font-bold hover:bg-blue-100 transition-colors">
                <FolderPlus size={16} /> {t("New Folder")}
              </button>
            )}
          </div>

          {/* Root View: Show Folders and Uncategorized Files */}
          {!activeFolderId ? (
            <>
              {/* Folders Section */}
              {(activeTab === 'favourites' ? folders.favourites : folders.done).length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-3">{t("Folders")}</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {(activeTab === 'favourites' ? folders.favourites : folders.done).map(folder => (
                      <div
                        key={folder.id}
                        className="bg-white border border-slate-200 rounded-xl p-4 hover:shadow-md hover:border-blue-300 transition-all cursor-pointer group flex flex-col items-center text-center relative"
                        onClick={() => setActiveFolderId(folder.id)}
                      >
                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                          <button onClick={(e) => { e.stopPropagation(); handleRenameFolder(folder.id); }} className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-blue-100 hover:text-blue-700"><Edit2 size={12} /></button>
                          <button onClick={(e) => { e.stopPropagation(); handleDeleteFolder(folder.id); }} className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-red-100 hover:text-red-700"><Trash2 size={12} /></button>
                        </div>
                        <Folder size={48} className="text-blue-500 mb-3" fill="#eff6ff" />
                        <span className="font-bold text-slate-700 text-sm truncate w-full">{folder.name}</span>
                        <span className="text-xs text-slate-400 mt-1">{folder.items.length} {t("items")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Uncategorized Files Section */}
              <div>
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-3 mt-6">{t("Files")}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(() => {
                    const currentFolders = activeTab === 'favourites' ? folders.favourites : folders.done;
                    const currentList = activeTab === 'favourites' ? favouriteList : completedList;
                    const uncategorized = currentList.filter(i => !currentFolders.some(f => f.items.includes(i.uniqueId)));

                    if (uncategorized.length === 0) {
                      return <div className="col-span-full text-center py-10 text-slate-400 italic bg-white rounded-xl border border-slate-200 border-dashed">{t("No loose files here.")}</div>;
                    }

                    return uncategorized.map((item, idx) => (
                      <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 hover:shadow-md transition-all flex flex-col justify-between group">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <FileText size={20} className="text-slate-400" />
                            <span className="text-xs font-bold text-slate-500 uppercase">{item.year} • {item.paperType.includes('1') ? 'P1' : 'P2'}</span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-800 line-clamp-2 mb-1">
                            {item.title} {item.specificChild && <span className="text-blue-600">Q{item.specificChild.label}</span>}
                          </h3>
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                          <select
                            onChange={(e) => handleMoveToFolder(item.uniqueId, e.target.value)}
                            className="text-xs border border-slate-200 rounded p-1.5 outline-none bg-slate-50 text-slate-600 max-w-[120px]"
                            defaultValue=""
                            onClick={(e) => e.stopPropagation()}
                          >
                            <option value="" disabled>{t("Move to...")}</option>
                            {currentFolders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                          </select>
                          <a href={`/?search=${encodeURIComponent(item.title)}&viewId=${item.uniqueId}`} target="_blank" rel="noreferrer" className="text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 px-3 py-1.5 rounded-lg font-bold transition-colors" onClick={(e) => e.stopPropagation()}>
                            {t("Open")}
                          </a>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </>
          ) : (
            /* Folder View: Show items inside the selected folder */
            <div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(() => {
                  const currentFolders = activeTab === 'favourites' ? folders.favourites : folders.done;
                  const currentList = activeTab === 'favourites' ? favouriteList : completedList;
                  const activeFolder = currentFolders.find(f => f.id === activeFolderId);

                  if (!activeFolder || activeFolder.items.length === 0) {
                    return <div className="col-span-full text-center py-20 text-slate-400 italic bg-white rounded-xl border border-slate-200 border-dashed">{t("This folder is empty.")}</div>;
                  }

                  return currentList.filter(i => activeFolder.items.includes(i.uniqueId)).map((item, idx) => (
                    <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 hover:shadow-md transition-all flex flex-col justify-between group">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <FileText size={20} className="text-slate-400" />
                          <span className="text-xs font-bold text-slate-500 uppercase">{item.year} • {item.paperType.includes('1') ? 'P1' : 'P2'}</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-800 line-clamp-2 mb-1">
                          {item.title} {item.specificChild && <span className="text-blue-600">Q{item.specificChild.label}</span>}
                        </h3>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <button onClick={() => handleMoveToFolder(item.uniqueId, null)} className="text-xs text-red-500 hover:bg-red-50 px-2 py-1.5 rounded transition-colors font-medium">
                          {t("Remove")}
                        </button>
                        <a href={`/?search=${encodeURIComponent(item.title)}&viewId=${item.uniqueId}`} target="_blank" rel="noreferrer" className="text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 px-3 py-1.5 rounded-lg font-bold transition-colors">
                          {t("Open")}
                        </a>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {previewPdfUrl && (
        <div className="fixed inset-0 bg-black/90 z-[100] flex flex-col">
          <div className="flex justify-between items-center p-4 bg-white">
            <h2 className="font-bold text-lg">{t("Document Preview")}</h2>
            <button onClick={() => { URL.revokeObjectURL(previewPdfUrl); setPreviewPdfUrl(null); }} className="p-2 bg-slate-100 rounded-full hover:bg-slate-200">
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 relative">
            <CustomPDFViewer fileUrl={previewPdfUrl} />
          </div>
        </div>
      )}
    </div>
  );
}