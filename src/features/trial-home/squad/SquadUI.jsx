import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { FileSearch, Star, Zap } from 'lucide-react';
import { CHARACTERS } from './cards.js';
import { TOPIC_LABEL, pickName } from './squadHelpers.js';
import { SQUAD_ASSET } from './config.js';
import useSquad from './useSquad.js';
import useCardArt from './useCardArt.js';
import { ACTIVE_CHARGE } from './skills.js';
import './squad.css';

export function Stars({ n, size = 12 }) {
  return (
    <span className="sq-stars" aria-label={`${n}★`}>
      {Array.from({ length: n }, (_, i) => <Star key={i} size={size} fill="currentColor" strokeWidth={1.5} />)}
    </span>
  );
}

const ROLE = { leader: ['Leader', '隊長'], sub: ['Sub-Leader', '副隊長'] };

// The frame is drawn in CSS so every illustration sits in the same crafted mount.
export function CardFrame({ card, language, owned = true, role = null, size = 'md', onClick, className = '' }) {
  const person = CHARACTERS[card.character];
  const skinArt = useCardArt(card.id);
  const art = card.art || skinArt !== `${SQUAD_ASSET}cards/${card.id}.webp` ? skinArt : null;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`sq-card sq-card--${card.stars} sq-card--${size} ${owned ? '' : 'is-unowned'} ${className}`}
      onClick={onClick}
      aria-label={`${pickName(person, language)} · ${card.stars}★`}
    >
      {art
        ? <span className="sq-card-art" style={{ backgroundImage: `url(${art})` }} />
        : (
          <span className="sq-card-art sq-card-art--pending" style={{ '--figure': person.color }}>
            <span className="sq-card-silhouette" aria-hidden="true" />
            {size !== 'xs' && <span className="sq-card-pending">{language === 'zh' ? '畫像繪製中' : 'Portrait in progress'}</span>}
          </span>
        )}
      <span className="sq-card-sheen" aria-hidden="true" />
      <span className="sq-card-topic" style={{ '--topic': person.color }}>
        {(TOPIC_LABEL[card.topics[0]] || ['', ''])[language === 'zh' ? 1 : 0]}
      </span>
      {role && <span className={`sq-card-role is-${role}`}>{ROLE[role][language === 'zh' ? 1 : 0]}</span>}
      {card.active && size !== 'xs' && <span className="sq-card-active" title={pickName(card.active, language)}><Zap size={size === 'sm' ? 9 : 12} /></span>}
      <span className="sq-card-plate">
        {size !== 'xs' && <strong>{pickName(person, language)}</strong>}
        {(size === 'md' || size === 'lg') && <em>{pickName(card.title, language)} · {card.year}</em>}
        <span className="sq-card-foot">
          <Stars n={card.stars} size={size === 'lg' ? 15 : size === 'md' ? 12 : 8} />
        </span>
      </span>
      {!owned && <span className="sq-card-lock" aria-hidden="true">?</span>}
    </Tag>
  );
}

// Chibis are cut out with their feet on the bottom edge, so align to the bottom
// and size by height; wide poses then never float above the ground line.
// `cardId` lets an equipped event skin (e.g. Christmas Gorbachev) swap the sprite.
export function Chibi({ character, cardId = null, height = 40, className = '', hat = true }) {
  const squad = useSquad();
  const skin = cardId ? squad.equip?.skins?.[cardId] : null;
  const wornHat = hat && !skin ? squad.equip?.hat : null;
  if (!skin && !CHARACTERS[character]?.chibi) {
    return (
      <span className={`sq-chibi-wrap ${className}`} style={{ height }}>
        <span className="sq-chibi-stand" style={{ height, width: height * 0.62, '--figure': CHARACTERS[character]?.color || '#555' }} aria-hidden="true" />
        {wornHat && <span className={`sq-hat sq-hat--${wornHat}`} aria-hidden="true" />}
      </span>
    );
  }
  return (
    <span className={`sq-chibi-wrap ${className}`} style={{ height }}>
      <img className="sq-chibi" src={`${SQUAD_ASSET}chibi/${skin || character}.webp`} alt="" style={{ height }} draggable="false" />
      {wornHat && <span className={`sq-hat sq-hat--${wornHat}`} aria-hidden="true" />}
    </span>
  );
}

const SKILL_SHOUT = {
  strike: ['Option crossed out!', '刪去一個選項！'],
  comboGuard: ['Combo saved!', '連擊保住了！'],
  comboXp: ['Combo bonus XP!', '連擊額外經驗！'],
  streakXp: ['Streak bonus XP!', '連對額外經驗！'],
  glasnost: ['+15 XP!', '+15 經驗！'],
  active: ['Skill activated!', '技能發動！']
};

