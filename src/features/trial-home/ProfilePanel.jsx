import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Mail, Medal as MedalIcon, Pencil, Trophy, UserRound, X } from 'lucide-react';
import Avatar from './Avatar.jsx';
import { FramedAvatar, Sticker, TitlePlate } from './recruit/Decor.jsx';
import RankInsignia from './RankInsignia.jsx';
import { FitGrid, RoomTabs } from './gameControls.jsx';
import { RANKS, levelInfo, xpForLevel } from './mockProfile.js';
import { GENERIC_AVATARS, MOTTO_MAX, NAME_MAX, cardAvatar, rankName, rankProgress } from './profileModel.js';
import { CARDS, CHARACTERS } from './squad/cards.js';
import { pickName } from './squad/squadHelpers.js';
import useSquad from './squad/useSquad.js';
import LoadingBar from './LoadingBar.jsx';

const TEXT = {
  title: ['Commander profile', '指揮官檔案'],
  back: ['Back', '返回'],
  tabProfile: ['Profile', '檔案'],
  tabRanks: ['Ranks', '軍銜'],
  tabBoard: ['Leaderboard', '排行榜'],
  edit: ['Edit', '編輯'],
  save: ['Save', '儲存'],
  cancel: ['Cancel', '取消'],
  name: ['Name', '名稱'],
  motto: ['Introduction', '自我介紹'],
  mottoEmpty: ['No introduction yet.', '尚未有自我介紹。'],
  icon: ['Emblem', '徽章'],
  color: ['Colour', '顏色'],
  toNext: ['{xp} XP to {rank}', '再取得 {xp} 經驗晉升{rank}'],
  topRank: ['Highest rank reached', '已達最高軍銜'],
  level: ['Level', '等級'],
  xp: ['XP', '經驗'],
  medals: ['Medals', '勳章'],
  streak: ['Week streak', '連續週數'],
  levels: ['Lv {from}+', '等級 {from}+'],
  levelsRange: ['Lv {from}–{to}', '等級 {from}–{to}'],
  you: ['You', '你'],
  yourPlace: ['Your position: #{n} of {total}', '你的排名：第 {n} 名，共 {total} 人'],
  notListed: ['Your card appears once your progress is saved.', '儲存進度後，你的名片便會出現。'],
  loading: ['Gathering reports from the field…', '正在收集前線報告…'],
  boardError: ['The leaderboard could not be loaded.', '未能載入排行榜。'],
  empty: ['No commanders on the board yet.', '排行榜暫時沒有指揮官。'],
  saveError: ['Your profile was saved on this device but not shared. Check your connection.', '檔案已儲存在此裝置，但未能分享。請檢查網絡。'],
  readOnly: ['Profiles cannot be edited while inspecting another account.', '檢視其他帳戶時不能編輯檔案。'],
  portraits: ['Portraits', '肖像'],
  figures: ['Figures', '人物'],
  wardrobe: ['Profile picture · tap to wear', '頭像 · 點選使用'],
  standard: ['Standard', '標準'],
  recruit: ['Recruit', '招募'],
  noFigures: ['Recruit historical figures to wear them as your profile picture.', '招募歷史人物後，即可用作頭像。'],
  note: ['Name, introduction, emblem, level and medals are visible to other students.', '名稱、自我介紹、徽章、等級及勳章會向其他同學顯示。']
};

