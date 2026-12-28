import React, { useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { CheckCircle, ExternalLink, FileText, Folder, Star } from 'lucide-react';
import List from '../../List.jsx';
import PaperDesk from './PaperDesk.jsx';
import RoomShell from './RoomShell.jsx';
import { FitGrid } from './gameControls.jsx';
import { groupByFolder, openArchiveUrl, resolveSaved, savedFolders } from './savedModel.js';
import useArchiveData from './useArchiveData.js';
import useCampaign from './useCampaign.js';
import './trial-home.css';
import './briefing.css';
import './rooms.css';
import LoadingBar from './LoadingBar.jsx';

const TEXT = {
  title: ['Field Notes', '戰地筆記'],
  kicker: ['Evidence board', '證據板'],
  favourites: ['Starred', '星號'],
  done: ['Completed', '已完成'],
  papers: ['DSE papers', 'DSE 試卷'],
  loose: ['Unfiled', '未歸檔'],
  items: ['{n} files', '{n} 份檔案'],
  empty: ['Nothing pinned here yet. Star or tick questions in the DSE search to pin them.', '暫時未有內容。在 DSE 搜尋中加星號或標示完成即可釘上。'],
  emptyFolder: ['This folder is empty.', '此資料夾沒有檔案。'],
  folderHint: ['Your folders from the saved list. Tap one to see the questions inside.', '你在已儲存清單中建立的資料夾。點選可查看當中的題目。'],
  back: ['All folders', '全部資料夾'],
  backPapers: ['All years', '全部年份'],
  noPapers: ['No DSE papers are available to this account.', '此帳戶暫時沒有可用的 DSE 試卷。'],
  paper1: ['Paper 1 · DBQ', '卷一 · 資料題'],
  paper2: ['Paper 2 · Essay', '卷二 · 論述題'],
  available: ['{n} of {total} questions open', '{n} / {total} 題可開啟'],
  locked: ['Locked', '未開放'],
  loading: ['Unpacking the files…', '正在打開檔案…'],
  retry: ['Retry', '重試'],
  signIn: ['Sign in to see your field notes.', '請先登入以查看戰地筆記。']
};

function NoteCard({ item, language, onOpen, index }) {
  const tilt = [-1.5, 1, -0.5, 1.5, -1, 0.5][index % 6];
  return (
    <button type="button" className="fn-note" style={{ '--tilt': `${tilt}deg` }} onClick={onOpen}>
      <span className="br-pin" aria-hidden="true" />
      <span className="br-note-file">
        {item.year} · {String(item.paperType || '').includes('1') ? 'P1' : 'P2'}
      </span>
      <strong className="fn-note-title">
        {item.title}
        {item.specificChild && <em> Q{String(item.specificChild.label || '').replace(/^Q\s*/i, '')}</em>}
      </strong>
      <span className="fn-note-open"><ExternalLink size={12} /> {language === 'zh' ? '開啟' : 'Open'}</span>
    </button>
  );
}

export default function FieldNotesRoom() {
  const campaign = useCampaign();
  const { language, sfx } = campaign;
  const t = (key, vars = {}) => TEXT[key][language === 'zh' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const data = useArchiveData({ withProgress: true });
  const [tab, setTab] = useState('favourites');
  const [folderId, setFolderId] = useState(null);

  const favourites = resolveSaved(data.progress.starredItems, data.archives);
  const done = resolveSaved(data.progress.doneItems, data.archives);
  const list = tab === 'favourites' ? favourites : done;
  const { groups, loose } = groupByFolder(list, savedFolders(data.progress, tab));
  const folderEntries = [
    ...groups.map(group => ({ kind: 'folder', ...group })),
    ...(loose.length ? [{ kind: 'folder', id: '__loose', name: t('loose'), items: loose }] : [])
  ];
  const openFolder = folderEntries.find(entry => entry.id === folderId);

  const open = item => {
    sfx('open');
    window.open(openArchiveUrl(item), '_blank', 'noopener');
  };

  const changeTab = next => {
    setTab(next);
    setFolderId(null);
  };

  const renderPapers = () => (
    <List
      renderGame={paperData => (
        <PaperDesk data={paperData} language={language} t={t} sfx={sfx} />
      )}
    />
  );

  const renderBody = () => {
    if (data.signedOut) return <p className="br-empty">{t('signIn')}</p>;
    if (data.loading) return <LoadingBar label={t('loading')} />;
    if (data.error) {
      return (
        <div className="br-empty">
          <p>{data.error}</p>
          <button type="button" className="br-btn" onClick={data.retry}>{t('retry')}</button>
        </div>
      );
    }

    if (tab === 'papers') return null;

    if (openFolder) {
      return (
        <>
          <button type="button" className="fn-crumb" onClick={() => { sfx('tap'); setFolderId(null); }}>
            ← {t('back')} / <strong>{openFolder.name}</strong>
          </button>
          <FitGrid
            key={openFolder.id}
            items={openFolder.items}
            resetKey={`${tab}|${openFolder.id}`}
            language={language}
            options={{ minWidth: 150, rowHeight: 118, gap: 14, maxCols: 5 }}
            empty={<p className="br-empty">{t('emptyFolder')}</p>}
            renderItem={(item, index) => (
              <NoteCard key={item.uniqueId} item={item} language={language} index={index} onOpen={() => open(item)} />
            )}
          />
        </>
      );
    }

    return (
      <>
      <p className="fn-hint">{t('folderHint')}</p>
      <FitGrid
        key={tab}
        items={folderEntries}
        resetKey={tab}
        language={language}
        options={{ minWidth: 150, rowHeight: 112, gap: 14, maxCols: 5 }}
        empty={<p className="br-empty">{t('empty')}</p>}
        renderItem={entry => (
          <button
            type="button"
            key={entry.id}
            className={`fn-folder ${entry.id === '__loose' ? 'is-loose' : ''}`}
            onClick={() => { sfx('open'); setFolderId(entry.id); }}
          >
            <span className="br-folder-tab"><Folder size={11} /></span>
            <strong>{entry.name}</strong>
            <span>{t('items', { n: entry.items.length })}</span>
          </button>
        )}
      />
      </>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <RoomShell
        campaign={campaign}
        background="evidence-board.webp"
        className="fn-root"
        kicker={t('kicker')}
        title={t('title')}
        hideHud
        tab={tab}
        onTab={changeTab}
        tabs={[
          { id: 'favourites', icon: <Star size={14} />, label: t('favourites'), badge: data.loading ? null : favourites.length },
          { id: 'done', icon: <CheckCircle size={14} />, label: t('done'), badge: data.loading ? null : done.length },
          { id: 'papers', icon: <FileText size={14} />, label: t('papers') }
        ]}
      >
        {renderBody()}
        {/* Kept mounted (hidden) so the papers tab is ready the moment it is opened. */}
        {!data.loading && !data.signedOut && !data.error && (
          <div className="fn-papers-keep" hidden={tab !== 'papers'}>{renderPapers()}</div>
        )}
      </RoomShell>
    </MotionConfig>
  );
}