// The squad standing in the mission top bar; a member hops when its skill fires.
// The leader's active skill and the Intelligence Report item sit beside it.
export function SquadBar({ squad, language }) {
  if (!squad) return null;
  const zh = language === 'zh';
  const charge = Math.min(ACTIVE_CHARGE, squad.tracker.charge);
  return (
    <div className="sq-bar" aria-label={zh ? '出戰小隊' : 'Your squad'}>
      <span className="sq-bar-ground" aria-hidden="true" />
      {squad.members.map(member => {
        const active = squad.firing?.id === member.id;
        return (
          <span key={member.id} className={`sq-bar-member sq-bar-member--${member.card.stars} ${member.role ? `is-${member.role}` : ''}`}>
            <Motion.span
              className="sq-bar-figure"
              animate={active ? { y: [0, -12, 0, -5, 0], rotate: [0, -6, 6, 0] } : { y: 0 }}
              transition={{ duration: 0.7 }}
              key={active ? squad.firing.at : 'idle'}
            >
              <Chibi character={member.card.character} cardId={member.id} height={38} />
            </Motion.span>
            <AnimatePresence>
              {active && (
                <span className="sq-bar-shout-anchor">
                  <Motion.span className="sq-bar-shout" initial={{ opacity: 0, y: 6, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>
                    {(SKILL_SHOUT[squad.firing.kind] || ['Skill!', '技能！'])[zh ? 1 : 0]}
                  </Motion.span>
                </span>
              )}
            </AnimatePresence>
          </span>
        );
      })}
      {squad.tracker.combo >= 2 && <span className="sq-bar-combo">COMBO ×{squad.tracker.combo}</span>}

      <span className="sq-bar-tools">
        {squad.active && (
          <button
            type="button"
            className={`sq-skill-btn ${squad.ready ? 'is-ready' : ''} ${squad.usable ? 'is-usable' : ''} ${squad.tracker.activeUsed ? 'is-spent' : ''}`}
            disabled={!squad.usable}
            onClick={squad.fireActive}
            aria-label={`${pickName(squad.active, language)}: ${pickName(squad.active.desc, language)}`}
            title={pickName(squad.active.desc, language)}
          >
            <span className="sq-skill-ring" style={{ '--charge': squad.tracker.activeUsed ? 0 : charge / ACTIVE_CHARGE }} />
            <Zap size={16} />
            <em>{squad.tracker.activeUsed ? (zh ? '已用' : 'Used') : squad.ready ? pickName(squad.active, language) : `${charge}/${ACTIVE_CHARGE}`}</em>
          </button>
        )}
        {squad.reports > 0 && (
          <button type="button" className="sq-report-btn" disabled={!squad.reportUsable} onClick={squad.useReport}
            title={zh ? '情報報告：獲得提示' : 'Intelligence Report: get a hint'}>
            <FileSearch size={15} /><em>×{squad.reports}</em>
          </button>
        )}
      </span>
    </div>
  );
}

// Full-width flash when the leader fires an active skill, like a rhythm-game cut-in.
export function SkillCutIn({ cutIn, language }) {
  return (
    <AnimatePresence>
      {cutIn && (
        <Motion.div key={cutIn.at} className="sq-cutin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <Motion.div className="sq-cutin-band" initial={{ x: '-120%', skewX: -12 }} animate={{ x: '0%', skewX: -12 }} exit={{ x: '120%' }} transition={{ type: 'spring', damping: 20 }}>
            <CutInArt cardId={cutIn.cardId} />
            <span className="sq-cutin-text">
              <em>{language === 'zh' ? '隊長技能' : 'Leader skill'}</em>
              <strong>{pickName(cutIn, language)}</strong>
            </span>
          </Motion.div>
        </Motion.div>
      )}
    </AnimatePresence>
  );
}

function CutInArt({ cardId }) {
  const art = useCardArt(cardId);
  return <span className="sq-cutin-art" style={{ backgroundImage: `url(${art})` }} />;
}

// Shown when a mission starts: the squad marches in, the leader's card cuts in.
export function DeployIntro({ squad, language, onDone }) {
  const zh = language === 'zh';
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const id = window.setTimeout(() => done.current(), 2800);
    return () => window.clearTimeout(id);
  }, []);
  const leader = squad.members[0];
  const lines = squad.bonusLines;

  return (
    <Motion.div className="sq-deploy" role="dialog" aria-label={zh ? '小隊出擊' : 'Squad deployed'}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onDone}>
      <div className="sq-deploy-bg" style={{ backgroundImage: `url(${SQUAD_ASSET}recruit-hall.webp)` }} />
      {leader && (
        <Motion.div className="sq-deploy-cut" initial={{ x: '-110%', skewX: -8 }} animate={{ x: '0%', skewX: -8 }} transition={{ type: 'spring', damping: 18, delay: 0.1 }}>
          <CutInArt cardId={leader.id} />
          <span className="sq-deploy-cut-text">
            <em>{squad.active ? (zh ? '隊長主動技能' : 'Leader active skill') : (zh ? '隊長技能' : 'Leader skill')}</em>
            <strong>{pickName(squad.active || leader.card.skill, language)}</strong>
          </span>
        </Motion.div>
      )}
      <Motion.p className="sq-deploy-title" initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35 }}>
        {zh ? '小隊出擊！' : 'SQUAD DEPLOYED'}
      </Motion.p>
      <div className="sq-deploy-line">
        {squad.members.map((member, index) => (
          <Motion.span key={member.id} className="sq-deploy-member" initial={{ x: -260, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.5 + index * 0.12, type: 'spring', damping: 14 }}>
            <Motion.span animate={{ y: [0, -6, 0] }} transition={{ delay: 1.2 + index * 0.08, duration: 0.4 }}>
              <Chibi character={member.card.character} cardId={member.id} height={74} />
            </Motion.span>
          </Motion.span>
        ))}
      </div>
      <Motion.div className="sq-deploy-info" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1 }}>
        {squad.active && <span className="sq-deploy-power"><Zap size={14} /> {zh ? `連對 ${ACTIVE_CHARGE} 題即可發動` : `Charges after ${ACTIVE_CHARGE} correct answers`}</span>}
        {lines.length > 0 && <ul>{lines.map(line => <li key={line}>{line}</li>)}</ul>}
        <em>{zh ? '點擊繼續' : 'Tap to continue'}</em>
      </Motion.div>
    </Motion.div>
  );
}

