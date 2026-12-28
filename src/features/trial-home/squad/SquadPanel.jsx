import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ArrowLeftRight, ChevronLeft, Crown, Mail, Plus, Swords, Wand2, X, Zap } from 'lucide-react';
import { RoomTabs } from '../gameControls.jsx';
import { CARDS, CARDS_BY_ID, CHARACTERS } from './cards.js';
import { SQUAD_SIZE, roleOf, squadEffects } from './skills.js';
import { CardFrame, Chibi, Stars } from './SquadUI.jsx';
import useCardArt from './useCardArt.js';
import { SKINS } from '../recruit/catalog.js';
import { TOPIC_LABEL, bonusLines, pickName } from './squadHelpers.js';
import useSquad, { DECK_COUNT, autoFill, clearSquad, placeCard, promote, removeCard, selectDeck, toggleSkin } from './useSquad.js';

const TEXT = {
  title: ['Squad', '小隊'],
  back: ['Back', '返回'],
  squad: ['Squad', '小隊'],
  collection: ['Collection', '收藏'],
  main: ['Main', '主力'],
  bonuses: ['Squad skills', '小隊技能'],
  activeSkill: ['Leader active skill', '隊長主動技能'],
  noActive: ['Put a 5★ figure in slot 1 to unlock an active skill.', '將 5★ 人物放在第 1 位即可使用主動技能。'],
  none: ['No skills yet — add members.', '暫無技能，請加入隊員。'],
  recommended: ['Recommended', '推薦編成'],
  clear: ['Reset', '清空'],
  pick: ['Choose a member', '選擇隊員'],
  noCards: ['Recruit more figures to fill this slot.', '招募更多人物以填補此位置。'],
  leaderNote: ['Slot 1 leads (+20% skill), slot 2 is sub-leader (+10%).', '第 1 位為隊長（技能 +20%），第 2 位為副隊長（+10%）。'],
  makeLeader: ['Set as leader', '設為隊長'],
  makeSub: ['Set as sub-leader', '設為副隊長'],
  remove: ['Remove', '移出'],
  add: ['Add to squad', '加入小隊'],
  full: ['Squad is full', '小隊已滿'],
  other: ['Other version', '另一版本'],
  notOwned: ['Not recruited yet', '尚未招募'],
  find: ['Find in the Recruitment Office', '前往招募處'],
  recruit: ['Recruit more', '招募更多'],
  passive: ['Passive', '被動技能'],
  active: ['Active (leader only)', '主動（只限隊長）'],
  charge: ['Charges after 3 correct answers in a row; once per mission.', '連對 3 題充能；每次任務一次。'],
  skin: ['Event skin', '活動造型'],
  wear: ['Wear', '穿上'],
  unwear: ['Take off', '脫下'],
  all: ['All', '全部'],
  owned: ['{n} owned', '已擁有 {n}'],
  copies: ['Copies: {n}', '持有：{n}']
};