function useText(language) {
  return (key, vars = {}) => TEXT[key][language === 'zh' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

function ProfileTab({ campaign, t }) {
  const { player, profile, language, sfx } = campaign;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(player.identity);
  const [error, setError] = useState('');
  const [showRanks, setShowRanks] = useState(false);
  const level = levelInfo(profile.xp);
  const progress = rankProgress(profile.xp);
  const squad = useSquad();
  const ownedCards = CARDS.filter(card => squad.owned[card.id]).sort((a, b) => b.stars - a.stars);
  const wardrobe = [
    ...GENERIC_AVATARS.map(value => ({ value, label: t('standard') })),
    ...ownedCards.map(card => ({ value: cardAvatar(card.id), label: pickName(CHARACTERS[card.character], language), stars: card.stars }))
  ];

  const save = async next => {
    setError('');
    try {
      await player.saveIdentity(next);
      sfx('order');
      setEditing(false);
    } catch {
      setError(t('saveError'));
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <div className="pl-edit">
        <label>
          <span>{t('name')} <em>{draft.name.length}/{NAME_MAX}</em></span>
          <input value={draft.name} maxLength={NAME_MAX} onChange={event => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <label className="pl-motto">
          <span>{t('motto')} <em>{draft.motto.length}/{MOTTO_MAX}</em></span>
          <textarea rows={4} value={draft.motto} maxLength={MOTTO_MAX} onChange={event => setDraft({ ...draft, motto: event.target.value })} />
        </label>
        <p className="pl-note">{t('note')}</p>
        <div className="pl-actions">
          <button type="button" className="br-btn br-btn--ghost" onClick={() => setEditing(false)}>{t('cancel')}</button>
          <button type="button" className="br-btn br-btn--gold" onClick={() => save(draft)}><Check size={16} /> {t('save')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`pl-dossier ${player.decor.background ? `has-bg bg-${player.decor.background}` : ''}`}>
      {player.decor.stickers.length > 0 && (
        <span className="pl-stickers">{player.decor.stickers.map(id => <Sticker key={id} id={id} language={language} />)}</span>
      )}
      <div className="pl-hero">
        <div className="pl-frame">
          <FramedAvatar value={player.identity.avatar} frame={player.card.frame} size={112} />
          <span className="pl-frame-level">{t('level')} {level.level}</span>
        </div>
        <div className="pl-hero-id">
          <span className="pl-stamp">{rankName(progress.rank.index, language)}</span>
          <strong className="pl-name">{player.identity.name}</strong>
          {player.card.title && <TitlePlate id={player.card.title} language={language} />}
          <button type="button" className="pl-rankline pl-rank-open" onClick={() => setShowRanks(true)}>
            <RankInsignia index={progress.rank.index} size={20} />
            {rankName(progress.rank.index, language)}
            <ChevronRight size={14} />
          </button>
          {player.canWrite && (
            <button type="button" className="pl-edit-btn" onClick={() => { setDraft(player.identity); setEditing(true); }}>
              <Pencil size={14} /> {t('edit')}
            </button>
          )}
        </div>
      </div>

      <blockquote className="pl-quote">{player.identity.motto || <em>{t('mottoEmpty')}</em>}</blockquote>

      <button type="button" className="pl-progress pl-rank-open" onClick={() => setShowRanks(true)} aria-label={t('tabRanks')}>
        <div className="pl-progress-row">
          <span><RankInsignia index={progress.rank.index} size={16} /> {rankName(progress.rank.index, language)}</span>
          <span>{progress.rank.next ? <>{rankName(progress.rank.index + 1, language)} <RankInsignia index={progress.rank.index + 1} size={16} /></> : '?'}</span>
        </div>
        <div className="pl-bar"><span style={{ width: `${progress.ratio * 100}%` }} /></div>
        <p>
          {progress.rank.next
            ? t('toNext', { xp: progress.xpToNext.toLocaleString(), rank: rankName(progress.rank.index + 1, language) })
            : t('topRank')}
        </p>
      </button>

      <AnimatePresence>
        {showRanks && (
          <Motion.div className="br-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowRanks(false)}>
            <Motion.div className="pl-ranks-sheet" role="dialog" aria-modal="true" aria-label={t('tabRanks')} initial={{ y: 40 }} animate={{ y: 0 }} onClick={event => event.stopPropagation()}>
              <header>
                <strong>{t('tabRanks')}</strong>
                <button type="button" className="br-icon" onClick={() => setShowRanks(false)} aria-label={t('back')}><X size={18} /></button>
              </header>
              <RanksTab campaign={campaign} t={t} />
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>

      <div className="pl-stats">
        <div><strong>{profile.xp.toLocaleString()}</strong><span>{t('xp')}</span></div>
        <div><strong>{Object.keys(profile.earned).length}</strong><span>{t('medals')}</span></div>
        <div><strong>{profile.stats.weeklyStreak}</strong><span>{t('streak')}</span></div>
        <div><strong>{ownedCards.length}/{CARDS.length}</strong><span>{t('figures')}</span></div>
      </div>

      <div className="pl-wardrobe">
        <div className="pl-wardrobe-head">
          <span>{t('wardrobe')}</span>
          <button type="button" className="pl-shop-link" onClick={() => campaign.openRecruit?.()}>
            <Mail size={14} /> {t('recruit')}
          </button>
        </div>
        <div className="pl-wardrobe-row">
          {wardrobe.map(item => {
            const wearing = player.identity.avatar === item.value;
            return (
              <button
                type="button"
                key={item.value}
                className={`pl-wear ${wearing ? 'is-on' : ''}`}
                aria-pressed={wearing}
                title={item.label}
                disabled={!player.canWrite}
                onClick={() => save({ ...player.identity, avatar: item.value })}
              >
                <Avatar value={item.value} size={48} />
                <span>{item.stars ? `${'★'.repeat(item.stars)} ` : ''}{item.label}</span>
                {wearing && <Check size={12} className="pl-wear-check" />}
              </button>
            );
          })}
          {ownedCards.length === 0 && <span className="pl-note pl-wardrobe-group">{t('noFigures')}</span>}
        </div>
      </div>

      {!player.canWrite && <p className="pl-note">{t('readOnly')}</p>}
      {error && <p className="pl-note is-error" role="alert">{error}</p>}
    </div>
  );
}

function RanksTab({ campaign, t }) {
  const { profile, language } = campaign;
  const current = rankProgress(profile.xp);
  return (
    <ol className="pl-ranks" style={{ gridTemplateRows: `repeat(${RANKS.length}, minmax(0, 1fr))` }}>
      {[...RANKS].map((rank, index) => ({ rank, index })).reverse().map(({ rank, index }) => {
        const state = index < current.rank.index ? 'is-done' : index === current.rank.index ? 'is-current' : 'is-locked';
        const next = RANKS[index + 1];
        return (
          <li key={rank.en} className={state}>
            <span className="pl-rank-badge"><RankInsignia index={index} size={26} /></span>
            <span className="pl-rank-name">
              <strong>{language === 'zh' ? rank.zh : rank.en}</strong>
              <em>{next ? t('levelsRange', { from: rank.minLevel, to: next.minLevel - 1 }) : t('levels', { from: rank.minLevel })}</em>
            </span>
            {state === 'is-current' ? (
              <span className="pl-rank-bar"><span style={{ width: `${current.ratio * 100}%` }} /></span>
            ) : state === 'is-done' ? (
              <Check size={16} className="pl-rank-check" />
            ) : (
              <span className="pl-rank-xp">{xpForLevel(rank.minLevel).toLocaleString()} XP</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function BoardTab({ campaign, t }) {
  const { player, language } = campaign;
  const [state, setState] = useState({ status: 'loading', entries: [] });
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let active = true;
    player.loadLeaderboard()
      .then(entries => { if (active) setState({ status: 'ready', entries }); })
      .catch(() => { if (active) setState({ status: 'error', entries: [] }); });
    return () => { active = false; };
  }, [player]);

  if (state.status === 'loading') return <LoadingBar label={t('loading')} />;
  if (state.status === 'error') return <p className="br-empty">{t('boardError')}</p>;

  const myIndex = state.entries.findIndex(entry => entry.isMe);
  const rows = state.entries.map((entry, index) => ({ ...entry, place: index + 1 }));

  return (
    <div className="pl-board">
      <p className="pl-board-me">
        {myIndex >= 0 ? t('yourPlace', { n: myIndex + 1, total: state.entries.length }) : t('notListed')}
      </p>
      <FitGrid
        items={rows}
        resetKey="board"
        language={language}
        options={{ minWidth: 280, rowHeight: 54, gap: 6, maxCols: 2 }}
        empty={<p className="br-empty">{t('empty')}</p>}
        renderItem={entry => (
          <button type="button" key={entry.id} className={`pl-row ${entry.isMe ? 'is-me' : ''} ${entry.place <= 3 ? `is-top${entry.place}` : ''}`} onClick={() => setOpen(entry)}>
            <span className="pl-place">{entry.place <= 3 ? <Trophy size={16} /> : `#${entry.place}`}</span>
            <FramedAvatar value={entry.avatar} frame={entry.frame} size={34} />
            <span className="pl-row-id">
              <strong>{entry.name}{entry.isMe && <em> · {t('you')}</em>}</strong>
              {entry.title && <TitlePlate id={entry.title} language={language} />}
              <span>{rankName(entry.rank, language)} · {t('level')} {entry.level}</span>
            </span>
            <span className="pl-row-medals"><MedalIcon size={14} /> {entry.medals}</span>
          </button>
        )}
      />
      <AnimatePresence>
        {open && (
          <Motion.div className="br-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <Motion.div className="pl-peek" role="dialog" aria-modal="true" initial={{ scale: 0.9 }} animate={{ scale: 1 }} onClick={event => event.stopPropagation()}>
              <button type="button" className="br-icon pl-peek-close" onClick={() => setOpen(null)} aria-label={t('back')}><X size={18} /></button>
              <FramedAvatar value={open.avatar} frame={open.frame} size={72} />
              <strong>{open.name}</strong>
              {open.title && <TitlePlate id={open.title} language={language} />}
              <span className="pl-rankline"><RankInsignia index={open.rank} size={20} /> {rankName(open.rank, language)} · {t('level')} {open.level}</span>
              <blockquote className="pl-quote">{open.motto || <em>{t('mottoEmpty')}</em>}</blockquote>
              <div className="pl-stats">
                <div><strong>#{open.place}</strong><span>{t('tabBoard')}</span></div>
                <div><strong>{(open.xp || 0).toLocaleString()}</strong><span>{t('xp')}</span></div>
                <div><strong>{open.medals}</strong><span>{t('medals')}</span></div>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function ProfilePanel({ campaign, onClose }) {
  const t = useText(campaign.language);
  const [tab, setTab] = useState('profile');

  return (
    <Motion.div
      className="th-vault pl-panel"
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
      initial={{ opacity: 0, scale: 1.03 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
    >
      <header className="pl-head">
        <button type="button" className="th-btn th-btn--ghost th-btn--small" onClick={onClose}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <h2><UserRound size={18} /> {t('title')}</h2>
      </header>
      <RoomTabs
        label={t('title')}
        active={tab}
        onChange={next => { campaign.sfx('tap'); setTab(next); }}
        tabs={[
          { id: 'profile', label: t('tabProfile') },
          { id: 'board', icon: <Trophy size={14} />, label: t('tabBoard') }
        ]}
      />
      <div className="pl-body">
        {tab === 'profile' && <ProfileTab campaign={campaign} t={t} />}
        {tab === 'board' && <BoardTab campaign={campaign} t={t} />}
      </div>
    </Motion.div>
  );
}
