import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Award, Check, ChevronLeft, Gem, Info, Mail, Package, Sparkles } from 'lucide-react';
import { RoomTabs } from '../gameControls.jsx';
import { CARDS_BY_ID, CHARACTERS } from '../squad/cards.js';
import { SQUAD_ASSET } from '../squad/config.js';
import { Stars } from '../squad/SquadUI.jsx';
import { pickName } from '../squad/squadHelpers.js';
import useSquad, { armRations, buyWithMerit, equipDecor, recruit, resetSquad, toggleSkin } from '../squad/useSquad.js';
import { BANNERS, DECOR, DECOR_TYPES, ITEMS, MERIT_PRICE, SKINS, prizeName } from './catalog.js';
import { COST, PITY, RATES } from './pool.js';
import { PrizeSwatch } from './Decor.jsx';
import GachaShow from './GachaShow.jsx';
import useUnlimited from '../cheat.js';
import '../squad/squad.css';
import './recruit.css';

const TEXT = {
  title: ['Recruitment Office', '招募處'],
  back: ['Back', '返回'],
  recruit: ['Recruit', '招募'],
  exchange: ['Exchange', '兌換'],
  locker: ['Locker', '儲物櫃'],
  pity: ['Top prize guaranteed in {n}', '{n} 抽內必得頂級獎品'],
  one: ['Recruit ×1', '招募 ×1'],
  ten: ['Recruit ×10', '招募 ×10'],
  guarantee: ['1 guaranteed 4★ or rare item!', '必得 1 個 4★ 或稀有物品！'],
  details: ['Details', '詳情'],
  ratesTitle: ['What can you find?', '可以獲得甚麼？'],
  rates: [
    ['Top prize (5★ figure or event skin)', '頂級獎品（5★ 人物或活動造型）'],
    ['4★ figure', '4★ 人物'],
    ['3★ figure', '3★ 人物'],
    ['Profile decoration (frames, titles, backgrounds, stickers, chibi hats)', '個人檔案裝飾（頭像框、稱號、背景、貼紙、Q 版帽子）'],
    ['Supply item (rations, intelligence report, medical kit)', '補給品（口糧、情報報告、急救包）']
  ],
  rule1: ['On an event banner, half of top prizes are the event skin; event decorations only drop there.', '活動招募中，一半頂級獎品為活動造型；活動裝飾只會在該招募出現。'],
  rule2: ['A top prize is guaranteed within 100 recruits. Each ten-recruit contains a 4★ figure or rare decoration.', '100 抽內必得頂級獎品。每次十連必有 4★ 人物或稀有裝飾。'],
  rule3: ['Duplicates become Merit, which you can exchange for decorations and items.', '重複獎品會轉為功勳，可兌換裝飾及補給品。'],
  rule4: ['Letters are found as random rewards after missions, in supply crates and at check-in milestones.', '招募信會隨機在任務後、補給箱及報到里程碑出現。'],
  limited: ['LIMITED', '限定'],
  merit: ['Merit', '功勳'],
  buy: ['Exchange', '兌換'],
  owned: ['Owned', '已擁有'],
  eventOnly: ['Event only', '只限活動'],
  equip: ['Equip', '使用'],
  equipped: ['Equipped', '使用中'],
  emptyLocker: ['Nothing here yet — recruit to find decorations.', '暫無物品，招募即可獲得裝飾。'],
  items: ['Supply items', '補給品'],
  arm: ['Eat before next mission', '下次任務前食用'],
  armed: ['Ready for next mission', '已準備好'],
  reportUse: ['Use inside a mission (⌕ button)', '在任務中使用（⌕ 按鈕）'],
  medkitUse: ['Use in the Field Hospital', '在野戰醫院使用'],
  skins: ['Event skins', '活動造型'],
  wear: ['Wear', '穿上'],
  unwear: ['Take off', '脫下'],
  reset: ['Reset collection (trial)', '重設收藏（試行）'],
  featured: ['Featured', '主打']
};

