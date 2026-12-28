import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { FastForward, Mail, RotateCcw } from 'lucide-react';
import { CARDS_BY_ID, CHARACTERS } from '../squad/cards.js';
import { SQUAD_ASSET } from '../squad/config.js';
import { CardFrame, Stars } from '../squad/SquadUI.jsx';
import { pickName } from '../squad/squadHelpers.js';
import { SKINS_BY_ID, prizeName } from './catalog.js';
import { PrizeSwatch } from './Decor.jsx';

const TEXT = {
  tap: ['Tap to open the dispatch', '點擊拆開急件'],
  skip: ['Skip', '略過'],
  next: ['Tap to continue', '點擊繼續'],
  newCard: ['NEW', '新'],
  dup: ['+{n} Merit', '功勳 +{n}'],
  again: ['Recruit again', '再次招募'],
  done: ['Done', '完成'],
  joined: ['has joined your forces!', '加入了你的部隊！'],
  skin: ['LIMITED EVENT SKIN', '限定活動造型'],
  decor: ['Decoration', '裝飾'],
  rareDecor: ['Rare decoration', '稀有裝飾'],
  item: ['Supply item', '補給品']
};

const SEAL = { 3: 'bronze', 4: 'gold', 5: 'prism' };

function PrizeTile({ result, language, size }) {
  if (result.kind === 'card') return <CardFrame card={CARDS_BY_ID[result.id]} language={language} size={size} />;
  return (
    <span className={`rc-prize rc-prize--${result.kind} ${result.stars >= 4 ? 'is-rare' : ''} rc-prize--${size}`}>
      <PrizeSwatch kind={result.kind} id={result.id} language={language} size={size === 'lg' ? 120 : 44} />
      <strong>{prizeName(result.kind, result.id, language)}</strong>
    </span>
  );
}

