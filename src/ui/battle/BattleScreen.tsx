import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ClipboardList, X } from 'lucide-react';
import { getZoCStatus, isTargetInFiringLine } from '../../game/engine';
import { onlyHuman, SIDES, viewerSide, viewRotation } from '../../game/match';
import { computeReach, costTo } from '../../game/reach';
import { Side, Tile } from '../../game/types';
import { BattleStatus } from '../BattleStatus';
import { DispatchBubble } from '../DispatchBubble';
import { cn } from '../theme';
import { TurnBanner } from '../TurnBanner';
import { startsCompact, useCompact } from '../useCompact';
import { useStored } from '../usePreferences';
import { CommandBar } from './CommandBar';
import { FlatMap } from './FlatMap';
import { CompactHeader, Header, ViewMode } from './Header';
import { HudPanel } from './HudPanel';
import { IntelPanel } from './IntelPanel';
import { exportLogs } from './exports';
import { RunningBattle } from './useBattle';

// The 3D battlefield (three.js) is code-split so the 2D view stays light.
const BattlefieldView = lazy(() => import('../../three/BattlefieldView'));

/** A side panel: beside the map, or over it on a phone. */
const Panel = ({ side, open, compact, title, onClose, children }: {
  side: 'left' | 'right';
  open: boolean;
  compact: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) => {
  const left = side === 'left', away = { x: left ? '-100%' : '100%' }, width = left ? 320 : 256;
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={compact ? away : { width: 0, opacity: 0 }}
          animate={compact ? { x: 0 } : { width, opacity: 1 }}
          exit={compact ? away : { width: 0, opacity: 0 }}
          transition={compact ? { type: 'tween', duration: 0.2 } : { type: 'spring', stiffness: 300, damping: 30 }}
          aria-label={title}
          className={cn(
            'border-[#141414] flex flex-col overflow-hidden bg-[#E4E3E0] z-20', left ? 'border-r' : 'border-l',
            compact && ['absolute inset-y-0 z-[75] shadow-2xl', left ? 'left-0' : 'right-0'],
          )}
        >
          <div className={cn('flex flex-col h-full overflow-y-auto', compact ? 'p-4 gap-6' : 'p-6 gap-6', left ? (compact ? 'w-[min(20rem,88vw)]' : 'w-80') : (compact ? 'w-[min(18rem,88vw)]' : 'w-64'))}>
            {compact && (
              <div className="flex items-center justify-between -mb-2">
                <p className="text-[10px] uppercase tracking-widest font-bold font-mono">{title}</p>
                <button onClick={onClose} className="h-9 w-9 flex items-center justify-center border border-[#141414]" aria-label={`Close ${title}`}><X size={16} /></button>
              </div>
            )}
            {children}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

/** The battlefield and everything around it. */
export const BattleScreen = ({ control, subtitle, onPlayers, onLeave, leaveTitle, report }: {
  control: RunningBattle;
  subtitle: string;
  /** Left out where nobody else may take command. */
  onPlayers?: () => void;
  onLeave: () => void;
  leaveTitle: string;
  /** What to show when the battle is over. The function takes it away again, to look at the field. */
  report: (close: () => void) => React.ReactNode;
}) => {
  const { battle, commanders, mover, humanToMove, thinking, order, note, command } = control;
  const { state } = battle;
  const compact = useCompact();
  const [view, setView] = useStored<ViewMode>('regiments.view', saved => (saved === '2d' ? '2d' : '3d'));
  // On a phone the panels cover the map, so they start closed there.
  const [panels, setPanels] = useState(() => ({ left: !startsCompact(), right: !startsCompact() }));
  const [hovered, setHovered] = useState<Tile | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [minimized, setMinimized] = useStored('regiments.dispatch', saved => saved === 'minimized', on => (on ? 'minimized' : 'open'));
  /** Dispatches up to this time were closed by the player. A newer one shows again. */
  const [readUntil, setReadUntil] = useState(0);
  /** The battle whose report has been put away to look at the field. */
  const [reportClosed, setReportClosed] = useState<string | null>(null);

  const closePanels = () => setPanels({ left: false, right: false });
  // On a phone the panels make room when the layout changes and when the battle ends.
  useEffect(() => { if (compact) closePanels(); }, [compact, state.winner, battle.id]);
  const togglePanel = (which: 'left' | 'right') => setPanels(({ left, right }) => {
    const open = !(which === 'left' ? left : right);
    return which === 'left' ? { left: open, right: right && !(compact && open) } : { right: open, left: left && !(compact && open) };
  });

  // The map turns to whoever is looking, plus the turns the player gives it until that changes.
  const front = viewRotation(commanders, state.terms, state.currentPlayer);
  const [turned, setTurned] = useState({ from: '', by: 0 });
  const facing = `${battle.id} ${front}`;
  const mapRotation = (front + (turned.from === facing ? turned.by : 0)) % 360;
  const rotate = () => setTurned({ from: facing, by: ((turned.from === facing ? turned.by : 0) + 90) % 360 });

  /** Whose supply and reserves to show: the only human's, or else those of whoever is moving. */
  const ours: Side = onlyHuman(commanders) ?? mover;
  /** Whose side the 3D camera stays on, or null if it goes over to whoever is moving. */
  const viewSide = onlyHuman(commanders) ?? (SIDES.some(s => commanders[s].controller === 'bot') ? viewerSide(commanders, mover) : null);

  const selected = state.regiments.find(r => r.id === state.selectedUnitId);
  const canCommand = humanToMove && selected?.owner === state.currentPlayer;
  const reach = useMemo(() => (selected ? computeReach(selected, state) : null), [selected, state.regiments, state.map]);

  /** `marchFar` lets a click on any tile in reach march there, as in the 3D view. */
  const clickTile = (x: number, y: number, marchFar: boolean) => {
    if (state.winner) return;
    const target = state.regiments.find(r => r.x === x && r.y === y);
    if (selected && canCommand) {
      const dist = Math.max(Math.abs(selected.x - x), Math.abs(selected.y - y));
      if (target && target.owner !== state.currentPlayer && dist <= selected.range && !selected.hasAttacked && selected.mp >= 1) {
        if (isTargetInFiringLine(selected, x, y)) order(`eg ${selected.id} ${target.id}`);
        else note(selected.isPalisaded ? 'Palisaded cannons have a limited firing arc!' : 'Line infantry can only shoot straight!');
        return;
      }
      if (!target) {
        const stuck = selected.isBoxFormation ? 'Line infantry cannot move while in square!'
          : selected.isEntrenched ? 'Entrenched troops must leave their earthworks before they can move!'
          : selected.isPalisaded ? 'A palisaded cannon cannot move!'
          : dist === 1 && !getZoCStatus(x, y, selected, state.regiments).canPass ? 'Infantry cannot pass through a gap in the enemy line!' : null;
        if (stuck) {
          note(stuck);
          return;
        }
        if ((dist === 1 || marchFar) && reach && costTo(reach, x, y) !== null) {
          order(`mv ${selected.id} ${x}:${y}`);
          return;
        }
      }
    }
    control.select(target?.id ?? null);
  };

  const HeaderBar = compact ? CompactHeader : Header;
  const dispatch = state.monologueHistory[state.monologueHistory.length - 1];
  const reportOpen = state.winner !== null && reportClosed !== battle.id;

  return (
    <div className="h-dvh flex flex-col bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0] overflow-hidden">
      <HeaderBar
        control={control} subtitle={subtitle} side={ours} view={view} onView={setView} panels={panels} onPanel={togglePanel}
        onPlayers={onPlayers} onLeave={onLeave} leaveTitle={leaveTitle}
      />
      <BattleStatus state={state} side={ours} compact={compact} />

      <main className="flex-1 flex overflow-hidden relative">
        {dispatch && !state.winner && dispatch.timestamp > readUntil && (
          <DispatchBubble
            state={state}
            config={commanders[dispatch.player as Side].ai}
            entry={dispatch}
            minimized={minimized}
            onMinimize={setMinimized}
            onClose={() => setReadUntil(dispatch.timestamp)}
            className={compact ? 'top-14 right-2' : cn('top-14', panels.right ? 'right-[17rem]' : 'right-4')}
          />
        )}
        {compact && (panels.left || panels.right) && <div className="absolute inset-0 z-[70] bg-[#141414]/30" onClick={closePanels} aria-hidden />}

        <Panel side="left" title="Intel" open={panels.left} compact={compact} onClose={closePanels}>
          <IntelPanel state={state} side={ours} selected={selected} canCommand={canCommand} humanToMove={humanToMove} onOrder={order} onExportLogs={() => exportLogs(state)} />
        </Panel>

        <section className={cn('flex-1 relative overflow-hidden', view === '3d' ? 'bg-[#c9d2c6]' : 'bg-[#D1D0CC]')} aria-label="Battlefield">
          {view === '3d' ? (
            <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] uppercase tracking-widest opacity-50">Surveying the battlefield…</div>}>
              <BattlefieldView
                gameState={state}
                mapRotation={mapRotation}
                aiMode={!humanToMove && !state.winner}
                canCommand={canCommand}
                viewSide={viewSide}
                compact={compact}
                onTileClick={(x, y) => clickTile(x, y, true)}
                onTileHover={setHovered}
              />
            </Suspense>
          ) : (
            <FlatMap
              state={state} selected={selected} canCommand={canCommand} reach={reach} hovered={hovered} onHover={setHovered}
              onTile={(x, y) => clickTile(x, y, false)} mapRotation={mapRotation} compact={compact} battleId={battle.id}
            />
          )}
          {state.winner !== null && !reportOpen && (
            <button
              onClick={() => setReportClosed(null)}
              className="absolute top-14 right-3 z-[60] px-4 py-2.5 bg-[#141414] text-[#E4E3E0] text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 shadow-xl hover:bg-[#2a2a2a]"
            >
              <ClipboardList size={14} /> Battle report
            </button>
          )}
        </section>

        <Panel side="right" title="HUD" open={panels.right} compact={compact} onClose={closePanels}>
          <HudPanel
            state={state} hovered={hovered} humanToMove={humanToMove} compact={compact}
            thinking={!thinking ? null : commanders[mover].controller === 'bot' ? 'The computer is moving' : 'The AI is thinking'}
            commandError={commandError}
            onRotate={rotate}
            onCommand={text => setCommandError(command(text))}
            onEndTurn={() => { setCommandError(null); order('end'); }}
            onWithdraw={() => order('withdraw')}
          />
        </Panel>
      </main>

      <TurnBanner state={state} match={commanders} battleId={battle.id} compact={compact} />
      {compact && <CommandBar control={control} selected={selected} canCommand={canCommand} panels={panels} onPanel={togglePanel} />}
      {reportOpen && report(() => setReportClosed(battle.id))}
    </div>
  );
};
