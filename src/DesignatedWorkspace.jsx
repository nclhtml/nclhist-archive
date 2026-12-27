import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Eye,
  FilePlus2,
  Languages,
  Link as LinkIcon,
  ListTodo,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Upload,
  X
} from 'lucide-react';

import { useDesignatedIncoming } from './designatedIncomingContext.js';
import { useDesignatedLocalFlag } from './DesignatedBrowserState.jsx';
import { ClassTag } from './DesignatedClassTag.jsx';
import { languageName, plainClassName } from './designatedClassLanguage.js';
import { DesignatedDocumentLinker, DesignatedQuickAdd } from './DesignatedItemTools.jsx';
import DocumentWizard from './DocumentWizard.jsx';
import {
  DesignatedBoundCopies,
  DesignatedCategoryControls,
  DesignatedCommonDropTarget,
  DesignatedCommonFiles,
  DesignatedCommonOrder
} from './DesignatedIncoming.jsx';
import {
  STATUS_TEXT,
  classStatus,
  findLinkArchive,
  languageReady,
  needsAction,
  promotableItems,
  translationLink
} from './designatedStatus.js';

const CATEGORIES = [
  ['Assignments', 'Assignments', 'Assignment'],
  ['Quizzes', 'Quizzes', 'Quiz']
];

const STATUS_TONE = {
  linked: 'border-green-200 bg-green-50 text-green-800',
  'needs-document': 'border-amber-300 bg-amber-50 text-amber-900',
  'needs-translation': 'border-violet-300 bg-violet-50 text-violet-900',
  'ready-to-link': 'border-blue-300 bg-blue-50 text-blue-900',
  'no-copy': 'border-slate-200 bg-slate-50 text-slate-500',
  unknown: 'border-slate-300 bg-slate-100 text-slate-700'
};

const ACTION_ORDER = ['needs-document', 'needs-translation', 'ready-to-link', 'unknown'];

const smallButton =
  'inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 ' +
  'text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40';

const actionButton =
  'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40';

function sortByOrder(values, name = value => value.name) {
  return [...values].sort((a, b) =>
    Number(a.order) - Number(b.order) ||
    String(name(a)).localeCompare(String(name(b)))
  );
}