const FIRED_TEXT = {
  strike: ['crossed out a wrong option', '刪去了一個錯誤選項'],
  comboGuard: ['saved your combo', '保住了你的連擊'],
  comboXp: ['added combo XP', '加了連擊經驗'],
  streakXp: ['added streak XP', '加了連對經驗'],
  glasnost: ['+15 XP for a correct answer', '答對額外 +15 經驗'],
  active: ['used the leader skill', '發動了隊長技能']
};

// Reminder on the question card: what the squad does for this question,
// a big button when the leader's active skill can be used, and a flash when a skill fires.
export function SkillPanel({ squad, language }) {
  if (!squad || !squad.members.length) return null;
  const zh = language === 'zh';
  const firingCard = squad.firing ? squad.members.find(member => member.id === squad.firing.id)?.card : null;
  return (
    <div className="sq-skillpanel">
      {squad.usable && (
        <Motion.button
          type="button"
          className="sq-skill-cta"
          onClick={squad.fireActive}
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: [1, 1.03, 1], opacity: 1 }}
          transition={{ scale: { repeat: Infinity, duration: 1.4 }, opacity: { duration: 0.2 } }}
        >
          <Zap size={16} />
          <span>
            <strong>{zh ? '隊長技能已就緒' : 'Leader skill ready'} · {pickName(squad.active, language)}</strong>
            <em>{pickName(squad.active.desc, language)}</em>
          </span>
        </Motion.button>
      )}
      {!squad.usable && squad.active && !squad.tracker.activeUsed && (
        <p className="sq-skill-charge">
          <Zap size={12} /> {pickName(squad.active, language)} · {squad.ready
            ? (zh ? '已就緒，可在合適題目使用' : 'ready — usable on a suitable question')
            : (zh ? `再連對 ${Math.max(0, ACTIVE_CHARGE - squad.tracker.charge)} 題即可發動` : `${Math.max(0, ACTIVE_CHARGE - squad.tracker.charge)} more correct to charge`)}
        </p>
      )}
      <AnimatePresence>
        {firingCard && (
          <Motion.p key={squad.firing.at} className="sq-skill-fired" initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            <Chibi character={firingCard.character} cardId={firingCard.id} height={22} hat={false} />
            <strong>{pickName(CHARACTERS[firingCard.character], language)}</strong> {(FIRED_TEXT[squad.firing.kind] || FIRED_TEXT.active)[zh ? 1 : 0]}
          </Motion.p>
        )}
      </AnimatePresence>
      {squad.questionSkills.length > 0 && (
        <ul className="sq-skill-list">
          {squad.questionSkills.map(item => (
            <li key={item.id}>
              <Chibi character={item.card.character} cardId={item.id} height={18} hat={false} />
              <b>{pickName(item.name, language)}</b> <span>{item.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