// Rhythm-game style recruitment: a sealed dispatch drops into the spotlight,
// its seal hints the best prize inside, then each prize is revealed in turn.
export default function GachaShow({ results, language, sfx, onClose, onAgain, canAgain, background }) {
  const zh = language === 'zh';
  const t = (key, vars = {}) => TEXT[key][zh ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const best = Math.max(...results.map(item => item.stars));
  const [phase, setPhase] = useState('drop');
  const [index, setIndex] = useState(0);

  const open = () => {
    if (phase !== 'drop') return;
    sfx(best === 5 ? 'levelUp' : 'stamp');
    setPhase('flash');
    window.setTimeout(() => setPhase('reveal'), best === 5 ? 1100 : 700);
  };

  const advance = () => {
    if (phase !== 'reveal') return;
    if (index + 1 >= results.length) {
      setPhase('summary');
      return;
    }
    const next = results[index + 1];
    sfx(next.stars === 5 ? 'levelUp' : next.stars === 4 ? 'medal' : 'tap');
    setIndex(index + 1);
  };

  const current = results[index];
  const splash = current && current.stars === 5;
  const splashArt = current?.kind === 'skin' ? current.id : current?.id;
  const card = current?.kind === 'card' ? CARDS_BY_ID[current.id] : current?.kind === 'skin' ? CARDS_BY_ID[SKINS_BY_ID[current.id]?.card] : null;

  return (
    <Motion.div className={`sq-show is-${phase}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="sq-show-bg" style={{ backgroundImage: `url(${background || `${SQUAD_ASSET}recruit-hall.webp`})` }} />
      {phase !== 'summary' && (
        <button type="button" className="sq-show-skip" onClick={() => setPhase('summary')}>
          <FastForward size={14} /> {t('skip')}
        </button>
      )}

      {phase === 'drop' && (
        <button type="button" className="sq-show-stage" onClick={open}>
          <span className="sq-show-beam" />
          <Motion.span
            className={`sq-dispatch sq-dispatch--${SEAL[best]}`}
            initial={{ y: -500, rotate: -20 }}
            animate={{ y: 0, rotate: [-20, 8, -4, 0] }}
            transition={{ type: 'spring', damping: 11, stiffness: 120 }}
          >
            <span className="sq-dispatch-flap" />
            <span className="sq-dispatch-seal"><Mail size={22} /></span>
            <span className="sq-dispatch-count">×{results.length}</span>
          </Motion.span>
          <Motion.span className="sq-show-hint" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.4 }}>{t('tap')}</Motion.span>
        </button>
      )}

      {phase === 'flash' && <div className={`sq-flash sq-flash--${SEAL[best]}`} />}

      {phase === 'reveal' && current && (
        <button type="button" className="sq-show-stage" onClick={advance}>
          <AnimatePresence mode="wait">
            <Motion.span key={index} className={`sq-reveal-big is-${current.stars}`}
              initial={{ scale: 0.3, rotateY: 180, opacity: 0 }} animate={{ scale: 1, rotateY: 0, opacity: 1 }} exit={{ x: -300, opacity: 0 }}
              transition={{ type: 'spring', damping: 15 }}>
              {current.stars >= 4 && <span className="sq-rays" aria-hidden="true" />}
              {splash && card ? (
                <span className="sq-splash" style={{ backgroundImage: `url(${SQUAD_ASSET}cards/${splashArt}.webp)` }}>
                  <span className="sq-splash-text">
                    {current.kind === 'skin' ? <span className="sq-skin-tag">{t('skin')}</span> : <Stars n={5} size={18} />}
                    <strong>{current.kind === 'skin' ? prizeName('skin', current.id, language) : pickName(CHARACTERS[card.character], language)}</strong>
                    <em>{pickName(card.title, language)}</em>
                    <q>{pickName(card.quote, language)}</q>
                  </span>
                </span>
              ) : (
                <>
                  {current.kind !== 'card' && <span className="sq-kind-label">{current.kind === 'item' ? t('item') : current.stars >= 4 ? t('rareDecor') : t('decor')}</span>}
                  <PrizeTile result={current} language={language} size="lg" />
                </>
              )}
              {(current.kind !== 'item') && (
                <span className={`sq-tag is-big ${current.duplicate ? 'is-dup' : 'is-new'}`}>
                  {current.duplicate ? t('dup', { n: current.merit }) : t('newCard')}
                </span>
              )}
              {current.kind === 'card' && !current.duplicate && <span className="sq-joined">{pickName(CHARACTERS[card.character], language)} {t('joined')}</span>}
            </Motion.span>
          </AnimatePresence>
          <span className="sq-show-count">{index + 1} / {results.length}</span>
          <span className="sq-show-hint">{t('next')}</span>
        </button>
      )}

      {phase === 'summary' && (
        <div className="sq-summary">
          <div className={`sq-summary-grid ${results.length === 1 ? 'is-single' : ''}`}>
            {results.map((result, i) => (
              <Motion.span key={i} className={`sq-summary-item is-${result.stars}`} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.05 }}>
                {result.kind === 'skin'
                  ? <span className="rc-prize rc-prize--skin is-rare rc-prize--sm"><PrizeSwatch kind="skin" id={result.id} language={language} size={44} /></span>
                  : <PrizeTile result={result} language={language} size="sm" />}
                {result.kind !== 'item' && (
                  <span className={`sq-tag ${result.duplicate ? 'is-dup' : 'is-new'}`}>
                    {result.duplicate ? t('dup', { n: result.merit }) : t('newCard')}
                  </span>
                )}
              </Motion.span>
            ))}
          </div>
          <div className="sq-summary-actions">
            <button type="button" onClick={onClose}>{t('done')}</button>
            {canAgain && <button type="button" className="is-primary" onClick={onAgain}><RotateCcw size={14} /> {t('again')}</button>}
          </div>
        </div>
      )}
    </Motion.div>
  );
}