function useStoredView(identity, fallback) {
  const key = `designated:view:v1:${identity}`;

  const read = () => {
    try {
      return window.localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  };

  const [state, setState] = useState(() => ({ key, value: read() }));
  const value = (state.key === key ? state.value : read()) || fallback;

  const setValue = next => {
    try {
      window.localStorage.setItem(key, next);
    } catch {
      // Keep the view for this visit only.
    }

    setState({ key, value: next });
  };

  return [value, setValue];
}

function StatusChip({ className, language, status, faded = false }) {
  return (
    <span
      title={`${plainClassName(className)} (${languageName(language)}): ${STATUS_TEXT[status]}`}
      className={`inline-flex max-w-[13rem] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[status]} ${faded ? 'opacity-50' : ''}`}
    >
      {status === 'linked'
        ? <CheckCircle2 size={11} />
        : <AlertTriangle size={11} />}
      <span className="truncate">{plainClassName(className)}</span>
      <span className="shrink-0">· {language === 'zh' ? '中文' : language === 'en' ? 'EN' : '?'}</span>
    </span>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-3">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b p-4">
          <h2 className="font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

// Designated assessment workspace: a settings-style sidebar (to-do list,
// periods, settings) and a focused list for the signed-in admin's class.
export default function DesignatedWorkspace({
  data,
  level,
  buckets,
  busy,
  archives,
  archiveLoading,
  archiveError,
  userEmail,
  settings,
  actions
}) {
  const context = useDesignatedIncoming();
  const snapshot = context?.snapshot;
  const owner = Boolean(data.owner);
  const email = String(userEmail || '').toLowerCase();

  const configClasses = useMemo(() => data.config.classes || [], [data.config.classes]);

  const myClasses = useMemo(() => {
    const mine = configClasses.filter(name =>
      String(data.classes.find(info => info.name === name)?.owner || '').toLowerCase() === email
    );

    return mine.length ? mine : configClasses;
  }, [configClasses, data.classes, email]);

  const partnerClasses = configClasses.filter(name => !myClasses.includes(name));

  const [showPartner, setShowPartner] = useDesignatedLocalFlag('show-partner-class', false);
  const visibleClasses = showPartner ? configClasses : myClasses;

  const [view, setView] = useStoredView(`${email}:${level}`, 'todo');
  const [expanded, setExpanded] = useState({});
  const [task, setTask] = useState(null);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [working, setWorking] = useState(false);

  const languages = useMemo(() => snapshot?.languages || {}, [snapshot]);
  const boundCopies = useMemo(() => snapshot?.boundCopies || [], [snapshot]);
  const busyAll = busy || working || Boolean(context?.busy);

  const bucketLabel = bucket => buckets.find(([value]) => value === bucket)?.[1] || bucket;

  const entries = useMemo(() => {
    const statusFor = (className, common, copy) => {
      const language = languages[className] || '';

      return {
        className,
        language,
        copy,
        status: classStatus({ common, copy, archives, language }),
        mine: myClasses.includes(className)
      };
    };

    const common = data.items.map(item => ({
      kind: 'common',
      key: `common:${item.id}`,
      item,
      name: item.name,
      bucket: item.bucket,
      category: item.category,
      order: item.order,
      statuses: configClasses.map(className =>
        statusFor(
          className,
          item,
          boundCopies.find(copy => copy.commonId === item.id && copy.className === className) || null
        )
      )
    }));

    const records = (snapshot?.records || []).map(record => ({
      kind: 'record',
      key: `record:${record.key}`,
      record,
      name: record.name,
      bucket: record.bucket,
      category: record.category,
      order: record.order,
      className: record.className,
      statuses: [statusFor(record.className, null, record)]
    }));

    return { common, records };
  }, [data.items, snapshot, boundCopies, archives, languages, configClasses, myClasses]);

  // Class-copy rows (superadmin details) open the guided linker by event.
  useEffect(() => {
    const open = event => {
      const entry = entries.common.find(value => value.item.id === event.detail?.itemId);
      if (entry) setTask({ type: 'choose', entry });
    };

    window.addEventListener('designated-link-reference', open);
    return () => window.removeEventListener('designated-link-reference', open);
  }, [entries]);

  const visibleStatuses = entry =>
    entry.statuses.filter(status => visibleClasses.includes(status.className));

  const pending = entry => visibleStatuses(entry).filter(status => needsAction(status.status));

  const todo = [
    ...entries.common,
    ...entries.records.filter(entry => visibleClasses.includes(entry.className))
  ].filter(entry => pending(entry).length);

  const promotable = promotableItems(data.items, boundCopies);

  const linkDescription = entry =>
    `${level} · ${bucketLabel(entry.bucket)} · ${entry.category === 'Quizzes' ? 'Quiz' : 'Assignment'} · “${entry.name}”` +
    (entry.kind === 'common' ? ' (common item)' : ` (${plainClassName(entry.record.className)} only)`);

  // Links a selection to the entry and reports, per class, what happens next.
  const linkEntry = async (entry, selection, savedArchive = null) => {
    if (entry.kind === 'common') {
      await actions.linkCommon(entry.item, selection);

      const archive = savedArchive ||
        findLinkArchive(archives, selection.linkedDocId) ||
        archives.find(value => value.id === selection.archiveId);

      return 'Linked to the common item.\n' + configClasses.map(className => {
        const language = languages[className] || '';
        const ready = archive && languageReady(archive, selection.linkedDocId, language);

        return `• ${plainClassName(className)} (${languageName(language)}): ` +
          (ready
            ? 'ready for students.'
            : `waiting for the ${languageName(language)} translation.`);
      }).join('\n');
    }

    const result = await context.perform('link', {
      key: entry.record.key,
      expectedLink: entry.record.linkedDocId || '',
      ...selection
    });

    if (!result) {
      throw new Error('The class assessment could not be linked. See the message at the bottom right.');
    }

    return `Linked to ${plainClassName(entry.record.className)}.`;
  };

  const runAction = async (operation, describe) => {
    if (working) return;

    setWorking(true);
    setFailure('');
    setNotice('');

    try {
      const result = await operation();
      setNotice(describe(result));
    } catch (error) {
      setFailure(error.message || 'The action failed.');
    } finally {
      setWorking(false);
    }
  };

  const syncEntry = entry => runAction(
    () => actions.syncLinks(entry.item.id),
    result => `“${entry.name}” linked for every class whose language is ready ` +
      `(${result?.result?.updated || 0} class copy/copies updated).`
  );

  const startTranslation = (entry, status, back = null) => {
    const archive = findLinkArchive(archives, translationLink(entry.item, status.copy));

    if (!archive) {
      setFailure('The linked document is not in the loaded catalogue. Click Reload and try again.');
      return;
    }

    setTask({
      type: 'wizard',
      mode: 'translation',
      entry,
      archiveId: archive.id,
      language: status.language,
      back
    });
  };

  const runPrimary = (entry, status) => {
    if (status.status === 'needs-document') setTask({ type: 'choose', entry });
    else if (status.status === 'needs-translation') startTranslation(entry, status);
    else if (status.status === 'ready-to-link') syncEntry(entry);
    else window.dispatchEvent(new Event('designated-refresh-archives'));
  };

  const canAct = (entry, status) => {
    if (entry.kind === 'record') {
      return owner || entry.record.uploadAllowed === true ||
        status.status === 'needs-translation';
    }

    return true;
  };

  const primaryButton = entry => {
    const list = pending(entry);
    const status = ACTION_ORDER
      .map(state => list.find(value => value.status === state))
      .find(Boolean);

    if (!status) {
      const mine = visibleStatuses(entry).find(value => value.copy?.linkedDocId);
      const archive = mine && findLinkArchive(archives, mine.copy.linkedDocId);
      const url = archive && (mine.language === 'zh' ? archive.fileUrlChi : archive.fileUrl);

      return url ? (
        <a href={url} target="_blank" rel="noreferrer" className={smallButton}>
          <Eye size={13} /> View
        </a>
      ) : null;
    }

    const config = {
      'needs-document': ['bg-amber-600 hover:bg-amber-700', <FilePlus2 key="i" size={13} />, 'Add document'],
      'needs-translation': ['bg-violet-700 hover:bg-violet-800', <Languages key="i" size={13} />, `Add ${languageName(status.language)}`],
      'ready-to-link': ['bg-blue-700 hover:bg-blue-800', <LinkIcon key="i" size={13} />, 'Finish linking'],
      unknown: ['bg-slate-600 hover:bg-slate-700', <RefreshCw key="i" size={13} />, 'Reload']
    }[status.status];

    return (
      <button
        type="button"
        disabled={busyAll || !canAct(entry, status)}
        title={canAct(entry, status) ? '' : 'Only the class owner or superadmin can link this'}
        onClick={() => runPrimary(entry, status)}
        className={`${actionButton} ${config[0]}`}
      >
        {config[1]} {config[2]}
      </button>
    );
  };

  const documentTitle = entry => {
    const link = entry.kind === 'common'
      ? entry.item.linkedDocId
      : entry.record.linkedDocId;

    if (!link) return 'No document linked yet';

    const archive = findLinkArchive(archives, link);
    if (!archive) return archiveLoading ? 'Loading document…' : 'Linked document (not in catalogue)';

    const part = archive.id === link
      ? null
      : (archive.subQuestions || []).find(child => `${archive.id}_${child.id}` === link);

    return archive.title + (part ? ` · Q${part.label}` : '');
  };

  const moveOptions = buckets.flatMap(([bucket, label]) =>
    CATEGORIES.map(([category, , single]) => [`${bucket}:${category}`, `${label} · ${single}`])
  );

  const commonDetails = entry => {
    const { item } = entry;

    return (
      <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-3 py-3 text-xs">
        <DesignatedCommonFiles
          item={item}
          archives={archives}
          loading={archiveLoading}
          disabled={busyAll}
          uploadAllowed={Boolean(data.levels?.includes(level))}
        />

        <div className="space-y-1">
          {entry.statuses
            .filter(status => showPartner || status.mine)
            .map(status => (
              <div key={status.className} className="flex flex-wrap items-center gap-2">
                <ClassTag className={status.className} language={status.language} />
                <span className="text-slate-500">
                  {status.copy ? `Marks: “${status.copy.name}”` : 'No Marks copy'}
                </span>
                <span className={`rounded-full border px-2 py-0.5 font-bold ${STATUS_TONE[status.status]}`}>
                  {STATUS_TEXT[status.status]}
                </span>
                {status.copy && (owner || status.copy.uploadAllowed) && (
                  <a
                    href={`/marks?class=${encodeURIComponent(status.className)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 underline"
                  >
                    <ExternalLink size={11} /> Marks
                  </a>
                )}
              </div>
            ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {item.linkedDocId ? (
            owner && (
              <button type="button" disabled={busyAll} className={smallButton} onClick={() => setTask({ type: 'linker', entry })}>
                <Search size={13} /> Change document
              </button>
            )
          ) : (
            <button type="button" disabled={busyAll} className={smallButton} onClick={() => setTask({ type: 'choose', entry })}>
              <FilePlus2 size={13} /> Add document
            </button>
          )}
        </div>

        {owner && (
          <div className="space-y-2 rounded-lg border border-indigo-100 bg-white p-2">
            <p className="font-bold text-indigo-900">Superadmin tools</p>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busyAll} className={smallButton} onClick={() => actions.editItem(item)}>
                <Settings size={13} /> Name / settings
              </button>

              <label className="inline-flex items-center gap-1">
                Move to
                <select
                  value={`${item.bucket}:${item.category}`}
                  disabled={busyAll}
                  onChange={event => {
                    const [bucket, category] = event.target.value.split(':');
                    actions.moveItem(item.id, bucket, category);
                  }}
                  className="rounded border p-1"
                >
                  {moveOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>

              <DesignatedCommonOrder item={item} />

              <button
                type="button"
                disabled={busyAll}
                onClick={() => actions.removeItem(item)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 font-bold text-red-700 disabled:opacity-40"
              >
                <Trash2 size={13} /> Delete
              </button>
            </div>

            <p className="text-slate-500">{item.addToMarks ? 'Add to Marks: ON' : 'Add to Marks: OFF (sync stopped)'}</p>

            <DesignatedBoundCopies item={item} />
            <DesignatedCommonDropTarget item={item} />
          </div>
        )}
      </div>
    );
  };

  const recordDetails = (entry, list) => {
    const { record } = entry;
    const status = entry.statuses[0];
    const index = list.findIndex(value => value.key === entry.key);

    return (
      <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-3 py-3 text-xs">
        <p className="text-slate-500">
          {record.term}{record.date ? ` · ${record.date}` : ''}
          {' · '}
          <span className={`rounded-full border px-2 py-0.5 font-bold ${STATUS_TONE[status.status]}`}>
            {STATUS_TEXT[status.status]}
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {(owner || record.uploadAllowed) && (
            <a href={`/marks?class=${encodeURIComponent(record.className)}`} target="_blank" rel="noreferrer" className={smallButton}>
              <ExternalLink size={13} /> Open in Marks
            </a>
          )}

          {owner && record.linkedDocId && (
            <button type="button" disabled={busyAll} className={smallButton} onClick={() => setTask({ type: 'linker', entry })}>
              <Search size={13} /> Change document
            </button>
          )}

          {owner && index >= 0 && (
            <>
              {['up', 'down'].map(direction => (
                <button
                  key={direction}
                  type="button"
                  title={`Move ${direction}`}
                  disabled={busyAll || (direction === 'up' ? index === 0 : index === list.length - 1)}
                  className={smallButton}
                  onClick={() => context.perform('reorder', { key: record.key, direction })}
                >
                  {direction === 'up' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              ))}

              <label className="inline-flex items-center gap-1">
                Period
                <select
                  value={record.bucket}
                  disabled={busyAll}
                  onChange={event => context.perform('move', { key: record.key, bucket: event.target.value })}
                  className="rounded border p-1"
                >
                  {buckets.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderRow = ({ entry, list = [], showPeriod = false, faded = false }) => {
    const open = Boolean(expanded[entry.key]);
    const statuses = entry.statuses.filter(status => showPartner || status.mine);

    return (
      <li key={entry.key} className={`rounded-xl border bg-white ${faded ? 'border-dashed opacity-70' : 'border-slate-200'} ${pending(entry).length ? 'border-l-4 border-l-amber-400' : ''}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? 'Hide details' : 'Show details'}
            onClick={() => setExpanded(previous => ({ ...previous, [entry.key]: !open }))}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100"
          >
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setExpanded(previous => ({ ...previous, [entry.key]: !open }))}
            className="min-w-0 flex-1 basis-48 text-left"
          >
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="break-words text-sm font-semibold text-slate-800">{entry.name}</span>
              {showPeriod && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {bucketLabel(entry.bucket)} · {entry.category === 'Quizzes' ? 'Quiz' : 'Assignment'}
                </span>
              )}
              {entry.kind === 'record' && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {plainClassName(entry.className)} only
                </span>
              )}
            </span>
            <span className="block truncate text-xs text-slate-500">{documentTitle(entry)}</span>
          </button>

          <span className="flex flex-wrap gap-1">
            {statuses.map(status => (
              <StatusChip
                key={status.className}
                className={status.className}
                language={status.language}
                status={status.status}
                faded={!status.mine}
              />
            ))}
          </span>

          <span className="flex min-w-[7.5rem] justify-end">{primaryButton(entry)}</span>
        </div>

        {open && (entry.kind === 'common' ? commonDetails(entry) : recordDetails(entry, list))}
      </li>
    );
  };

  const promoteBanner = promotable.length > 0 && (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <AlertTriangle size={18} className="shrink-0" />
      <p className="min-w-0 flex-1">
        <strong>{promotable.length} common item(s)</strong> have a document linked to only one class
        ({promotable.slice(0, 3).map(item => `“${item.name}”`).join(', ')}{promotable.length > 3 ? '…' : ''}).
        Move those links to the common item, so the other class just needs a translation.
      </p>
      <button
        type="button"
        disabled={busyAll}
        className={`${actionButton} bg-amber-700 hover:bg-amber-800`}
        onClick={() => runAction(actions.promoteLinks, result => {
          const value = result?.result || {};
          return [
            `${value.promoted?.length || 0} common item(s) now carry the document.`,
            value.review?.length
              ? `${value.review.length} need checking (their document lacks the linked class's language): ${value.review.map(item => item.name).join(', ')}.`
              : '',
            value.conflicts?.length
              ? `${value.conflicts.length} have different documents per class; choose one with Change document: ${value.conflicts.map(item => item.name).join(', ')}.`
              : ''
          ].filter(Boolean).join('\n');
        })}
      >
        Fix links
      </button>
    </div>
  );

  const periodCount = bucket => todo.filter(entry => entry.bucket === bucket).length;

  const navButton = (value, label, icon, count = 0) => (
    <button
      key={value}
      type="button"
      onClick={() => setView(value)}
      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold ${view === value
        ? 'bg-blue-600 text-white'
        : 'text-slate-700 hover:bg-white'
        }`}
    >
      {icon}
      <span className="flex-1 whitespace-nowrap">{label}</span>
      {count > 0 && (
        <span className={`rounded-full px-1.5 text-[11px] font-bold ${view === value ? 'bg-white text-blue-700' : 'bg-amber-200 text-amber-950'}`}>
          {count}
        </span>
      )}
    </button>
  );

  const periodView = bucket => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{bucketLabel(bucket)}</h2>
          <p className="text-xs text-slate-500">
            Common items are shared by both classes. Each class uses its own language version.
          </p>
        </div>
        <DesignatedCategoryControls bucket={bucket} label={bucketLabel(bucket)} />
      </div>

      {CATEGORIES.map(([category, heading]) => {
        const common = sortByOrder(entries.common.filter(entry =>
          entry.bucket === bucket && entry.category === category
        ));

        const recordsFor = classes => sortByOrder(
          entries.records.filter(entry =>
            entry.bucket === bucket &&
            entry.category === category &&
            classes.includes(entry.className)
          )
        );

        return (
          <section key={category} className="space-y-2">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">{heading}</h3>
              {owner && (
                <button
                  type="button"
                  className={smallButton}
                  onClick={() => setTask({ type: 'add', bucket, category })}
                >
                  <Plus size={13} /> Add common item
                </button>
              )}
            </div>

            <ul className="space-y-1.5">
              {!common.length && <li className="text-xs text-slate-400">No common items.</li>}
              {common.map(entry => renderRow({ entry, list: common }))}
            </ul>

            {myClasses.map(className => {
              const list = recordsFor([className]);
              return list.length ? (
                <div key={className} className="space-y-1.5 pt-1">
                  <p className="text-xs font-bold text-slate-500">Only in <ClassTag className={className} language={languages[className]} /></p>
                  <ul className="space-y-1.5">
                    {list.map(entry => renderRow({ entry, list }))}
                  </ul>
                </div>
              ) : null;
            })}

            {showPartner && partnerClasses.map(className => {
              const list = recordsFor([className]);
              return list.length ? (
                <div key={className} className="space-y-1.5 pt-1">
                  <p className="text-xs font-bold text-slate-400">Partner class only · <ClassTag className={className} language={languages[className]} /></p>
                  <ul className="space-y-1.5">
                    {list.map(entry => renderRow({ entry, list, faded: true }))}
                  </ul>
                </div>
              ) : null;
            })}
          </section>
        );
      })}
    </div>
  );

  const todoView = (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">To do</h2>
        <p className="text-xs text-slate-500">
          Items in {visibleClasses.map(plainClassName).join(' and ')} that still need a document or translation.
          Click the coloured button on a row and follow the steps.
        </p>
      </div>

      <div className="grid gap-2 text-xs sm:grid-cols-3">
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-900"><strong>Add document</strong> — nothing is linked yet. Upload a new one or choose one from the archive.</p>
        <p className="rounded-lg border border-violet-200 bg-violet-50 p-2 text-violet-900"><strong>Add 中文 / English</strong> — the other admin linked a document; add your class's language.</p>
        <p className="rounded-lg border border-blue-200 bg-blue-50 p-2 text-blue-900"><strong>Finish linking</strong> — the translation exists; one click links your class.</p>
      </div>

      {!snapshot ? (
        <p className="text-sm text-slate-400">Loading class items…</p>
      ) : todo.length ? (
        buckets.map(([bucket, label]) => {
          const list = todo.filter(entry => entry.bucket === bucket);
          return list.length ? (
            <section key={bucket} className="space-y-1.5">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">{label}</h3>
              <ul className="space-y-1.5">
                {list.map(entry => renderRow({ entry, showPeriod: true }))}
              </ul>
            </section>
          ) : null;
        })
      ) : (
        <p className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-800">
          ✓ Everything for your class has a document.
        </p>
      )}
    </div>
  );

  // ----- task dialogs -----
  const taskEntry = task?.entry;
  const targetStatuses = taskEntry
    ? (taskEntry.kind === 'common'
      ? (taskEntry.statuses || []).filter(status => visibleClasses.includes(status.className))
      : taskEntry.statuses || [])
    : [];

  const finishTask = message => {
    setTask(null);
    if (message) setNotice(message);
  };

  const dialogs = () => {
    if (!task) return null;

    if (task.type === 'add') {
      return (
        <Modal title={`Add a common item · ${bucketLabel(task.bucket)} · ${task.category === 'Quizzes' ? 'Quiz' : 'Assignment'}`} onClose={() => setTask(null)}>
          <DesignatedQuickAdd
            busy={busyAll}
            owner
            onAdd={async values => {
              const saved = await actions.addItem(task.bucket, task.category, values);
              if (saved) setTask(null);
              return saved;
            }}
          />
        </Modal>
      );
    }

    if (task.type === 'choose') {
      return (
        <Modal title={`Add a document · “${taskEntry.name}”`} onClose={() => setTask(null)}>
          <p className="mb-3 text-sm text-slate-600">
            {taskEntry.kind === 'common'
              ? 'The document is linked to the common item. Each class sees its own language; if you upload only your language, the other admin adds the translation.'
              : `The document is linked to ${plainClassName(taskEntry.record.className)} only.`}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTask({ type: 'wizard', mode: 'new', entry: taskEntry })}
              className="rounded-xl border-2 border-blue-200 bg-blue-50 p-4 text-left hover:border-blue-500"
            >
              <Upload className="mb-2 text-blue-700" />
              <span className="block font-bold text-slate-900">Upload a new document</span>
              <span className="text-xs text-slate-600">Step by step: files → auto-fill → details → question types.</span>
            </button>
            <button
              type="button"
              onClick={() => setTask({ type: 'linker', entry: taskEntry })}
              className="rounded-xl border-2 border-slate-200 bg-white p-4 text-left hover:border-slate-400"
            >
              <Search className="mb-2 text-slate-700" />
              <span className="block font-bold text-slate-900">Choose from the archive</span>
              <span className="text-xs text-slate-600">The document is already uploaded; search and select it.</span>
            </button>
          </div>
        </Modal>
      );
    }

    if (task.type === 'linker') {
      const record = taskEntry.kind === 'record' ? taskEntry.record : null;

      return (
        <DesignatedDocumentLinker
          archives={archives}
          loading={archiveLoading}
          error={archiveError}
          selectedId={record ? record.linkedDocId : taskEntry.item.linkedDocId}
          preferredLanguage={record ? languages[record.className] || '' : ''}
          targetClasses={(record ? [record.className] : configClasses).map(className => ({
            className,
            language: languages[className] || ''
          }))}
          initialTitle={taskEntry.name}
          category={taskEntry.category}
          allowArchiveEditing
          onClose={() => setTask(null)}
          onCreateNew={() => setTask({ type: 'wizard', mode: 'new', entry: taskEntry })}
          onAddTranslation={(archiveId, language) => setTask({
            type: 'wizard',
            mode: 'translation',
            entry: taskEntry,
            archiveId,
            language,
            back: task
          })}
          onSelect={async selection => {
            try {
              setWorking(true);
              finishTask(await linkEntry(taskEntry, selection));
            } catch (error) {
              setTask(null);
              setFailure(error.message || 'Linking failed.');
            } finally {
              setWorking(false);
            }
          }}
        />
      );
    }

    if (task.type === 'wizard') {
      const translating = task.mode === 'translation';
      const needLanguages = targetStatuses
        .filter(status => status.status === 'needs-document')
        .map(status => status.language)
        .filter(Boolean);

      return (
        <DocumentWizard
          mode={task.mode}
          archives={archives}
          archiveId={task.archiveId}
          language={task.language}
          languages={needLanguages.length
            ? needLanguages
            : myClasses.map(className => languages[className]).filter(Boolean)}
          initialTitle={taskEntry.name}
          category={taskEntry.category}
          heading={translating
            ? `Add the ${languageName(task.language)} translation`
            : 'Upload a new document'}
          target={linkDescription(taskEntry)}
          onClose={() => setTask(task.back || null)}
          onSaved={async (stored, { linkIndex = 0 } = {}) => {
            if (translating) {
              if (task.back) {
                return 'Translation saved. Close this window, select the document and click “Use selected document”.';
              }

              if (taskEntry.kind === 'common' && taskEntry.item.linkedDocId) {
                const result = await actions.syncLinks(taskEntry.item.id);
                return `Translation saved and linked (${result?.result?.updated || 0} class copy/copies updated).`;
              }

              return 'Translation saved. Students of this class now see their language.';
            }

            const archive = stored[linkIndex] || stored[0];
            const message = await linkEntry(taskEntry, {
              archiveId: archive.id,
              linkedDocId: archive.id
            }, archive);

            return `“${archive.title}” uploaded.\n${message}`;
          }}
        />
      );
    }

    return null;
  };

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      <aside className="shrink-0 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 md:sticky md:top-24 md:w-60">
        <div className="space-y-1 rounded-xl bg-white p-2 text-xs">
          <p className="font-bold text-slate-500">{owner && myClasses.length === configClasses.length ? 'Classes' : 'Your class'}</p>
          {myClasses.map(className => (
            <p key={className} className="font-bold text-slate-800">
              <ClassTag className={className} language={languages[className]} />
            </p>
          ))}
          {partnerClasses.length > 0 && (
            <label className="mt-1 flex items-center gap-2 text-slate-500">
              <input type="checkbox" checked={showPartner} onChange={event => setShowPartner(event.target.checked)} />
              Show partner class ({partnerClasses.map(plainClassName).join(', ')})
            </label>
          )}
        </div>

        <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Designated sections">
          {navButton('todo', 'To do', <ListTodo size={16} />, todo.length)}
          <p className="hidden px-3 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400 md:block">Periods</p>
          {buckets.map(([bucket, label]) => navButton(bucket, label, <span className="h-2 w-2 rounded-full bg-slate-300" />, periodCount(bucket)))}
          <p className="hidden px-3 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400 md:block">Setup</p>
          {navButton('settings', 'Classes & languages', <Settings size={16} />)}
        </nav>
      </aside>

      <section className="min-w-0 flex-1 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
        {promoteBanner}

        {notice && (
          <div role="status" className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-900">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1 whitespace-pre-wrap">{notice}</p>
            <button type="button" aria-label="Dismiss" onClick={() => setNotice('')}><X size={16} /></button>
          </div>
        )}

        {failure && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1 whitespace-pre-wrap">{failure}</p>
            <button type="button" aria-label="Dismiss" onClick={() => setFailure('')}><X size={16} /></button>
          </div>
        )}

        {view === 'settings'
          ? settings
          : buckets.some(([bucket]) => bucket === view)
            ? periodView(view)
            : todoView}
      </section>

      {dialogs()}
    </div>
  );
}