function useText(language) {
  return (key, vars = {}) => {
    const value = TEXT[key][language === 'zh' ? 1 : 0];
    return typeof value === 'string' ? value.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : value;
  };
}

function BannerTab({ squad, campaign, t, banner, setBanner, onPull, wallet }) {
  const { language } = campaign;
  const [details, setDetails] = useState(false);
  const current = BANNERS.find(item => item.id === banner) || BANNERS[0];
  const zh = language === 'zh';
  return (
    <div className={`sq-gacha ${current.event ? `is-event is-${current.event}` : ''}`} style={{ '--accent': current.accent }}>
      <div className="sq-gacha-stage">
      <AnimatePresence mode="wait">
        <Motion.div key={current.id} className="sq-gacha-art" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}>
          {current.art.map((id, i) => (
            <span key={id} className={`sq-gacha-figure is-${i} ${current.art.length === 1 ? 'is-solo' : ''}`} style={{ backgroundImage: `url(${SQUAD_ASSET}cards/${id}.webp)` }} />
          ))}
          {current.event === 'xmas' && <span className="rc-snow" aria-hidden="true" />}
          <span className="sq-gacha-glow" />
        </Motion.div>
      </AnimatePresence>

      <nav className="sq-banners" aria-label={t('recruit')}>
        {BANNERS.map(item => (
          <button type="button" key={item.id} className={item.id === current.id ? 'is-on' : ''} style={{ '--accent': item.accent, backgroundImage: `url(${SQUAD_ASSET}cards/${item.art[0]}.webp)` }}
            onClick={() => setBanner(item.id)}>
            {item.event && <i className="rc-limited">{t('limited')}</i>}
            <span>{pickName(item.name, language)}</span>
          </button>
        ))}
      </nav>

      <div className="sq-gacha-title">
        <span className="sq-gacha-tag"><Sparkles size={12} /> {pickName(current.tag, language)}</span>
        <h3>{pickName(current.name, language)}</h3>
        <div className="sq-gacha-featured">
          {current.skin && <span><b className="rc-skin-chip">{t('limited')}</b> {prizeName('skin', current.skin, language)}</span>}
          {current.featured.map(id => (
            <span key={id}><Stars n={CARDS_BY_ID[id].stars} size={10} /> <b>[{pickName(CARDS_BY_ID[id].title, language)}]</b> {pickName(CHARACTERS[CARDS_BY_ID[id].character], language)}</span>
          ))}
          {current.event && (
            <span className="rc-event-decor">
              {DECOR.filter(item => item.event === current.event).map(item => <PrizeSwatch key={item.id} kind="decor" id={item.id} language={language} size={24} />)}
            </span>
          )}
        </div>
      </div>
      </div>

      <div className="sq-gacha-bottom">
        <div className="sq-gacha-meta">
          <span><Mail size={14} /> <strong>{Number.isFinite(wallet.letters) ? wallet.letters : '∞'}</strong></span>
          <span><Gem size={14} /> <strong>{wallet.intel.toLocaleString()}</strong></span>
          <span className="sq-gacha-pity">{t('pity', { n: PITY - squad.pity })}</span>
          <button type="button" className="sq-gacha-details" onClick={() => setDetails(true)}><Info size={12} /> {t('details')}</button>
        </div>
        <div className="sq-pulls">
          <button type="button" className="sq-pull" disabled={wallet.letters < 1} onClick={() => onPull(1, 'letters')}>
            <span>{t('one')}</span><em><Mail size={11} /> 1</em>
          </button>
          <button type="button" className="sq-pull is-ten" disabled={wallet.letters < 10} onClick={() => onPull(10, 'letters')}>
            <i className="sq-pull-flag">{t('guarantee')}</i>
            <span>{t('ten')}</span><em><Mail size={11} /> 10</em>
          </button>
        </div>
        <div className="sq-pulls is-intel">
          <button type="button" className="sq-pull" disabled={wallet.intel < COST.intel} onClick={() => onPull(1, 'intel')}>
            <span>{t('one')}</span><em><Gem size={11} /> {COST.intel}</em>
          </button>
          <button type="button" className="sq-pull is-ten" disabled={wallet.intel < COST.tenIntel} onClick={() => onPull(10, 'intel')}>
            <span>{t('ten')}</span><em><Gem size={11} /> {COST.tenIntel.toLocaleString()}</em>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {details && (
          <Motion.div className="th-overlay th-overlay--center sq-rates-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDetails(false)}>
            <div className="sq-rates" onClick={event => event.stopPropagation()}>
              <h4>{t('ratesTitle')}</h4>
              <ul className="rc-rate-list">
                {Object.values(RATES).map((rate, i) => (
                  <li key={i}><span>{t('rates')[i][zh ? 1 : 0]}</span><strong>{Math.round(rate * 100)}%</strong></li>
                ))}
              </ul>
              <p>{t('rule1')}</p>
              <p>{t('rule2')}</p>
              <p>{t('rule3')}</p>
              <p>{t('rule4')}</p>
              <button type="button" className="sq-reset" onClick={() => { if (window.confirm(t('reset'))) resetSquad(); }}>{t('reset')}</button>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ExchangeTab({ squad, language, t, sfx }) {
  const shop = DECOR.filter(item => !item.event);
  return (
    <div className="rc-shop">
      <div className="rc-wallet"><Award size={16} /> <strong>{squad.merit}</strong> {t('merit')}</div>
      <div className="rc-grid">
        {shop.map(item => {
          const price = item.rare ? MERIT_PRICE.rare : MERIT_PRICE.common;
          const owned = squad.decor[item.id];
          return (
            <div key={item.id} className={`rc-tile ${item.rare ? 'is-rare' : ''}`}>
              <PrizeSwatch kind="decor" id={item.id} language={language} size={48} />
              <strong>{prizeName('decor', item.id, language)}</strong>
              <button type="button" disabled={owned || squad.merit < price} onClick={() => { if (buyWithMerit('decor', item.id)) sfx('crate'); }}>
                {owned ? t('owned') : <><Award size={11} /> {price}</>}
              </button>
            </div>
          );
        })}
        {ITEMS.map(item => (
          <div key={item.id} className="rc-tile is-item">
            <PrizeSwatch kind="item" id={item.id} language={language} size={48} />
            <strong>{pickName(item, language)}</strong>
            <button type="button" disabled={squad.merit < MERIT_PRICE.item} onClick={() => { if (buyWithMerit('item', item.id)) sfx('crate'); }}>
              <Award size={11} /> {MERIT_PRICE.item}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function LockerTab({ squad, language, t, sfx }) {
  const [type, setType] = useState('frame');
  const owned = DECOR.filter(item => item.type === type && squad.decor[item.id]);
  const equipped = id => (type === 'sticker' ? squad.equip.stickers.includes(id) : squad.equip[type] === id);
  const skins = SKINS.filter(skin => squad.skins[skin.id]);
  return (
    <div className="rc-locker">
      <div className="rc-types">
        {DECOR_TYPES.map(item => (
          <button type="button" key={item.id} className={type === item.id ? 'is-on' : ''} onClick={() => setType(item.id)}>{pickName(item, language)}</button>
        ))}
      </div>
      <div className="rc-grid">
        {owned.length === 0 && <p className="sq-muted">{t('emptyLocker')}</p>}
        {owned.map(item => (
          <button type="button" key={item.id} className={`rc-tile is-equip ${equipped(item.id) ? 'is-on' : ''} ${item.rare ? 'is-rare' : ''}`} onClick={() => { equipDecor(item.id); sfx('tap'); }}>
            <PrizeSwatch kind="decor" id={item.id} language={language} size={48} />
            <strong>{prizeName('decor', item.id, language)}</strong>
            <em>{equipped(item.id) ? <><Check size={11} /> {t('equipped')}</> : t('equip')}</em>
          </button>
        ))}
      </div>

      {skins.length > 0 && (
        <>
          <span className="sq-kicker">{t('skins')}</span>
          <div className="rc-grid">
            {skins.map(skin => (
              <button type="button" key={skin.id} className={`rc-tile is-equip is-rare ${squad.equip.skins?.[skin.card] === skin.id ? 'is-on' : ''}`} onClick={() => { toggleSkin(skin.id); sfx('tap'); }}>
                <PrizeSwatch kind="skin" id={skin.id} language={language} size={44} />
                <strong>{pickName(skin, language)}</strong>
                <em>{squad.equip.skins?.[skin.card] === skin.id ? t('unwear') : t('wear')}</em>
              </button>
            ))}
          </div>
        </>
      )}

      <span className="sq-kicker"><Package size={11} /> {t('items')}</span>
      <div className="rc-items">
        {ITEMS.map(item => (
          <div key={item.id} className="rc-item-row">
            <PrizeSwatch kind="item" id={item.id} language={language} size={36} />
            <div>
              <strong>{pickName(item, language)} ×{squad.items[item.id] || 0}</strong>
              <p>{pickName(item.desc, language)}</p>
            </div>
            {item.id === 'rations' ? (
              <button type="button" disabled={squad.armed?.rations || !(squad.items.rations > 0)} onClick={() => { if (armRations()) sfx('order'); }}>
                {squad.armed?.rations ? t('armed') : t('arm')}
              </button>
            ) : <em>{item.id === 'report' ? t('reportUse') : t('medkitUse')}</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RecruitOffice({ campaign, onClose, initialTab = 'recruit' }) {
  const { language, sfx, actions } = campaign;
  const t = useText(language);
  const squad = useSquad();
  const [tab, setTab] = useState(initialTab);
  const [banner, setBanner] = useState(BANNERS[0].id);
  const [show, setShow] = useState(null);
  const unlimited = useUnlimited();
  const wallet = { letters: unlimited ? Infinity : squad.letters, intel: unlimited ? Infinity : campaign.profile.intel };

  const pull = (count, payWith) => {
    const results = recruit(count, payWith, actions.spendIntel, banner);
    if (results) setShow({ results, count, payWith, id: Date.now() });
  };
  const canAgain = show && (show.payWith === 'letters' ? wallet.letters >= show.count : wallet.intel >= (show.count === 10 ? COST.tenIntel : COST.intel));

  return (
    <Motion.div className={`th-vault pl-panel sq-panel rc-panel is-${tab}`} role="dialog" aria-modal="true" aria-label={t('title')}
      initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03 }}>
      <header className="pl-head">
        <button type="button" className="th-btn th-btn--ghost th-btn--small" onClick={onClose}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <h2><Mail size={18} /> {t('title')}</h2>
        <span className="sq-head-letters"><Award size={14} /> {squad.merit}</span>
      </header>
      <RoomTabs
        label={t('title')}
        active={tab}
        onChange={next => { sfx('tap'); setTab(next); }}
        tabs={[
          { id: 'recruit', label: t('recruit'), alert: squad.letters > 0 },
          { id: 'exchange', label: t('exchange') },
          { id: 'locker', label: t('locker') }
        ]}
      />
      <div className="pl-body sq-body">
        {tab === 'recruit' && <BannerTab squad={squad} campaign={campaign} t={t} banner={banner} setBanner={setBanner} onPull={pull} wallet={wallet} />}
        {tab === 'exchange' && <ExchangeTab squad={squad} language={language} t={t} sfx={sfx} />}
        {tab === 'locker' && <LockerTab squad={squad} language={language} t={t} sfx={sfx} />}
      </div>
      <AnimatePresence>
        {show && (
          <GachaShow key={show.id} results={show.results} language={language} sfx={sfx}
            canAgain={canAgain} onClose={() => setShow(null)}
            onAgain={() => { setShow(null); window.setTimeout(() => pull(show.count, show.payWith), 50); }} />
        )}
      </AnimatePresence>
    </Motion.div>
  );
}
