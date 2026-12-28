import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { ChevronDown, ChevronUp, DoorOpen, Gift, Target, Trophy } from 'lucide-react';
import Medal from './Medal.jsx';
import { ProgressRing } from './HallOfHonour.jsx';
import { CampaignOverlays, PlayerHud } from './CampaignUI.jsx';
import { FEATURES } from './i18n.js';
import { ASSET } from './useCampaign.js';
import { HOTSPOT_ORDER, ROOM_OBJECTS, SCENES, fitScene } from './warRoomScene.js';
import { describeOrder, formatCountdown } from './weeklyOrders.js';
import { SQUAD_ENABLED } from './squad/config.js';

const DUST = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  top: (i * 53) % 90,
  size: 2 + (i % 3),
  duration: 9 + (i % 5) * 2,
  delay: -(i * 1.3)
}));

function useElementSize(ref) {
  // Start from the window size so the first frame already shows the room
  // (an empty first frame made the room flash when returning to it).
  const [size, setSize] = useState(initialViewport);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function initialViewport() {
  if (typeof window === 'undefined') return { width: 0, height: 0 };
  const width = window.innerWidth;
  // The trial tab bar takes the bottom 58px (see .th-tabbar in war-room.css).
  const height = window.innerHeight - (SQUAD_ENABLED ? 58 : 0);
  // Matches the portrait offset of .wr-viewport in war-room.css.
  return { width, height: height > width ? height - 62 : height };
}

function canHover() {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
}

function OrdersTracker({ campaign, collapsed, onToggle }) {
  const { tr, language, orders, week, ordersDone, crateReady, weekInfo, simulatedNow, openPanel } = campaign;
  const total = campaign.questBoard.total;
  const assigned = campaign.assigned || [];
  const urgent = assigned.filter(order => order.urgent).length;

  return (
    <aside className={`wr-tracker ${collapsed ? 'is-collapsed' : ''} ${crateReady ? 'has-crate' : ''} ${urgent ? 'has-urgent' : ''}`} aria-label={tr('weeklyOrders')}>
      <button
        type="button"
        className="wr-tracker-head"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? tr('showTracker') : tr('hideTracker')}
      >
        <ProgressRing ratio={total ? ordersDone / total : 1} size={40} label={`${ordersDone}/${total}`} />
        <span className="wr-tracker-title">
          <strong>{tr('weeklyOrders')}</strong>
          <em>{tr('resetsIn', { time: formatCountdown(weekInfo.end - simulatedNow, language) })}</em>
        </span>
        {urgent > 0 && <span className="wr-urgent-badge">{urgent}</span>}
        {(crateReady || orders.length > 0) && !urgent && <span className="wr-dot" aria-hidden="true" />}
        {collapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
      </button>

      <AnimatePresence initial={false}>
        {!collapsed && (
          <Motion.div
            className="wr-tracker-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            {assigned.length > 0 && (
              <ul className="wr-urgent-list">
                {assigned.map(order => (
                  <li key={order.id} className={order.urgent ? 'is-urgent' : ''}>
                    <span className="wr-urgent-tag">{order.urgent ? tr('urgentStamp') : tr('assignedStamp')}</span>
                    <button type="button" className="wr-order-text wr-urgent-link" onClick={() => campaign.deployAssigned(order)}>
                      {order.title}
                    </button>
                    <span className="wr-order-count">{order.done}/{order.target}</span>
                  </li>
                ))}
              </ul>
            )}
            <ul>
              {orders.map(order => {
                const progress = Math.min(week.progress[order.id] || 0, order.target);
                const done = progress >= order.target;
                return (
                  <li key={order.id} className={done ? 'is-done' : ''}>
                    <span className="wr-check" aria-hidden="true">{done ? '✓' : ''}</span>
                    <span className="wr-order-text">{describeOrder(order, language)}</span>
                    <span className="wr-order-count">{progress}/{order.target}</span>
                  </li>
                );
              })}
            </ul>
            <p className="wr-quest-note">
              {campaign.questBoard.exhausted ? tr('questsExhausted') : tr('questRefills', { n: campaign.questBoard.refillsLeft })}
            </p>
            <button type="button" className={`th-btn th-btn--small ${crateReady ? 'th-btn--gold' : ''}`} onClick={() => openPanel('orders')}>
              {crateReady ? <><Gift size={14} /> {tr('claimCrate')}</> : tr('openOrders')}
            </button>
          </Motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}

export default function WarRoomHome({ campaign, topControls }) {
  const {
    tr, pick, language, profile, orders, ordersDone, crateReady, earnedCount, totalMedals,
    goToFeature, setPanel, sfx
  } = campaign;

  const rootRef = useRef(null);
  const location = useLocation();
  // Arriving from the sign-in doors: open out of the same darkness instead of cutting in.
  const [intro] = useState(() => Boolean(location.state?.intro));
  const lastPointer = useRef(null);
  const viewportRef = useRef(null);
  const viewport = useElementSize(viewportRef);
  const tall = viewport.height > viewport.width;
  const scene = tall ? SCENES.tall : SCENES.wide;
  const stage = fitScene(viewport.width, viewport.height, scene.aspect);
  // Keep markers inside the part of the picture that is actually on screen
  // (the scene is wider than a narrow phone, so its edges are cropped).
  const visibleFrom = stage.width > viewport.width ? ((stage.width - viewport.width) / 2 / stage.width) * 100 : 0;
  const markerMargin = stage.width ? (30 / stage.width) * 100 : 0;
  // On phones the round buttons run down the left edge, so keep markers clear of them.
  const leftMargin = stage.width ? ((tall ? 70 : 30) / stage.width) * 100 : 0;
  const clampX = x => Math.min(100 - visibleFrom - markerMargin, Math.max(visibleFrom + leftMargin, x));

  const [hoverable] = useState(canHover);
  const [active, setActive] = useState(null);
  const [entering, setEntering] = useState(null);
  const [trackerCollapsed, setTrackerCollapsed] = useState(
    () => window.innerHeight > window.innerWidth || window.innerHeight < 700
  );

  useEffect(() => {
    if (!active) return undefined;
    const onKey = event => {
      if (event.key === 'Escape') setActive(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const spot = scene.hotspots[active || entering] || null;

  const badgeFor = id => {
    if (id === 'knowledge') return { text: `${ordersDone}/${campaign.questBoard.total}` };
    if (id === 'orders') {
      const urgent = (campaign.assigned || []).filter(order => order.urgent).length;
      if (urgent) return { text: tr('urgentCount', { n: urgent }), hot: true };
      return crateReady ? { text: '🎁', hot: true } : orders.length > 0 ? { text: '!', hot: true } : null;
    }
    if (id === 'honour') {
      const waiting = campaign.unclaimed?.length || 0;
      return waiting ? { text: `🎁 ${waiting}`, hot: true } : { text: `${earnedCount}/${totalMedals}` };
    }
    return profile.stats.visited[id] ? null : { text: tr('newBadge'), hot: true };
  };

  const featureName = id => (id === 'orders' ? tr('weeklyOrders') : pick(FEATURES.find(item => item.id === id)));

  const enter = id => {
    if (entering) return;
    setEntering(id);
    if (id === 'orders') {
      sfx('open');
      window.setTimeout(() => {
        setPanel('orders');
        setEntering(null);
        setActive(null);
      }, 650);
      return;
    }
    goToFeature(FEATURES.find(item => item.id === id), {
      minDelay: 750,
      onArrive: () => {
        window.setTimeout(() => {
          setEntering(null);
          setActive(null);
        }, 150);
      }
    });
  };

  const onHotspotClick = (id, pointerType) => {
    if (pointerType === 'mouse' || active === id) {
      enter(id);
    } else {
      sfx('tap');
      setActive(id);
    }
  };

  const onPointerMove = event => {
    if (!hoverable || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    rootRef.current.style.setProperty('--px', ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3));
    rootRef.current.style.setProperty('--py', ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3));
  };

  const info = active ? ROOM_OBJECTS[active] : null;

  return (
    <div
      ref={rootRef}
      className={`th-root wr-root ${tall ? 'is-tall' : 'is-wide'} ${entering ? 'is-entering' : ''} ${intro ? 'is-intro' : ''}`}
      onPointerMove={onPointerMove}
    >
      <div className="wr-blur" style={{ backgroundImage: `url(${ASSET}${scene.src})` }} aria-hidden="true" />

      <div
        ref={viewportRef}
        className="wr-viewport"
        onClick={event => {
          if (event.target === event.currentTarget || event.target.classList.contains('wr-art')) setActive(null);
        }}
      >
        {stage.width > 0 && (
          <div
            className="wr-stage"
            style={{
              width: stage.width,
              height: stage.height,
              transformOrigin: spot ? `${spot.x}% ${spot.y}%` : '50% 50%',
              '--zoom': entering ? 2.4 : 1
            }}
          >
            <img className="wr-art" src={`${ASSET}${scene.src}`} alt="" draggable="false" decoding="sync" fetchPriority="high" />

            {scene.lamps.map(lamp => (
              <span
                key={`${lamp.x}-${lamp.y}`}
                className="wr-lamp"
                style={{ left: `${lamp.x}%`, top: `${lamp.y}%`, width: `${lamp.r * 2}%`, '--lamp': lamp.color }}
                aria-hidden="true"
              />
            ))}

            <span
              className="wr-radar"
              style={{ left: `${scene.radar.x}%`, top: `${scene.radar.y}%`, width: `${scene.radar.r * 2}%` }}
              aria-hidden="true"
            />

            <div className="wr-dust" aria-hidden="true">
              {DUST.map((dust, i) => (
                <span
                  key={i}
                  style={{
                    left: `${dust.left}%`,
                    top: `${dust.top}%`,
                    width: dust.size,
                    height: dust.size,
                    animationDuration: `${dust.duration}s`,
                    animationDelay: `${dust.delay}s`
                  }}
                />
              ))}
            </div>

            <div
              className={`wr-spotlight ${spot ? 'is-on' : ''}`}
              style={spot ? { '--sx': `${spot.x}%`, '--sy': `${spot.y}%`, '--sr': `${spot.r * stage.width / 100}px` } : undefined}
              aria-hidden="true"
            />

            {HOTSPOT_ORDER.map((id, index) => {
              const hotspot = scene.hotspots[id];
              const object = ROOM_OBJECTS[id];
              const badge = badgeFor(id);
              const isActive = active === id;
              return (
                <button
                  type="button"
                  key={id}
                  className={`wr-hotspot wr-hotspot--${hotspot.side} ${isActive ? 'is-active' : ''} ${active && !isActive ? 'is-dimmed' : ''}`}
                  style={{ left: `${clampX(hotspot.x)}%`, top: `${hotspot.y}%`, '--delay': `${index * 0.35}s` }}
                  onPointerDown={event => {
                    lastPointer.current = event.pointerType;
                  }}
                  onClick={event => {
                    event.stopPropagation();
                    // Keyboard activation has no pointerdown, so it enters directly like a mouse click.
                    const pointerType = lastPointer.current || 'mouse';
                    lastPointer.current = null;
                    onHotspotClick(id, pointerType);
                  }}
                  onPointerEnter={event => {
                    if (event.pointerType !== 'mouse') return;
                    sfx('tap');
                    setActive(id);
                  }}
                  onPointerLeave={event => {
                    if (event.pointerType !== 'mouse') return;
                    setActive(current => (current === id ? null : current));
                  }}
                  onFocus={event => {
                    if (event.currentTarget.matches(':focus-visible')) setActive(id);
                  }}
                  aria-label={`${featureName(id)} — ${pick(object)}`}
                >
                  <span className="wr-marker" aria-hidden="true" />
                  <span className="wr-tag">
                    <span className="wr-tag-pin" aria-hidden="true" />
                    <span className="wr-tag-object">{pick(object)}</span>
                    <span className="wr-tag-name">{featureName(id)}</span>
                    {badge && <span className={`wr-tag-badge ${badge.hot ? 'is-hot' : ''}`}>{badge.text}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="wr-fade" aria-hidden="true" />
      {intro && <div className="wr-intro-veil" aria-hidden="true" />}

      <div className="wr-hud-top">
        <div className="wr-player-col">
          <PlayerHud campaign={campaign} compact showLanguage className="wr-player" />
          {topControls}
        </div>
        <OrdersTracker
          campaign={campaign}
          collapsed={trackerCollapsed}
          onToggle={() => {
            sfx('tap');
            setTrackerCollapsed(value => !value);
          }}
        />
      </div>

      <div className="wr-hud-bottom">
        <span className="wr-goal" aria-hidden="true" />

        <AnimatePresence mode="wait">
          {info ? (
            <Motion.div
              key={active}
              className="wr-info"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18 }}
            >
              <div className="wr-info-text">
                <p className="th-kicker">{pick(info)}</p>
                <h2>{featureName(active)}</h2>
                <p>{language === 'zh' ? info.descZh : info.descEn}</p>
              </div>
              <button type="button" className="th-btn th-btn--gold" onClick={() => enter(active)}>
                <DoorOpen size={18} /> {tr('enter')}
              </button>
            </Motion.div>
          ) : (
            <Motion.p
              key="hint"
              className="wr-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {hoverable ? tr('roomHintHover') : tr('roomHintTouch')}
            </Motion.p>
          )}
        </AnimatePresence>

        <span className="wr-honour-slot" aria-hidden="true" />
      </div>

      <CampaignOverlays campaign={campaign} />
    </div>
  );
}