function useText(language) {
  return (key, vars = {}) => TEXT[key][language === 'zh' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

function SquadTab({ squad, language, t, onOpen, onPick, onRecruit }) {
  const lines = bonusLines(squadEffects(squad, []), language);
  const leader = CARDS_BY_ID[squad.squad[0]];
  return (
    <div className="sq-team">
      <div className="sq-decks" role="tablist">
        {Array.from({ length: DECK_COUNT }, (_, i) => (
          <button type="button" role="tab" key={i} aria-selected={squad.active === i} className={squad.active === i ? 'is-on' : ''} onClick={() => selectDeck(i)}>
            {squad.active === i && <em>{t('main')}</em>}
            {String(i + 1).padStart(2, '0')}
          </button>
        ))}
      </div>

      <div className="sq-team-board">
        <div className="sq-row">
          {Array.from({ length: SQUAD_SIZE }, (_, slot) => {
            const id = squad.squad[slot];
            if (!id) {
              return (
                <button type="button" key={`e${slot}`} className="sq-row-slot is-empty" onClick={() => onPick(slot)}>
                  <Plus size={18} />
                </button>
              );
            }
            return (
              <div key={id} className="sq-row-slot">
                <CardFrame card={CARDS_BY_ID[id]} language={language} role={roleOf(squad.squad, id)} size={slot < 2 ? 'md' : 'sm'} onClick={() => onOpen(id)} />
              </div>
            );
          })}
        </div>
        <div className="sq-stage" aria-hidden="true">
          {squad.squad.map(id => <Chibi key={id} character={CARDS_BY_ID[id].character} cardId={id} height={52} />)}
        </div>
        <p className="sq-muted sq-center">{t('leaderNote')}</p>

        <div className="sq-team-foot">
          <div className={`sq-active-box ${leader?.active ? 'is-on' : ''}`}>
            <span className="sq-kicker"><Zap size={11} /> {t('activeSkill')}</span>
            {leader?.active ? (
              <>
                <strong>{pickName(leader.active, language)}</strong>
                <p>{pickName(leader.active.desc, language)}</p>
              </>
            ) : <p className="sq-muted">{t('noActive')}</p>}
          </div>
          <div className="sq-skills">
            <span className="sq-kicker">{t('bonuses')}</span>
            {lines.length ? <ul>{lines.map(line => <li key={line}>{line}</li>)}</ul> : <p className="sq-muted">{t('none')}</p>}
          </div>
          <div className="sq-team-actions">
            <button type="button" className="is-recruit" onClick={onRecruit}><Mail size={14} /> {t('recruit')}</button>
            <button type="button" onClick={autoFill}><Wand2 size={14} /> {t('recommended')}</button>
            <button type="button" className="is-ghost" onClick={clearSquad}>{t('clear')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemberPicker({ slot, squad, language, t, onClose, sfx, onRecruit }) {
  const owned = CARDS.filter(card => squad.owned[card.id]).sort((a, b) => b.stars - a.stars);
  return (
    <Motion.div className="th-overlay sq-sheet-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <Motion.div className="sq-sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 24 }} onClick={event => event.stopPropagation()}>
        <header><strong>{t('pick')}</strong><button type="button" className="th-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button></header>
        {owned.length <= squad.squad.length && <button type="button" className="sq-find" onClick={onRecruit}><Mail size={13} /> {t('noCards')}</button>}
        <div className="sq-pick-grid">
          {owned.map(card => (
            <CardFrame key={card.id} card={card} language={language} size="sm"
              className={squad.squad.includes(card.id) ? 'is-serving' : ''}
              onClick={() => { placeCard(slot, card.id); sfx('tap'); onClose(); }} />
          ))}
        </div>
      </Motion.div>
    </Motion.div>
  );
}

// Card details, laid out like a rhythm game's member screen: full art, then skills.
function CardDetail({ cardId, squad, language, t, onClose, onSwitch, sfx, onRecruit }) {
  const card = CARDS_BY_ID[cardId];
  const person = CHARACTERS[card.character];
  const art = useCardArt(cardId);
  const entry = squad.owned[cardId];
  const slot = squad.squad.indexOf(cardId);
  const serving = slot !== -1;
  const sameFigure = squad.squad.some(id => CARDS_BY_ID[id]?.character === card.character);
  const full = !serving && !sameFigure && squad.squad.length >= SQUAD_SIZE;
  const other = CARDS.find(item => item.character === card.character && item.id !== card.id);
  const skins = SKINS.filter(skin => skin.card === cardId && squad.skins[skin.id]);

  return (
    <Motion.div className="sq-detail" role="dialog" aria-modal="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <Motion.div className={`sq-detail-art ${entry ? '' : 'is-unowned'}`} style={{ backgroundImage: `url(${art})` }}
        initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 0.6 }} />
      <button type="button" className="sq-detail-back" onClick={onClose}><ChevronLeft size={16} /> {t('back')}</button>
      <div className="sq-detail-name">
        <Stars n={card.stars} size={14} />
        <span className="sq-detail-topic" style={{ '--topic': person.color }}>{(TOPIC_LABEL[card.topics[0]] || ['', ''])[language === 'zh' ? 1 : 0]}</span>
        <em>[{pickName(card.title, language)}]</em>
        <strong>{pickName(person, language)}</strong>
        <small>{card.year} · {person.life}</small>
      </div>
      <Chibi character={card.character} cardId={cardId} height={96} className="sq-detail-chibi" />

      <Motion.div className="sq-detail-sheet" initial={{ y: 60 }} animate={{ y: 0 }}>
        <q className="sq-detail-quote">{pickName(card.quote, language)}</q>
        <div className="sq-skillbox">
          <span className="sq-kicker">{t('passive')}</span>
          <strong>{pickName(card.skill, language)}</strong>
          <p>{pickName(card.skill.desc, language)}</p>
        </div>
        {card.active && (
          <div className="sq-skillbox is-active">
            <span className="sq-kicker"><Zap size={11} /> {t('active')}</span>
            <strong>{pickName(card.active, language)}</strong>
            <p>{pickName(card.active.desc, language)}</p>
            <p className="sq-muted">{t('charge')}</p>
          </div>
        )}
        {skins.map(skin => (
          <div key={skin.id} className="sq-skillbox is-skin">
            <span className="sq-kicker">{t('skin')}</span>
            <strong>{pickName(skin, language)}</strong>
            <button type="button" className="sq-switch" onClick={() => { toggleSkin(skin.id); sfx('tap'); }}>
              {squad.equip?.skins?.[cardId] === skin.id ? t('unwear') : t('wear')}
            </button>
          </div>
        ))}
        {entry ? (
          <>
            <p className="sq-muted">{t('copies', { n: entry.copies })}</p>
            <div className="sq-detail-actions">
              {serving ? (
                <>
                  {slot !== 0 && <button type="button" onClick={() => { promote(cardId, 0); sfx('tap'); }}><Crown size={13} /> {t('makeLeader')}</button>}
                  {slot !== 1 && <button type="button" onClick={() => { promote(cardId, 1); sfx('tap'); }}>{t('makeSub')}</button>}
                  <button type="button" className="is-ghost" onClick={() => { removeCard(cardId); sfx('tap'); }}>{t('remove')}</button>
                </>
              ) : (
                <button type="button" disabled={full} onClick={() => { placeCard(sameFigure ? squad.squad.findIndex(id => CARDS_BY_ID[id].character === card.character) : squad.squad.length, cardId); sfx('tap'); }}>
                  {full ? t('full') : t('add')}
                </button>
              )}
            </div>
          </>
        ) : (
          <button type="button" className="sq-find" onClick={onRecruit}><Mail size={13} /> {t('notOwned')} · {t('find')}</button>
        )}
        {other && (
          <button type="button" className="sq-switch" onClick={() => onSwitch(other.id)}>
            <ArrowLeftRight size={14} /> {t('other')}: <Stars n={other.stars} size={10} /> {other.year}
          </button>
        )}
      </Motion.div>
    </Motion.div>
  );
}

function CollectionTab({ squad, language, t, onOpen }) {
  const [stars, setStars] = useState(0);
  const shown = CARDS.filter(card => !stars || card.stars === stars)
    .sort((a, b) => Boolean(squad.owned[b.id]) - Boolean(squad.owned[a.id]) || b.stars - a.stars || a.character.localeCompare(b.character));
  return (
    <div className="sq-collection-wrap">
      <div className="sq-filter">
        {[0, 5, 4, 3].map(n => (
          <button type="button" key={n} className={stars === n ? 'is-on' : ''} onClick={() => setStars(n)}>{n ? `${n}★` : t('all')}</button>
        ))}
        <span className="sq-muted">{t('owned', { n: Object.keys(squad.owned).length })} / {CARDS.length}</span>
      </div>
      <div className="sq-collection">
        {shown.map(card => (
          <CardFrame key={card.id} card={card} language={language} owned={Boolean(squad.owned[card.id])}
            role={roleOf(squad.squad, card.id)} size="sm" className={squad.squad.includes(card.id) ? 'is-serving' : ''} onClick={() => onOpen(card.id)} />
        ))}
      </div>
    </div>
  );
}

export default function SquadPanel({ campaign, onClose, onRecruit }) {
  const { language, sfx } = campaign;
  const t = useText(language);
  const squad = useSquad();
  const [tab, setTab] = useState('squad');
  const [detail, setDetail] = useState(null);
  const [picking, setPicking] = useState(null);

  return (
    <Motion.div className="th-vault pl-panel sq-panel" role="dialog" aria-modal="true" aria-label={t('title')}
      initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03 }}>
      <header className="pl-head">
        <button type="button" className="th-btn th-btn--ghost th-btn--small" onClick={onClose}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <h2><Swords size={18} /> {t('title')}</h2>
        <button type="button" className="sq-head-letters" onClick={onRecruit}><Mail size={14} /> {squad.letters}</button>
      </header>

      <RoomTabs
        label={t('title')}
        active={tab}
        onChange={next => { sfx('tap'); setTab(next); }}
        tabs={[
          { id: 'squad', label: t('squad') },
          { id: 'collection', label: t('collection') }
        ]}
      />

      <div className="pl-body sq-body">
        {tab === 'squad' && <SquadTab squad={squad} language={language} t={t} onOpen={setDetail} onPick={setPicking} onRecruit={onRecruit} />}
        {tab === 'collection' && <CollectionTab squad={squad} language={language} t={t} onOpen={setDetail} />}
      </div>

      <AnimatePresence>
        {picking !== null && <MemberPicker key="pick" slot={picking} squad={squad} language={language} t={t} sfx={sfx} onRecruit={onRecruit} onClose={() => setPicking(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {detail && <CardDetail key={detail} cardId={detail} squad={squad} language={language} t={t} sfx={sfx} onRecruit={onRecruit} onClose={() => setDetail(null)} onSwitch={setDetail} />}
      </AnimatePresence>
    </Motion.div>
  );
}
