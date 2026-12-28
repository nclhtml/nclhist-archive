import React from 'react';
import { Crown, Zap } from 'lucide-react';
import { CARDS_BY_ID, CHARACTERS } from './cards.js';
import { Chibi } from './SquadUI.jsx';
import { leaderActive, squadEffects } from './skills.js';
import { bonusLines, pickName } from './squadHelpers.js';
import useSquad, { DECK_COUNT, selectDeck } from './useSquad.js';
import './squad.css';

// Shown in the mission dossier so players confirm which squad goes to the front.
export default function SquadConfirm({ topics, language, onEdit }) {
  const squad = useSquad();
  const zh = language === 'zh';
  const members = squad.squad.map(id => CARDS_BY_ID[id]).filter(Boolean);
  const leader = members[0];
  const active = leaderActive(squad.squad);
  const bonuses = bonusLines(squadEffects(squad, topics), language);

  return (
    <section className="sq-confirm" aria-label={zh ? '出擊小隊' : 'Deploying squad'}>
      <header>
        <strong>{zh ? '出擊小隊' : 'Deploying squad'}</strong>
        <span className="sq-confirm-decks" role="tablist">
          {Array.from({ length: DECK_COUNT }, (_, index) => (
            <button
              type="button"
              key={index}
              role="tab"
              aria-selected={squad.active === index}
              className={squad.active === index ? 'is-on' : ''}
              onClick={() => selectDeck(index)}
            >
              {String(index + 1).padStart(2, '0')}
            </button>
          ))}
        </span>
      </header>

      {members.length ? (
        <>
          <div className="sq-confirm-line">
            {members.map((card, index) => (
              <span key={card.id} className={`sq-confirm-member ${index === 0 ? 'is-leader' : ''}`}>
                {index === 0 && <Crown size={11} className="sq-confirm-crown" />}
                <Chibi character={card.character} cardId={card.id} height={index === 0 ? 50 : 40} />
              </span>
            ))}
          </div>
          <p className="sq-confirm-leader">
            {pickName(CHARACTERS[leader.character], language)} · {pickName(leader.skill, language)}
            {active && <em><Zap size={11} /> {pickName(active, language)}</em>}
          </p>
          {bonuses.length > 0 && <p className="sq-confirm-bonus">{bonuses.join(' · ')}</p>}
        </>
      ) : (
        <p className="sq-confirm-empty">{zh ? '此小隊沒有成員，將獨自出擊。' : 'This squad is empty — you will deploy alone.'}</p>
      )}
      {onEdit && <button type="button" className="sq-confirm-edit" onClick={onEdit}>{zh ? '編排小隊' : 'Edit squad'}</button>}
    </section>
  );
}
