/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Fragment, useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Sword, 
  Swords,
  Shuffle,
  Copy,
  ClipboardList,
  Trophy,
  EllipsisVertical,
  Move, 
  Users, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  RotateCcw, 
  Flag,
  Target,
  Info,
  RotateCw,
  MapPin,
  Square,
  Fence,
  ArrowUp,
  Crosshair,
  Zap,
  Wind,
  Footprints,
  Compass,
  Trees,
  Mountain,
  Home,
  Route,
  Bomb,
  Anchor,
  MoveUpRight,
  Rocket,
  Star,
  Cross,
  UserPlus,
  Grip,
  Pickaxe,
  ChevronsRight,
  ShieldHalf,
  Repeat2,
  HandCoins,
  Telescope,
  Crown,
  Hand,
  HeartPulse,
  MoveHorizontal,
  EyeOff,
  Sailboat,
  Snowflake,
  Castle,
  Medal,
  Check,
  CircleDot,
  Terminal,
  Settings,
  Cpu,
  Minus,
  Pause,
  Play,
  X,
  Box,
  LayoutGrid,
  Handshake,
  type LucideIcon
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { Client } from "langsmith";
import { Battle, Regiment, Tile, GameState, GameMode, UnitType, GameEvent, GameAnimation, AiConfig, Nation, ThinkingLevelSetting, ArmyDoctrine } from './game/types';
import { getInitialState, getTerrainMpCost, isTargetInFiringLine, getZoCStatus, getTerrainDefenseBonus, advantages, rangeAt, canStrike, raiderOf, arrivalPlace, arrivalRule, arrivalTiles, choosesArrival, describeArrivals, hasJaegerAid, reinforcementProblem, atUnitLimit, SUPPLY_NODE_BONUS, reachOf, tileKey, NATIONS, nationOf, DEFAULT_NATIONS, NATION_LIST, chooseNation, doctrinesFor, isNation, isAiPlayer, aiPlayerOf, humanPlayerOf, VERSUS_AI_PLAYER, commandsHere, playerHere, idleRegiments, describeIdle, DEFAULT_COMMANDERS, normalizeCommander, commanderOf, DOCTRINES, doctrineOf, isDoctrine, sideStats, victoryReason, randomSeed, normalizeSeed } from './game/engine';
import { Order, giveOrder, withLog } from './game/orders';
import { INFO_COMMANDS, givesOrders, orderOnScreen, runCommands, withReplies } from './game/commands';
import { UNITS, isAfloat, isCavalry, isGuns, isHeavyInfantry, mayField, unitTypesFor } from './game/units';
import { AI_MODELS, AI_PROVIDERS, PROVIDERS, THINKING_LEVELS, describeModel, isOpenRouterId, keyPatch, modelPatch, resolveAiModel, thinkingLevelsFor } from './ai/models';
import { AiSession, startAiSession } from './ai/session';
import { Markdown, plainText } from './ui/Markdown';
import { BattleReport, CasualtyPanel, MapPreview } from './ui/BattleReport';
import { BattleRecord, generalOf, loadBattles, recordBattle, saveBattle } from './game/history';
import { startsCompact, useCompact } from './ui/useCompact';
import { RecordsView } from './ui/RecordsView';
import { inCharacter, personaBriefing, whoIsWho } from './ai/persona';
import { doctrineBriefing } from './ai/doctrine';
import { nationalBriefing } from './ai/national';
import { TurnBanner } from './ui/TurnBanner';
import { DispatchBubble } from './ui/DispatchBubble';
import { CommanderPortrait } from './ui/CommanderPortrait';
import { ArmyCard } from './ui/ArmyCard';
import { ProviderIcon } from './ui/ProviderIcon';
import { TEAM } from './ui/teamColors';
import { MATCH_SERVER } from './net/address';
import { Army } from './net/protocol';
import { typedOnline } from './net/typed';
import { LeaveBattle, LineNotice, LineOverBattle, TurnClock } from './ui/OnlineBattle';
import { OnlineLobby } from './ui/OnlineLobby';
import { useOnline } from './ui/useOnline';

// The 3D battlefield (three.js) is code-split so the 2D view stays light.
const BattlefieldView = lazy(() => import('./three/BattlefieldView'));

/** The model menu's entry for typing in any OpenRouter model ID. */
const CUSTOM_MODEL = '__custom';

/** How each army's generals sound in character, for the switch in AI settings. */
const VOICE_HINT: Record<Nation, string> = {
  british: 'British general (steady, lads!)',
  french: 'French marshal (mon Dieu !)',
  prussian: 'Prussian general (vorwärts, Kinder!)',
  russian: 'Russian general (vperyod, rebyata!)',
  austrian: 'Austrian general (es lebe der Kaiser!)',
  polish: 'Polish general (naprzód, wiara!)',
  spanish: 'Spanish general (¡a ellos!)',
  bavarian: 'Bavarian general (auf geht\'s!)',
  saxon: 'Saxon general (vorwärts, Sachsen!)',
  swedish: 'Swedish general (gå på!)',
  portuguese: 'Portuguese general (avante!)',
  danish: 'Danish general (fremad!)',
  neapolitan: 'Neapolitan general (coraggio, figlioli!)',
};

/** The two armies chosen last time in this browser; the British against the French at first. */
const savedNations = (): { [player: number]: Nation } => {
  try {
    const saved = JSON.parse(localStorage.getItem('regiments.nations') ?? 'null');
    if (isNation(saved?.[1]) && isNation(saved?.[2]) && saved[1] !== saved[2]) return { 1: saved[1], 2: saved[2] };
    // While there were only two armies, only Player 1's was kept.
    return chooseNation(DEFAULT_NATIONS, 1, localStorage.getItem('regiments.p1Nation') === 'french' ? 'french' : 'british');
  } catch {
    return DEFAULT_NATIONS;
  }
};

/** One value for each army, read from this browser's storage. */
const savedByNation = <T,>(key: string, pick: (saved: unknown, nation: Nation) => T): Record<Nation, T> => {
  let saved: any = {};
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? '{}');
  } catch {
    /* storage unavailable, or not ours */
  }
  return Object.fromEntries(NATION_LIST.map(n => [n, pick(saved?.[n], n)])) as Record<Nation, T>;
};

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TILE_SIZE = 48;

/** How long the views have to play an event, in milliseconds. */
const EVENT_MS = 1000;

/** A battle with new events for the views to play, each marked so that it plays once, beside those still playing. */
const playing = (state: GameState, events: GameEvent[]): GameState => {
  const timestamp = Date.now(), fresh = events.map(e => ({ ...e, id: Math.random().toString(36).slice(2, 11), timestamp }));
  return { ...state, animations: [...state.animations.filter(a => timestamp - a.timestamp < EVENT_MS), ...fresh] };
};

const GameAnimations = ({ animations, mapRotation }: { animations: GameAnimation[], mapRotation: number }) => {
  return (
    <div className="absolute inset-0 pointer-events-none z-50">
      <AnimatePresence>
        {animations.map(anim => {
          const fromX = anim.fromX * TILE_SIZE + TILE_SIZE / 2;
          const fromY = anim.fromY * TILE_SIZE + TILE_SIZE / 2;
          const toX = anim.toX !== undefined ? anim.toX * TILE_SIZE + TILE_SIZE / 2 : fromX;
          const toY = anim.toY !== undefined ? anim.toY * TILE_SIZE + TILE_SIZE / 2 : fromY;

          if (anim.type === 'move') {
            return (
              <motion.div
                key={anim.id}
                initial={{ x: fromX, y: fromY, opacity: 0.5, scale: 0.5 }}
                animate={{ x: toX, y: toY, opacity: 0, scale: 1.5 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.8 }}
                className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full bg-white/20 blur-md"
              />
            );
          }

          if (anim.type === 'attack' && anim.bayonet) {
            // Bayonet charge: crossed blades rush the enemy and clash on their tile.
            // Grenadiers throw first, and go in once their grenades have burst.
            return (
              <div key={anim.id} className="absolute pointer-events-none">
                {anim.grenades && [-14, 0, 14].flatMap((off, i) => [
                  <motion.div
                    key={`${anim.id}-g${i}`}
                    initial={{ x: fromX, y: fromY, opacity: 1, scale: 1, rotate: -mapRotation }}
                    animate={{ x: toX + off, y: toY + (i % 2 ? 8 : -6), opacity: [1, 1, 0], scale: [0.8, 1.4, 0.8], rotate: 180 - mapRotation }}
                    transition={{ duration: 0.45, delay: i * 0.08, ease: 'easeOut' }}
                    className="absolute -ml-2 -mt-2 text-[#141414]"
                  >
                    <Bomb size={16} />
                  </motion.div>,
                  <motion.div
                    key={`${anim.id}-b${i}`}
                    initial={{ x: toX + off, y: toY + (i % 2 ? 8 : -6), opacity: 0, scale: 0.3 }}
                    animate={{ opacity: [0, 1, 0], scale: [0.3, 1.5, 2] }}
                    transition={{ duration: 0.4, delay: 0.42 + i * 0.08 }}
                    className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full bg-orange-500 blur-[3px]"
                  />,
                ])}
                <motion.div
                  initial={{ x: fromX, y: fromY, opacity: 1, scale: 0.8, rotate: -mapRotation }}
                  animate={{ x: toX, y: toY, opacity: [1, 1, 0], scale: [0.8, 1.1, 1.5], rotate: -mapRotation }}
                  transition={{ duration: 0.7, delay: anim.grenades ? 0.45 : 0, ease: 'easeIn' }}
                  className="absolute -ml-4 -mt-4 text-white drop-shadow-[0_0_4px_rgba(0,0,0,0.8)]"
                >
                  <Swords size={32} />
                </motion.div>
                <motion.div
                  initial={{ x: toX, y: toY, opacity: 0, scale: 0.4 }}
                  animate={{ opacity: [0, 0.9, 0], scale: [0.4, 1.6, 2] }}
                  transition={{ duration: 0.5, delay: anim.grenades ? 1 : 0.55 }}
                  className="absolute w-10 h-10 -ml-5 -mt-5 rounded-full bg-white/70 blur-sm"
                />
              </div>
            );
          }

          if (anim.type === 'attack') {
            return (
              <div key={anim.id} className="absolute pointer-events-none">
                {/* Muzzle Flash */}
                <motion.div
                  initial={{ x: fromX, y: fromY, opacity: 1, scale: 0.5 }}
                  animate={{ opacity: 0, scale: 2 }}
                  transition={{ duration: 0.2 }}
                  className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full bg-orange-400 blur-sm"
                />
                
                {anim.unitType && Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY)) <= ((UNITS[anim.unitType].canister?.range ?? -1) + 0.5) * TILE_SIZE ? (
                  // Canister: a spreading cone of shot rather than a ball.
                  [...Array(16)].map((_, i) => {
                    const u = (i % 8) / 7 - 0.5, len = Math.hypot(toX - fromX, toY - fromY) || 1, far = 0.75 + (i * 7 % 10) / 18;
                    return (
                      <motion.div
                        key={`${anim.id}-c${i}`}
                        initial={{ x: fromX, y: fromY, opacity: 1, scale: 1 }}
                        animate={{ x: fromX + (toX - fromX) * far - ((toY - fromY) / len) * u * TILE_SIZE * 1.5, y: fromY + (toY - fromY) * far + ((toX - fromX) / len) * u * TILE_SIZE * 1.5, opacity: 0.3, scale: 0.7 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.28, delay: i < 8 ? 0 : 0.16, ease: 'easeOut' }}
                        className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-gray-900"
                      />
                    );
                  })
                ) : anim.unitType && (isGuns({ type: anim.unitType }) || isAfloat({ type: anim.unitType })) ? (
                  <motion.div
                    initial={{ x: fromX, y: fromY, opacity: 1, scale: 1.5 }}
                    animate={{ x: toX, y: toY, opacity: 0.5, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-gray-800 shadow-[0_0_15px_#1f2937]"
                  />
                ) : anim.unitType && UNITS[anim.unitType].arm === 'rocket' ? (
                  [0, 1, 2, 3].map(i => {
                    // One smooth curve each, drifting steadily off the line of fire to its own landing place.
                    const len = Math.hypot(toX - fromX, toY - fromY) || 1, ax = (toX - fromX) / len, ay = (toY - fromY) / len;
                    const luck = (anim.id.charCodeAt(i % anim.id.length) % 9) - 4;
                    const across = [-36, -13, 12, 34][i] + luck * 1.5, along = [6, -14, 10, -8][i] - luck * 2, crooked = [0.5, 0.7, 0.6, 0.45][i];
                    const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
                    const at = (u: number) => { const off = across * u * (crooked + (1 - crooked) * u), far = (len + along) * u; return [fromX + ax * far - ay * off, fromY + ay * far + ax * off]; };
                    const heading = (u: number) => { const [x0, y0] = at(u - 0.05), [x1, y1] = at(u + 0.05); return Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI + 45; };
                    const [landX, landY] = at(1);
                    return (
                      <React.Fragment key={`${anim.id}-r${i}`}>
                        <motion.div
                          initial={{ x: fromX, y: fromY, opacity: 1, rotate: heading(0), scale: 0.8 }}
                          animate={{ x: steps.map(u => at(u)[0]), y: steps.map(u => at(u)[1]), rotate: steps.map(heading), scale: steps.map(u => 0.8 + 2.4 * u * (1 - u)), opacity: [1, 1, 1, 1, 1, 0] }}
                          transition={{ duration: 0.7, delay: i * 0.09, ease: 'linear' }}
                          className="absolute -ml-2.5 -mt-2.5 text-orange-600 drop-shadow-[0_0_4px_rgba(255,255,255,0.9)]"
                        >
                          <Rocket size={20} />
                        </motion.div>
                        <motion.div
                          initial={{ x: landX, y: landY, opacity: 0, scale: 0.3 }}
                          animate={{ opacity: [0, 1, 0], scale: [0.3, 1.4, 1.9] }}
                          transition={{ duration: 0.35, delay: 0.66 + i * 0.09 }}
                          className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full bg-orange-500 blur-[3px]"
                        />
                      </React.Fragment>
                    );
                  })
                ) : anim.unitType && isCavalry({ type: anim.unitType }) ? (
                  <motion.div
                    initial={{ x: fromX, y: fromY, opacity: 1, scale: 1, rotate: -mapRotation }}
                    animate={{ x: toX, y: toY, opacity: 0, scale: 1.2, rotate: 45 - mapRotation }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="absolute -ml-4 -mt-4 text-white"
                  >
                    <Sword size={32} />
                  </motion.div>
                ) : (
                  [...Array(5)].map((_, i) => (
                    <motion.div
                      key={`${anim.id}-${i}`}
                      initial={{ x: fromX + (Math.random() - 0.5) * 20, y: fromY + (Math.random() - 0.5) * 20, opacity: 1, scale: 0.5 }}
                      animate={{ x: toX + (Math.random() - 0.5) * 40, y: toY + (Math.random() - 0.5) * 40, opacity: 0, scale: 1 }}
                      transition={{ duration: 0.4, delay: i * 0.05 }}
                      className="absolute w-2 h-2 rounded-full bg-white/80 blur-[1px]"
                    />
                  ))
                )}
              </div>
            );
          }

          if (anim.type === 'damage') {
            return (
              <motion.div
                key={anim.id}
                initial={{ x: fromX, y: fromY, opacity: 0, scale: 0.5, rotate: -mapRotation }}
                animate={{ opacity: 1, scale: 1.2, y: fromY - 40, rotate: -mapRotation }}
                exit={{ opacity: 0 }}
                className="absolute -ml-4 -mt-8 text-red-600 font-bold text-lg z-[60] drop-shadow-sm"
              >
                -{anim.damage}
              </motion.div>
            );
          }

          if (anim.type === 'notice') {
            return (
              <motion.div
                key={anim.id}
                initial={{ x: fromX, y: fromY + 14, opacity: 0, scale: 0.7, rotate: -mapRotation }}
                animate={{ y: fromY + 6, opacity: 1, scale: 1, rotate: -mapRotation }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, delay: 0.25 }}
                className="absolute w-0 flex justify-center z-[60]"
              >
                <span className="whitespace-nowrap font-serif italic font-bold text-[13px] text-[#141414] [text-shadow:0_1px_0_#fff,0_0_5px_#fff,0_0_5px_#fff]">{anim.text}</span>
              </motion.div>
            );
          }

          if (anim.type === 'gauntlet') {
            // Crossfire from the line either side of the gap, and the riders' losses in it.
            return (
              <div key={anim.id} className="absolute pointer-events-none">
                {(anim.shooters ?? []).flatMap((s, i) => [...Array(4)].map((_, j) => (
                  <motion.div
                    key={`${anim.id}-${i}-${j}`}
                    initial={{ x: s.x * TILE_SIZE + TILE_SIZE / 2, y: s.y * TILE_SIZE + TILE_SIZE / 2, opacity: 1, scale: 0.5 }}
                    animate={{ x: toX + (Math.random() - 0.5) * 24, y: toY + (Math.random() - 0.5) * 24, opacity: 0, scale: 1 }}
                    transition={{ duration: 0.4, delay: j * 0.05 }}
                    className="absolute w-2 h-2 rounded-full bg-white/80 blur-[1px]"
                  />
                )))}
                <motion.div
                  initial={{ x: toX, y: toY, opacity: 0, scale: 0.5, rotate: -mapRotation }}
                  animate={{ opacity: 1, scale: 1.2, y: toY - 40, rotate: -mapRotation }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: 0.3 }}
                  className="absolute -ml-4 -mt-8 text-red-600 font-bold text-lg z-[60] drop-shadow-sm"
                >
                  -{anim.damage}
                </motion.div>
              </div>
            );
          }

          if (anim.type === 'entrench') {
            return (
              <motion.div
                key={anim.id}
                initial={{ x: fromX, y: fromY, opacity: 0, scale: 0, rotate: -mapRotation }}
                animate={{ opacity: 1, scale: 1.5, rotate: -mapRotation }}
                exit={{ opacity: 0 }}
                className="absolute -ml-4 -mt-4 text-blue-500"
              >
                <Shield size={32} />
              </motion.div>
            );
          }

          if (anim.type === 'box_formation') {
            return (
              <motion.div
                key={anim.id}
                initial={{ x: fromX, y: fromY, opacity: 0, scale: 0, rotate: -mapRotation }}
                animate={{ opacity: 1, scale: 1.5, rotate: -mapRotation }}
                exit={{ opacity: 0 }}
                className="absolute -ml-4 -mt-4 text-gray-800"
              >
                <Square size={32} />
              </motion.div>
            );
          }

          if (anim.type === 'palisade') {
            return (
              <motion.div
                key={anim.id}
                initial={{ x: fromX, y: fromY, opacity: 0, scale: 0, rotate: -mapRotation }}
                animate={{ opacity: 1, scale: 1.5, rotate: -mapRotation }}
                exit={{ opacity: 0 }}
                className="absolute -ml-4 -mt-4 text-amber-800"
              >
                <Fence size={32} />
              </motion.div>
            );
          }

          return null;
        })}
      </AnimatePresence>
    </div>
  );
};

/** An icon for each kind of regiment: the figure, its size on the 2D map and how heavily it is drawn. */
const UNIT_ICONS: Record<UnitType, [icon: LucideIcon, size?: number, stroke?: number]> = {
  line_infantry: [Users, 24, 2.5],
  grenadiers: [Bomb, 24, 2.5],
  light_infantry: [Footprints],
  cannon: [Crosshair, 24, 2.5],
  hussars: [Sword, 24],
  chasseurs: [Wind],
  lancers: [MoveUpRight, 24, 2.5],
  young_guard: [Star, 22, 2.5],
  marines: [Anchor, 22, 2.5],
  rockets: [Rocket, 22, 2.5],
  landwehr: [Cross, 22, 2.5],
  volunteer_jaeger: [UserPlus, 22, 2.5],
  cossacks: [Compass, 22, 2.5],
  position_battery: [Grip, 22, 3],
  grenzer: [Pickaxe, 22, 2.5],
  cavalry_battery: [ChevronsRight, 24, 3],
  krakusi: [Swords, 24, 2.25],
  cuirassiers: [ShieldHalf, 22, 2.5],
  garrochistas: [Repeat2, 24, 2.5],
  guerrilleros: [HandCoins, 22, 2.25],
  dragoons: [Trophy, 22, 2.5],
  mountain_riflemen: [Telescope, 22, 2.25],
  garde_du_corps: [Crown, 22, 2.5],
  zastrow_cuirassiers: [Hand, 22, 2.5],
  finnish_infantry: [HeartPulse, 22, 2.5],
  horse_battery: [Target, 22, 2.5],
  lusitanian_legion: [MoveHorizontal, 24, 2.75],
  ordenanca: [EyeOff, 22, 2.5],
  gunboats: [Sailboat, 22, 2.5],
  ski_battalion: [Snowflake, 22, 2.25],
  real_africano: [Castle, 22, 2.5],
  guards_of_honour: [Medal, 22, 2.5],
};

const UnitIcon = ({ type, size }: { type: UnitType; size?: number }) => {
  const [Icon, full = 22, stroke = 2] = UNIT_ICONS[type];
  // Small icons keep the ordinary line: a heavy one would close up.
  return <Icon size={size ?? full} strokeWidth={size ? 2 : stroke} />;
};

/** What sets a special regiment apart, in full, for its panel and the reinforcement list. */
const traitDetail = (type: UnitType) => [UNITS[type].trait?.detail, choosesArrival(type) && arrivalRule(type)].filter(Boolean).join(' ');

const AiConfigModal = ({ 
  isOpen, 
  onClose, 
  aiConfigs, 
  onSave,
  nations,
  players = [1, 2],
  onAiPlayerChange,
  commanders,
  armies,
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  aiConfigs: { [key: number]: AiConfig };
  onSave: (configs: { [key: number]: AiConfig }) => void;
  nations: { [player: number]: Nation };
  /** The players commanded by an LLM general: both, or only your opponent in Human vs AI. */
  players?: number[];
  /** Human vs AI, before the battle: lets you choose which side you command. */
  onAiPlayerChange?: (aiPlayer: number) => void;
  /** Each player's commander, shown on their general's panel. */
  commanders?: { [player: number]: string };
  armies?: { [player: number]: ArmyDoctrine };
}) => {
  const versus = players.length === 1;
  const [localConfigs, setLocalConfigs] = useState(aiConfigs);
  const [customOpen, setCustomOpen] = useState<{ [player: number]: boolean }>({});

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={cn("bg-[#E4E3E0] border-2 border-[#141414] p-5 sm:p-8 w-full max-h-full overflow-y-auto shadow-2xl flex flex-col gap-5 sm:gap-6", versus ? "max-w-md" : "max-w-2xl")}
      >
        <div className="flex justify-between items-center border-b border-[#141414] pb-4">
          <h2 className="text-xl sm:text-2xl font-bold uppercase tracking-tight">{versus ? 'Your Opponent' : 'AI General Configuration'}</h2>
          <button onClick={onClose} className="hover:rotate-90 transition-transform">
            <X size={24} />
          </button>
        </div>

        {versus && onAiPlayerChange && (
          <div className="space-y-1">
            <label className="text-[10px] uppercase font-bold opacity-60">You command</label>
            <div className="grid grid-cols-2 border border-[#141414]" role="radiogroup" aria-label="Your side">
              {[1, 2].map(human => (
                <button
                  key={human}
                  role="radio"
                  aria-checked={players[0] !== human}
                  onClick={() => onAiPlayerChange(3 - human)}
                  className={cn("p-2 text-left transition-all", players[0] !== human ? "bg-[#141414] text-[#E4E3E0]" : "bg-white hover:bg-[#141414]/10")}
                >
                  <span className="block text-xs font-bold uppercase">Player {human} · {NATIONS[nations[human]].adjective}</span>
                  <span className="block text-[9px] font-mono uppercase opacity-60">{human === 1 ? 'South, moves first' : 'North, moves second'}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={cn("grid grid-cols-1 gap-8", !versus && "md:grid-cols-2")}>
          {players.map(playerNum => {
            const config = localConfigs[playerNum];
            const ai = resolveAiModel(config);
            const update = (patch: Partial<AiConfig>) => setLocalConfigs(prev => ({ ...prev, [playerNum]: { ...prev[playerNum], ...patch } }));
            // An OpenRouter model typed in rather than picked from the list.
            const customModel = ai.provider === 'openrouter' && (customOpen[playerNum] || (!!config.openrouterModel && !AI_MODELS.openrouter.some(m => m.id === config.openrouterModel)));
            const levels = thinkingLevelsFor(ai.info);
            return (
            <div key={playerNum} className="space-y-4 p-4 border border-[#141414]/20 bg-white/50">
              <h3 className={cn("font-bold uppercase text-sm border-b border-[#141414] pb-2", TEAM[nations[playerNum]].text)}>
                Player {playerNum} · {NATIONS[nations[playerNum]].adjective}{versus && ' · AI general'}
                {commanders?.[playerNum] && (
                  <span className="flex items-center gap-2.5 mt-1.5 normal-case">
                    <CommanderPortrait name={commanders[playerNum]} nation={nations[playerNum]} size={34} />
                    <span className="min-w-0">
                      <span className="block font-serif italic text-base text-[#141414] leading-tight">{commanders[playerNum]}</span>
                      {armies?.[playerNum] && <span className="block text-[10px] font-mono uppercase text-[#141414]/60">{DOCTRINES[armies[playerNum]].name}</span>}
                    </span>
                  </span>
                )}
              </h3>
              
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold opacity-60">AI Provider</label>
                <div className="grid grid-cols-2 border border-[#141414]" role="radiogroup" aria-label={`Player ${playerNum}'s AI provider`}>
                  {PROVIDERS.map(p => (
                    <button
                      key={p}
                      role="radio"
                      aria-checked={ai.provider === p}
                      onClick={() => update({ provider: p })}
                      className={cn(
                        "p-2 text-left transition-all",
                        ai.provider === p ? "bg-[#141414] text-[#E4E3E0]" : "bg-white hover:bg-[#141414]/10"
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase"><ProviderIcon provider={p} size={14} /> {AI_PROVIDERS[p].label}</span>
                      <span className="block text-[9px] font-mono uppercase opacity-60 truncate">{AI_PROVIDERS[p].vendor}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold opacity-60">{AI_PROVIDERS[ai.provider].label} API Key</label>
                <input 
                  type="password"
                  value={ai.apiKey}
                  onChange={(e) => update(keyPatch(ai.provider, e.target.value))}
                  placeholder={AI_PROVIDERS[ai.provider].keyPlaceholder}
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                />
                <p className="text-[9px] font-mono opacity-50">{AI_PROVIDERS[ai.provider].keyHint}</p>
              </div>

              {ai.provider === 'gemini' && (
                <div className="flex items-center gap-2 pt-1">
                  <input 
                    type="checkbox"
                    id={`vertex-${playerNum}`}
                    checked={config.useVertexAI || false}
                    onChange={(e) => update({ useVertexAI: e.target.checked })}
                    className="accent-[#141414]"
                  />
                  <label htmlFor={`vertex-${playerNum}`} className="text-[10px] uppercase font-bold opacity-60 cursor-pointer">Use Vertex AI (Google Cloud)</label>
                </div>
              )}

              {ai.provider === 'gemini' && config.useVertexAI && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold opacity-60">Project ID</label>
                    <input 
                      type="text"
                      value={config.projectId || ''}
                      onChange={(e) => update({ projectId: e.target.value })}
                      placeholder="my-project-id"
                      className="w-full p-2 bg-white border border-[#141414] font-mono text-[10px] focus:ring-1 focus:ring-[#141414] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold opacity-60">Location</label>
                    <input 
                      type="text"
                      value={config.location || ''}
                      onChange={(e) => update({ location: e.target.value })}
                      placeholder="us-central1"
                      className="w-full p-2 bg-white border border-[#141414] font-mono text-[10px] focus:ring-1 focus:ring-[#141414] outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor={`model-${playerNum}`} className="text-[10px] uppercase font-bold opacity-60">Model Selection</label>
                <select
                  id={`model-${playerNum}`}
                  value={customModel ? CUSTOM_MODEL : ai.model}
                  onChange={(e) => {
                    const custom = e.target.value === CUSTOM_MODEL;
                    setCustomOpen(prev => ({ ...prev, [playerNum]: custom }));
                    update(modelPatch(ai.provider, custom ? '' : e.target.value));
                  }}
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                >
                  {AI_MODELS[ai.provider].filter(m => !m.earlier).map(m => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                  <optgroup label="Earlier versions">
                    {AI_MODELS[ai.provider].filter(m => m.earlier).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </optgroup>
                  {ai.provider === 'openrouter' && <option value={CUSTOM_MODEL}>Another OpenRouter model…</option>}
                </select>
                {customModel && (
                  <>
                    <input
                      type="text"
                      value={config.openrouterModel ?? ''}
                      onChange={(e) => update(modelPatch('openrouter', e.target.value.trim()))}
                      placeholder="maker/model, e.g. qwen/qwen3.8-flash"
                      spellCheck={false}
                      aria-label="OpenRouter model ID"
                      className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                    />
                    <p className="text-[9px] font-mono opacity-60 leading-snug">
                      {config.openrouterModel && !isOpenRouterId(config.openrouterModel)
                        ? `Not a model ID; the general will use ${AI_MODELS.openrouter[0].label.replace(/ \(.*\)$/, '')}.`
                        : 'Any model ID from openrouter.ai/models. Smaller models may struggle to give valid orders.'}
                    </p>
                  </>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor={`thinking-${playerNum}`} className="text-[10px] uppercase font-bold opacity-60">Thinking Level</label>
                {levels.length > 1 ? (
                  <select
                    id={`thinking-${playerNum}`}
                    value={ai.thinkingLevel}
                    onChange={(e) => update({ thinkingLevel: e.target.value as ThinkingLevelSetting })}
                    className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                  >
                    {THINKING_LEVELS.filter(l => levels.includes(l.id)).map(l => (
                      <option key={l.id} value={l.id}>{l.label}: {l.hint}</option>
                    ))}
                  </select>
                ) : (
                  <p id={`thinking-${playerNum}`} className="p-2 border border-[#141414]/30 font-mono text-xs text-[#141414]/70">
                    {levels.length === 1 ? `${THINKING_LEVELS.find(l => l.id === levels[0])!.label}: the only level this model offers`
                      : ai.info.reasoning === 'none' ? 'None: this model answers without reasoning'
                      : 'Built in: this model reasons, with no levels to choose'}
                  </p>
                )}
              </div>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.inCharacter !== false}
                  onChange={e => update({ inCharacter: e.target.checked })}
                  className="accent-[#141414] mt-0.5"
                />
                <span>
                  <span className="block text-[10px] uppercase font-bold opacity-60">In character</span>
                  <span className="block text-[9px] font-mono opacity-50 leading-snug">
                    Knows both commanders by name and writes like a {VOICE_HINT[nations[playerNum]]}. Turn off for neutral prompts when comparing models.
                  </span>
                </span>
              </label>

              <div className="space-y-1 pt-2 border-t border-[#141414]/10">
                <label className="text-[10px] uppercase font-bold opacity-60">LangSmith API Key (Optional)</label>
                <input 
                  type="password"
                  value={localConfigs[playerNum].langsmithApiKey || ''}
                  onChange={(e) => setLocalConfigs(prev => ({
                    ...prev,
                    [playerNum]: { ...prev[playerNum], langsmithApiKey: e.target.value }
                  }))}
                  placeholder="ls__..."
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold opacity-60">LangSmith Project</label>
                <input 
                  type="text"
                  value={localConfigs[playerNum].langsmithProject || ''}
                  onChange={(e) => setLocalConfigs(prev => ({
                    ...prev,
                    [playerNum]: { ...prev[playerNum], langsmithProject: e.target.value }
                  }))}
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                />
              </div>
            </div>
            );
          })}
        </div>

        <div className="text-[10px] uppercase opacity-50 font-mono leading-relaxed">
          * Your API keys are kept in memory only and never saved to any server; requests go straight from this browser to Google, Anthropic, OpenAI or OpenRouter.
          {versus
            ? ` You command Player ${3 - players[0]} (${NATIONS[nations[3 - players[0]]].adjective}); this general commands the enemy army.`
            : ' Pit Gemini, Claude, GPT and open models such as Llama, GLM or Gemma against each other, or give each side a different model or thinking level, to see how they compete tactically.'}
        </div>

        <div className="flex gap-4 mt-4">
          <button 
            onClick={() => {
              onSave(localConfigs);
              onClose();
            }}
            className="flex-1 bg-[#141414] text-[#E4E3E0] p-3 uppercase font-bold hover:bg-opacity-90 transition-all"
          >
            {versus ? 'Deploy AI General' : 'Deploy AI Generals'}
          </button>
          <button 
            onClick={onClose}
            className="px-6 border border-[#141414] uppercase font-bold hover:bg-[#141414] hover:text-[#E4E3E0] transition-all"
          >
            Cancel
          </button>
        </div>
      </motion.div>
    </div>
  );
};

/**
 * Added to the field manual for an AI general facing a human (Human vs AI only, so AI vs AI
 * games stay a clean comparison of the models).
 */
const VERSUS_BRIEFING = `

## Against a human commander

In this battle your opponent is a human general, who will punish any regiment you leave idle. Every turn:
- Give every regiment an order: march, attack, turn to face, entrench, form square or raise palisades. If you mean a regiment to stay where it is, order \`hold <id>\` (free; it can still fight) so the choice is deliberate.
- Each of your replies shows a ROLL CALL of the regiments you have not used yet this turn, with the enemies each can engage now and the nearest enemy. \`ls idle\` shows the same list at any time.
- Your \`end\` is refused while any regiment is unaccounted for, except on your fifth and last reply. Use your replies to work through the roll call.
- Do not forget your cavalry. Horse of every kind have 6 MP or more: every turn, send them round the flanks, after enemy light infantry and cannon, into the flank of line infantry, or toward the enemy Command Center.
- Reinforcements count too: from the turn after they arrive, march them to the fight.`;

/** Human vs AI: the AI general's regiments not yet used this turn, shown with every reply. */
const rollCall = (state: GameState, lastIteration: boolean) => {
  const idle = idleRegiments(state, state.currentPlayer);
  if (!idle.length) return '\nROLL CALL: every regiment has acted or been told to hold. Finish with `end` once you are done.';
  return `\nROLL CALL (\`ls idle\`): ${idle.length} regiment${idle.length === 1 ? '' : 's'} not yet used this turn. Give each an order or \`hold\` it; ` +
    (lastIteration ? 'this is your last reply, so the turn ends whatever you leave undone.' : '`end` is refused while any remain.') +
    '\n' + idle.map(r => `- ${describeIdle(state, r)}`).join('\n');
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>(getInitialState());
  const [hoveredTile, setHoveredTile] = useState<Tile | null>(null);
  const [mapRotation, setMapRotation] = useState(0);
  const [commandInput, setCommandInput] = useState('');
  const [commandError, setCommandError] = useState<string | null>(null);
  /** Why the last click or button was refused. Only this screen is told, for a while: the log is for what happened, and both armies read it. */
  const [refusal, setRefusal] = useState<string | null>(null);
  useEffect(() => {
    if (!refusal) return;
    const timer = setTimeout(() => setRefusal(null), 6000);
    return () => clearTimeout(timer);
  }, [refusal]);
  // On a phone the side panels float over the map, so they start closed there.
  const compact = useCompact();
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(() => !startsCompact());
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(() => !startsCompact());
  const [menuOpen, setMenuOpen] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  // Dispatches up to this time were closed by the player; a newer one shows again.
  const [dispatchClosedAt, setDispatchClosedAt] = useState(0);
  const [dispatchMinimized, setDispatchMinimized] = useState(() => {
    try {
      return localStorage.getItem('regiments.dispatch') === 'minimized';
    } catch {
      return false;
    }
  });
  const [aiInstructions, setAiInstructions] = useState<string>('');
  const [showAiConfig, setShowAiConfig] = useState(false);
  // Which battle the start screen's AI settings will begin: AI vs AI, or you against one AI.
  const [aiSetupMode, setAiSetupMode] = useState<'ai' | 'versus'>('ai');
  // Human vs AI: the player the AI general commands (you take the other).
  const [versusAiPlayer, setVersusAiPlayer] = useState(VERSUS_AI_PLAYER);
  // The map code on the start screen; the same code always gives the same battlefield.
  const [seedInput, setSeedInput] = useState(randomSeed);
  const [reportHidden, setReportHidden] = useState(false);
  const [battleHistory, setBattleHistory] = useState<BattleRecord[]>(loadBattles);
  const [showRecords, setShowRecords] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => {
    try {
      return localStorage.getItem('regiments.view') === '2d' ? '2d' : '3d';
    } catch {
      return '3d';
    }
  });
  // The army each player commands, always two different ones.
  const [chosenNations, setChosenNations] = useState(savedNations);
  // The general commanding each army, kept per army in this browser (historical names by default).
  const [commanderNames, setCommanderNames] = useState(() =>
    savedByNation<string>('regiments.commanders', (v, n) => (typeof v === 'string' ? v : DEFAULT_COMMANDERS[n])));
  // The army each nation fields, kept per army like the commanders (combined arms by default).
  const [doctrineByNation, setDoctrineByNation] = useState(() =>
    savedByNation<ArmyDoctrine>('regiments.doctrines', (v, n) => (isDoctrine(v) && doctrinesFor(n).includes(v) ? v : 'balanced')));
  const aiTurnRef = useRef<{ turn: number, player: number } | null>(null);
  // Bumped when a battle is abandoned, so an AI turn still in flight stops touching the game.
  const battleRef = useRef(0);
  const [aiPaused, setAiPaused] = useState(false);
  // An AI turn that failed (no key, an API error): it waits for a retry rather than looping.
  const [aiStalled, setAiStalled] = useState(false);
  const side = (player: number) => TEAM[nationOf(gameState, player)];

  useEffect(() => {
    try {
      localStorage.setItem('regiments.dispatch', dispatchMinimized ? 'minimized' : 'open');
    } catch {
      /* storage unavailable */
    }
  }, [dispatchMinimized]);


  useEffect(() => {
    try {
      localStorage.setItem('regiments.view', viewMode);
    } catch {
      /* storage unavailable */
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem('regiments.commanders', JSON.stringify(commanderNames));
    } catch {
      /* storage unavailable */
    }
  }, [commanderNames]);

  useEffect(() => {
    try {
      localStorage.setItem('regiments.doctrines', JSON.stringify(doctrineByNation));
    } catch {
      /* storage unavailable */
    }
  }, [doctrineByNation]);

  useEffect(() => {
    try {
      localStorage.setItem('regiments.nations', JSON.stringify(chosenNations));
    } catch {
      /* storage unavailable */
    }
  }, [chosenNations]);

  /** The general chosen on the start screen for an army, or its best-known one. */
  const chosenCommander = (n: Nation) => normalizeCommander(commanderNames[n]) || DEFAULT_COMMANDERS[n];

  /** Clears away what the last battle has left on the screen. An AI turn still in flight stops there. */
  const clearScreen = () => {
    battleRef.current++;
    aiTurnRef.current = null;
    setIsAiThinking(false);
    setDispatchClosedAt(0);
    setAiPaused(false);
    setAiStalled(false);
    setReportHidden(false);
    setRefusal(null);
  };

  /**
   * Fresh battle on the map code from the start screen (or the one given), with the chosen
   * armies. In Human vs AI the view starts from your side of the field.
   */
  const startGame = (mode: GameMode, aiConfigs: { [key: number]: AiConfig }, opts: { seed?: string; nations?: { [player: number]: Nation }; aiPlayer?: number; doctrines?: { [player: number]: ArmyDoctrine } } = {}) => {
    clearScreen();
    const seed = opts.seed ?? (normalizeSeed(seedInput) || randomSeed());
    const aiPlayer = mode === 'versus' ? opts.aiPlayer ?? versusAiPlayer : undefined;
    const nations = opts.nations ?? chosenNations;
    const commander = (p: number) => chosenCommander(nations[p]);
    const doctrines = opts.doctrines ?? { 1: doctrineByNation[nations[1]], 2: doctrineByNation[nations[2]] };
    setMapRotation(aiPlayer === 1 ? 180 : 0);
    setGameState({ ...getInitialState(nations, seed, doctrines), gameMode: mode, aiConfigs, aiPlayer, commanders: { 1: commander(1), 2: commander(2) } });
  };

  /**
   * The same map again. Swapping sides gives each general the other army's starting
   * position and turn order; each keeps its own army and its composition (and, against an
   * AI, you keep yours).
   */
  const rematch = (swapSides: boolean) => {
    const s = gameState;
    if (!s.gameMode) return;
    function flip<T>(o: { [player: number]: T }): { [player: number]: T } {
      return swapSides ? { 1: o[2], 2: o[1] } : o;
    }
    const nations = flip<Nation>(s.nations);
    const aiPlayer = s.gameMode === 'versus' ? (swapSides ? humanPlayerOf(s) : aiPlayerOf(s)) : undefined;
    setChosenNations(nations);
    if (aiPlayer) setVersusAiPlayer(aiPlayer);
    startGame(s.gameMode, flip<AiConfig>(s.aiConfigs), { seed: s.seed, nations, aiPlayer, doctrines: flip<ArmyDoctrine>({ 1: doctrineOf(s, 1), 2: doctrineOf(s, 2) }) });
  };

  useEffect(() => {
    fetch('/llm_instruction.md')
      .then(res => res.text())
      .then(text => setAiInstructions(text))
      .catch(err => console.error("Failed to load AI instructions", err));
  }, []);

  useEffect(() => {
    if (gameState.gameMode === 'ai') {
      setMapRotation(gameState.currentPlayer === 1 ? 0 : 180);
    }
  }, [gameState.currentPlayer, gameState.gameMode]);

  const getGameStateString = useCallback((state: GameState = gameState) => {
    let stateStr = `--- BATTLEFIELD STATUS (Turn ${state.turn}) ---\n`;
    // Army compositions are named only when a side fields a special one, so standard games read as before.
    const special = doctrineOf(state, 1) !== 'balanced' || doctrineOf(state, 2) !== 'balanced';
    const army = (p: number) => NATIONS[nationOf(state, p)].adjective + (special ? ` (${DOCTRINES[doctrineOf(state, p)].name})` : '');
    stateStr += `Armies: Player 1 = ${army(1)}, Player 2 = ${army(2)}\n`;
    stateStr += `Current Player: Player ${state.currentPlayer}\n`;
    stateStr += `Supply: P1: ${state.supply[1]}, P2: ${state.supply[2]}\n`;
    stateStr += `Reinforcement costs: ${unitTypesFor(nationOf(state, state.currentPlayer)).map(t => `${t} ${UNITS[t].cost}${UNITS[t].limit ? ` (at most ${UNITS[t].limit} in the field at once)` : ''}`).join(', ')}\n`;
    for (const type of unitTypesFor(nationOf(state, state.currentPlayer)).filter(choosesArrival)) stateStr += `${UNITS[type].label} called up now may arrive at (\`spawn ${type} <x>:<y>\`): ${describeArrivals(state, state.currentPlayer, type)}\n`;
    stateStr += `Capture Point (10:10): ${state.capturePointOwner ? `Owned by P${state.capturePointOwner} (${state.capturePointTurns}/5 turns)` : 'Uncaptured'}\n`;
    stateStr += `Strength: ${[1, 2].map(p => {
      const s = sideStats(state, p);
      return `P${p} ${s.regiments} regiments, ${s.men} men (lost ${s.lostRegiments} regiments, ${s.lostMen} men)`;
    }).join(' | ')}\n\n`;

    // Objectives and terrain, so a general never has to spend an iteration on reconnaissance.
    const tiles = state.map.flat();
    const at = (t: Tile) => `${t.x}:${t.y}`;
    const waylaid = (t: Tile) => { const raider = raiderOf(t, state.regiments); return raider ? `, but ${raider.id} takes its supply` : ''; };
    stateStr += `--- OBJECTIVES ---\n`;
    stateStr += `Command Centers (move any regiment onto the enemy's to win at once): ${tiles.filter(t => t.terrain === 'command_center').map(t => `P${t.owner} at ${at(t)}${waylaid(t)}`).join(', ')}\n`;
    stateStr += `Supply Nodes (+${SUPPLY_NODE_BONUS} supply per turn each to the owner; move onto one to take it): ${tiles.filter(t => t.terrain === 'supply_node').map(t => `${at(t)} (${t.owner ? `P${t.owner}` : 'neutral'}${waylaid(t)})`).join(', ') || 'none'}\n\n`;
    const glyph: Partial<Record<Tile['terrain'], string>> = { grass: '.', road: '=', forest: 'F', mountain: 'H', river: '~', buildings: 'B', supply_node: 'S', capture_point: 'X' };
    stateStr += `--- MAP (x = column 0-19 west to east, y = row 0-19 north to south) ---\n`;
    stateStr += `Legend: . open field, = road (0.5 MP), F forest, H hills (2 MP), ~ river (3 MP), B village, S supply node, X capture point, 1/2 command centers\n`;
    stateStr += `      ${'0'.repeat(10)}${'1'.repeat(10)}\n      ${'0123456789'.repeat(2)}\n`;
    state.map.forEach((row, y) => {
      stateStr += `y=${String(y).padStart(2)}  ${row.map(t => (t.terrain === 'command_center' ? String(t.owner ?? '?') : glyph[t.terrain] ?? '?')).join('')}\n`;
    });
    stateStr += `\n`;
    
    stateStr += `--- REGIMENTS ---\n`;
    state.regiments.forEach(r => {
      stateStr += `ID: ${r.id} | Name: ${r.name} | Owner: P${r.owner} | Type: ${r.type} | Pos: ${r.x}:${r.y} | Facing: ${r.facing} | Men: ${r.men}/${r.maxMen} | MP: ${r.mp}/${r.maxMp} | Range: ${rangeAt(r, state.map)} | Entrenched: ${r.isEntrenched} | Box: ${r.isBoxFormation} | Palisaded: ${r.isPalisaded} | Attacked: ${r.hasAttacked}${advantages(state, r).map(a => ` | ${a}`).join('')}\n`;
    });

    stateStr += `\n--- RECENT BATTLEFIELD LOGS ---\n`;
    stateStr += state.battlefieldLogs.slice(0, 10).join('\n');

    stateStr += `\n\n--- RECENT COMMAND HISTORY ---\n`;
    stateStr += state.cliHistory.slice(0, 10).join('\n');
    
    return stateStr;
  }, [gameState]);

  const addBattlefieldLog = (msg: string) => setGameState(prev => withLog(prev, [msg]));

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setGameState(prev => {
        const filtered = prev.animations.filter(a => now - a.timestamp < EVENT_MS);
        if (filtered.length === prev.animations.length) return prev;
        return { ...prev, animations: filtered };
      });
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const rotateView = () => {
    setMapRotation(prev => (prev + 90) % 360);
    // Online the log belongs to both players.
    if (!duel) addBattlefieldLog("Adjusting tactical view perspective.");
  };

  // The battle as it is at this moment, for orders to start from. A panel sliding off the screen still
  // has the buttons of an earlier moment, and pressing one must not take the battle back to it.
  const latest = useRef(gameState);
  latest.current = gameState;

  // -- Online play ---------------------------------------------------------------------

  /** The army a player last chose for a nation, and how the choice is remembered. */
  const armyFor = (nation: Nation): Army => ({ nation, doctrine: doctrineByNation[nation], commander: chosenCommander(nation) });
  const rememberArmy = ({ nation, doctrine, commander }: Army) => {
    setChosenNations(c => chooseNation(c, 1, nation));
    setDoctrineByNation(c => ({ ...c, [nation]: doctrine }));
    setCommanderNames(c => ({ ...c, [nation]: commander }));
  };

  /** News from the match server: how the battle now stands, and what happened on the way. The first of a battle brings it onto the screen. */
  const heard = (battle: Battle, seat: number, events: GameEvent[]) => {
    const opens = latest.current.battleId !== battle.battleId;
    if (opens) {
      clearScreen();
      setMapRotation(seat === 2 ? 180 : 0);
    }
    // Why the last command was refused may have been whose turn it was.
    if (battle.currentPlayer !== latest.current.currentPlayer) setCommandError(null);
    setGameState(s => playing({
      ...(opens ? { ...getInitialState(), aiConfigs: s.aiConfigs } : s),
      ...battle,
      seat,
      // As at any screen, whoever has ended their turn has nobody selected any more.
      ...(s.currentPlayer === seat && battle.currentPlayer !== seat && { selectedUnitId: null }),
    }, events));
  };

  const online = useOnline({ army: () => armyFor(chosenNations[1]), heard, refused: setRefusal });
  // Whether the start screen is asked for a battle with a friend, and the battlefield for the way out of one.
  const [withFriend, setWithFriend] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** The line to the opponent and what is known of them, while the battle on the screen is one online. */
  const duel = gameState.gameMode === 'online' ? online.view : null;
  // A link opened in the middle of another kind of battle, which would be lost if it gave way at once.
  useEffect(() => {
    if (online.invite && gameState.gameMode && !duel) setRefusal('A friend calls you to battle. Leave this one to join.');
  }, [online.invite]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------------------------

  const selectedUnit = gameState.regiments.find(r => r.id === gameState.selectedUnitId);
  const latestDispatch = gameState.monologueHistory[gameState.monologueHistory.length - 1];
  // On an AI general's turn or an online opponent's, and once the battle is won, a person can look over the field but not give orders.
  const aiTurn = isAiPlayer(gameState, gameState.currentPlayer);
  const humanTurn = commandsHere(gameState, gameState.currentPlayer);
  // The player whose supply and reinforcements are shown.
  const here = playerHere(gameState);
  const mayOrder = humanTurn && !gameState.winner;
  const commandable = (r: Regiment | undefined): r is Regiment => !!r && mayOrder && r.owner === gameState.currentPlayer;

  // The tiles the selected regiment can march to and what each costs, once it is free to: not dug in, in square or palisaded.
  const reach = useMemo(
    () => (commandable(selectedUnit) ? reachOf(selectedUnit, gameState) : null),
    [selectedUnit, gameState.map, gameState.regiments, gameState.currentPlayer, mayOrder], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const freeToMarch = !!selectedUnit && !selectedUnit.isEntrenched && !selectedUnit.isBoxFormation && !selectedUnit.isPalisaded;

  // Reinforcements waiting to be told where to arrive, and the last tile that would not do.
  const [placing, setPlacing] = useState<{ type: UnitType; refused: { x: number; y: number } | null } | null>(null);
  const placingType = placing?.type;
  const arrivals = useMemo(
    () => (placingType ? arrivalTiles({ map: gameState.map, regiments: gameState.regiments }, gameState.currentPlayer, placingType) : null),
    [placingType, gameState.map, gameState.regiments, gameState.currentPlayer],
  );
  useEffect(() => setPlacing(null), [gameState.map, gameState.currentPlayer, gameState.turn, gameState.winner, gameState.gameMode]);
  useEffect(() => {
    if (!placingType) return;
    const cancel = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlacing(null); };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [placingType]);

  // A flat map larger than the screen opens on its near side, where the player's own army stands.
  const mapArea = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const area = mapArea.current;
    if (area && viewMode === '2d') area.scrollTo((area.scrollWidth - area.clientWidth) / 2, area.scrollHeight);
  }, [gameState.battleId, gameState.gameMode, viewMode]);

  // Becoming compact (a phone rotated, a window narrowed) closes the panels, which would cover the map.
  useEffect(() => {
    if (!compact) return;
    setIsLeftSidebarOpen(false);
    setIsRightSidebarOpen(false);
  }, [compact]);

  // On a phone, the end of a battle clears the panels so the report and the field are in view.
  useEffect(() => {
    if (compact && gameState.winner) {
      setIsLeftSidebarOpen(false);
      setIsRightSidebarOpen(false);
    }
  }, [compact, gameState.winner]);

  /** Opens or closes a side panel; on a phone only one is open at a time. */
  const togglePanel = (which: 'left' | 'right') => {
    const open = which === 'left' ? !isLeftSidebarOpen : !isRightSidebarOpen;
    if (which === 'left') setIsLeftSidebarOpen(open); else setIsRightSidebarOpen(open);
    if (compact && open) (which === 'left' ? setIsRightSidebarOpen : setIsLeftSidebarOpen)(false);
  };
  const closePanels = () => {
    setIsLeftSidebarOpen(false);
    setIsRightSidebarOpen(false);
  };

  /** Gives an order as a click or a button does. */
  const order = async (o: Order) => {
    const now = latest.current;
    if (!commandsHere(now, now.currentPlayer)) return;
    if (online.line) {
      // What the rules forbid is refused on the spot, unless an earlier order is still on its way: then only the server knows how things stand.
      const tried = online.line.view().sending ? null : giveOrder(now, o);
      const answer = tried && 'error' in tried ? tried : await online.line.order(o);
      if (answer) setRefusal('error' in answer ? answer.error : null);
      return;
    }
    const done = orderOnScreen(now, o);
    if ('error' in done) return setRefusal(done.error);
    setRefusal(null);
    setGameState(playing(done.state, done.events));
  };

  /**
   * A click on a tile, in either view. With one of your regiments selected, an enemy its weapons
   * reach is attacked, and open ground it can reach this turn is marched to. Any other click only
   * selects the regiment there, or lets go of the selected one.
   */
  const handleTileClick = (x: number, y: number) => {
    if (gameState.winner) return;

    if (placing) {
      if (arrivals?.some(t => t.x === x && t.y === y)) {
        raise(placing.type, { x, y });
        setPlacing(null);
      } else setPlacing({ ...placing, refused: { x, y } });
      return;
    }

    const there = gameState.regiments.find(r => r.x === x && r.y === y);
    if (commandable(selectedUnit)) {
      const unit = selectedUnit.id, away = Math.max(Math.abs(selectedUnit.x - x), Math.abs(selectedUnit.y - y));
      const canFight = !selectedUnit.hasAttacked && selectedUnit.mp >= 1;
      if (there && there.owner !== selectedUnit.owner && canFight && away <= rangeAt(selectedUnit, gameState.map)) {
        order({ type: 'eg', unit, target: there.id });
        return;
      }
      // Within its reach or right beside it the click is surely meant as a march, so if the rules refuse it
      // (it is dug in, say, or a corner takes more than it has) they say why. A spent regiment is let go of.
      if (!there && (reach?.has(tileKey(x, y)) || (away <= 1 && selectedUnit.mp > 0))) {
        order({ type: 'mv', unit, to: { x, y } });
        return;
      }
    }
    setRefusal(null);
    setGameState(prev => ({ ...prev, selectedUnitId: there?.id ?? null }));
  };

  /** The orders on the selected regiment's panel and on a phone's command bar. */
  const turnSelected = (facing: 'left' | 'right') => {
    if (commandable(selectedUnit)) order({ type: 'face', unit: selectedUnit.id, facing });
  };
  const changeSelected = (type: 'ent' | 'box' | 'pal') => {
    if (commandable(selectedUnit)) order({ type, unit: selectedUnit.id });
  };

  const raise = (kind: UnitType, at?: { x: number; y: number }) => order({ type: 'spawn', kind, at });

  const handleReinforce = (type: UnitType) => {
    if (!mayOrder) return;
    if (!choosesArrival(type)) {
      setPlacing(null);
      raise(type);
      return;
    }
    if (placing) {
      setPlacing(null);
      return;
    }
    const problem = reinforcementProblem(gameState, gameState.currentPlayer, type);
    setRefusal(problem);
    if (problem) return;
    // The map takes the next click, so a phone's panels and any selection step aside.
    setPlacing({ type, refused: null });
    setGameState(prev => ({ ...prev, selectedUnitId: null }));
    if (compact) closePanels();
  };

  const endTurn = () => {
    if (!mayOrder) return;
    order({ type: 'end' });
    setCommandInput('');
    setCommandError(null);
  };

  const executeCommand = async (cmd: string) => {
    setCommandInput('');
    setRefusal(null);
    const now = latest.current;
    if (!commandsHere(now, now.currentPlayer) && givesOrders(cmd)) {
      setCommandError(`${online.line ? 'It is your opponent\'s turn' : `The AI general commands Player ${now.currentPlayer} this turn`}. Only information commands (${INFO_COMMANDS.join(', ')}) work until it ends.`);
      return;
    }
    if (online.line) {
      // The battle itself has changed as the server told of it. Here it is only what was said and who was selected on the way,
      // put to the screen as it is by now: the player may have clicked or typed something else meanwhile.
      const { state: { selectedUnitId }, cli, cleared, error } = await typedOnline(online.line, now, cmd, exportLogs);
      setCommandError(error);
      setGameState(s => ({
        ...withReplies(cleared ? { ...s, cliHistory: [] } : s, cli),
        ...(selectedUnitId !== now.selectedUnitId && { selectedUnitId }),
      }));
      return;
    }
    const { state, events, error } = runCommands(now, cmd, { exportLogs });
    setCommandError(error);
    setGameState(playing(state, events));
  };

  const runAiTurn = useCallback(async () => {
    const battle = battleRef.current;
    // False once the player abandons this battle: from then on this turn must not touch the game.
    const live = () => battleRef.current === battle;
    const config = gameState.aiConfigs[gameState.currentPlayer];
    const { provider, apiKey, model, thinkingLevel } = resolveAiModel(config);
    if (!apiKey) {
      addBattlefieldLog(`ERROR: ${AI_PROVIDERS[provider].label} API Key for Player ${gameState.currentPlayer} not found. Please configure AI settings.`);
      setIsAiThinking(false);
      setAiStalled(true);
      return;
    }

    setIsAiThinking(true);
    
    // LangSmith tracing setup
    let parentRunId: string | undefined;
    let client: Client | undefined;
    // Kept outside the try so the error handlers can ask it whether an error was a rate limit.
    let session: AiSession | undefined;

    // Helper for exponential backoff
    const retryWithBackoff = async <T extends unknown>(fn: () => Promise<T>, maxRetries = 3): Promise<T> => {
      let lastError: any;
      for (let i = 0; i < maxRetries; i++) {
        try {
          return await fn();
        } catch (error: any) {
          lastError = error;
          if (session?.isRateLimit(error) && i < maxRetries - 1 && live()) {
            const delay = Math.pow(2, i) * 2000 + Math.random() * 1000;
            addBattlefieldLog(`AI Player ${gameState.currentPlayer} is hitting rate limits. Retrying in ${Math.round(delay/1000)}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            continue;
          }
          throw error;
        }
      }
      throw lastError;
    };

    try {
      // Nothing a person typed before its turn reaches the general.
      let currentGameState: GameState = { ...gameState, cliHistory: [] };
      let turnEnded = false;
      let iteration = 0;
      let turnOutput = "";

      // Start a chat session to maintain context across iterations
      const chat = await startAiSession({
        provider,
        apiKey,
        model,
        thinkingLevel,
        systemInstruction: aiInstructions
          + nationalBriefing(gameState)
          + (gameState.gameMode === 'versus' ? VERSUS_BRIEFING : '')
          + (inCharacter(gameState, gameState.currentPlayer) ? personaBriefing(gameState, gameState.currentPlayer) : '')
          + doctrineBriefing(gameState, gameState.currentPlayer),
        useVertexAI: config.useVertexAI,
      });
      session = chat;

      if (config.langsmithApiKey) {
        client = new Client({
          apiKey: config.langsmithApiKey,
        });
        parentRunId = crypto.randomUUID();
        await client.createRun({
          id: parentRunId,
          name: `AI Turn Flow - Player ${currentGameState.currentPlayer}`,
          run_type: "chain",
          inputs: { 
            turn: currentGameState.turn, 
            player: currentGameState.currentPlayer,
            provider,
            model,
            thinkingLevel
          },
          project_name: config.langsmithProject || 'regiments-simulation',
        });
      }

      while (!turnEnded && iteration < 5 && live()) {
        // Only this general's own earlier dispatches: the enemy's plans stay secret.
        const lastMonologues = currentGameState.monologueHistory.filter(m => m.player === currentGameState.currentPlayer).slice(-2);
        const monologueContext = lastMonologues.length > 0 
          ? `\nPREVIOUS STRATEGIC CONTEXT:\n${lastMonologues.map(m => `Turn ${m.turn} (P${m.player}): ${m.text}`).join('\n')}\n`
          : '';

        const lastIteration = iteration === 4;
        // From the second iteration on, name the regiments that haven't been used yet this turn.
        const unused = currentGameState.regiments.filter(r =>
          r.owner === currentGameState.currentPlayer && r.mp === r.maxMp && !r.hasAttacked && !r.isEntrenched && !r.isPalisaded);
        const unusedNote = iteration === 0 ? '' : unused.length
          ? `\nRegiments that have not moved or fought yet this turn: ${unused.map(r => `${r.id} (${r.mp} MP)`).join(', ')}.`
          : '\nEvery regiment has acted this turn.';
        const prompt = `
${monologueContext}
${turnOutput ? `\nRESULTS OF YOUR COMMANDS SO FAR THIS TURN:\n${turnOutput}\n` : ''}
CURRENT GAME STATE:
${getGameStateString(currentGameState)}

${inCharacter(currentGameState, currentGameState.currentPlayer) ? whoIsWho(currentGameState, currentGameState.currentPlayer) : `You are Player ${currentGameState.currentPlayer} (${NATIONS[nationOf(currentGameState, currentGameState.currentPlayer)].adjective}).`} Turn ${currentGameState.turn}, iteration ${iteration + 1} of 5.
Reply with a short dispatch (2-5 sentences: your plan for this turn), then ONE code block with your commands.
- The commands run in order, and you will see their results in the next iteration.
- Every regiment's MP refills each turn, and MP you leave unused is lost.
- \`end\` ends your turn at once and any command after it is ignored. ${lastIteration ? 'This is your last iteration: finish with `end`.' : 'Add it as the last command only once every regiment has done what you want this turn.'}${currentGameState.gameMode === 'versus' ? rollCall(currentGameState, lastIteration) : unusedNote}
`;

        let response;
        
        if (client && parentRunId) {
          const runId = crypto.randomUUID();
          await client.createRun({
            id: runId,
            parent_run_id: parentRunId,
            name: `Iteration ${iteration + 1}`,
            run_type: "llm",
            inputs: { prompt },
            project_name: config.langsmithProject || 'regiments-simulation',
          });

          try {
            response = await retryWithBackoff(() => chat.send(prompt));
            await client.updateRun(runId, {
              outputs: { response: response.text, ...(response.refusal ? { refusal: response.refusal } : {}) },
              end_time: Date.now()
            });
          } catch (e) {
            await client.updateRun(runId, {
              error: e instanceof Error ? e.message : String(e),
              end_time: Date.now()
            });
            throw e;
          }
        } else {
          response = await retryWithBackoff(() => chat.send(prompt));
        }

        if (!live()) break;

        if (response.refusal) {
          // The model declined to answer: end its turn rather than retrying the same request.
          // The note goes into this turn's state, so the forced 'end' below keeps it.
          const why = response.refusal.category ? ` (${response.refusal.category})` : '';
          const note = `AI Player ${currentGameState.currentPlayer}'s model declined to answer${why}. Ending its turn.`;
          currentGameState = withLog(currentGameState, [note]);
          setGameState(currentGameState);
          break;
        }

        const responseText = response.text;
        if (!responseText) {
          throw new Error("Empty response from AI");
        }

        // Extract monologue (text before the first code block)
        const monologue = responseText.split('```')[0].trim();
        if (monologue) {
          const newMonologueEntry = {
            turn: currentGameState.turn,
            player: currentGameState.currentPlayer,
            text: monologue,
            timestamp: Date.now()
          };
          currentGameState = {
            ...currentGameState,
            monologueHistory: [...currentGameState.monologueHistory, newMonologueEntry]
          };
          setGameState(currentGameState);
        }

        const commandMatch = responseText.match(/```(?:bash|text|cli|sh)?\s*([\s\S]*?)```/i);
        let commands = commandMatch ? commandMatch[1].trim().split('\n') : [];

        if (commands.length === 0) {
          // Fallback: try to find lines that look like commands in the whole text
          // This handles cases where the AI forgets triple backticks
          const lines = responseText.split('\n');
          const commandKeywords = ['mv', 'eg', 'ent', 'rtr', 'rtl', 'rlt', 'rtn', 'rte', 'rts', 'rtw', 'box', 'pal', 'hold', 'sel', 'spawn', 'end', 'ls', 'idle', 'whoami', 'status', 'help', 'clear'];
          commands = lines.filter(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return false;
            const firstWord = trimmed.toLowerCase().split(' ')[0];
            return commandKeywords.includes(firstWord);
          });
        }

        if (commands.length > 0) {
          addBattlefieldLog(`AI Player ${currentGameState.currentPlayer} (${model}, ${thinkingLevel} thinking) is executing commands...`);
          
          const iterationLogs: string[] = [];
          const iterationCli: string[] = [];

          for (const cmd of commands) {
            if (!live()) break;
            const trimmedCmd = cmd.trim();
            if (!trimmedCmd || trimmedCmd.startsWith('#')) continue;

            // Execute one command
            const before = currentGameState;
            const { state, log, cli, events, error } = runCommands(currentGameState, trimmedCmd, { finalIteration: lastIteration, exportLogs });
            
            currentGameState = playing(state, events);
            setGameState(currentGameState); // Update UI immediately
            
            iterationLogs.push(...log);
            iterationCli.push(...cli);
            // A refused order does not stop the ones after it.
            if (error) iterationCli.push(`ERROR: ${error} (cmd: ${trimmedCmd})`);

            // The turn is over once play passes (or the battle is won). An `end` the game
            // postponed (regiments left idle against a human) closes this reply instead.
            if (state.currentPlayer !== before.currentPlayer || state.turn !== before.turn || state.winner) {
              turnEnded = true;
              break;
            }
            if (/^end\b/i.test(trimmedCmd)) break;

            await new Promise(resolve => setTimeout(resolve, 800));
          }

          // Collect output for AI's next iteration
          turnOutput += `\n--- Iteration ${iteration + 1} Results ---\n`;
          turnOutput += iterationCli.join('\n') + '\n' + iterationLogs.join('\n') + '\n';
        } else {
          // No commands found, assume AI is done or confused
          turnEnded = true;
        }

        iteration++;
        if (!turnEnded && iteration < 5 && live()) {
          addBattlefieldLog(`AI Player ${currentGameState.currentPlayer} is analyzing results...`);
          // Increased delay to stay under RPM limits
          await new Promise(resolve => setTimeout(resolve, 3500));
        }
      }

      // Final safety check: if the turn hasn't ended after all iterations, force an end
      // This prevents the game from getting stuck if the AI fails to issue 'end'
      if (live() && currentGameState.currentPlayer === gameState.currentPlayer && !currentGameState.winner) {
        addBattlefieldLog(`AI Player ${currentGameState.currentPlayer} turn timed out. Forcing end.`);
        const { state, events } = runCommands(currentGameState, 'end', { finalIteration: true });
        setGameState(playing(state, events));
      }

      // Update LangSmith parent run with end time
      if (client && parentRunId) {
        await client.updateRun(parentRunId, {
          end_time: Date.now()
        });
      }

    } catch (error: any) {
      console.error("AI Turn Error:", error);
      if (!live()) return;
      setAiStalled(true);
      if (session?.isRateLimit(error)) {
        addBattlefieldLog(`CRITICAL: AI Player ${gameState.currentPlayer} hit API rate limits. Please wait a minute before trying again or use a paid API key.`);
      } else {
        const why = session?.explain?.(error);
        addBattlefieldLog(why ? `AI encountered an error during its turn: ${why}` : "AI encountered an error during its turn.");
      }
      
      // Update LangSmith parent run with error
      if (client && parentRunId) {
        await client.updateRun(parentRunId, {
          error: error instanceof Error ? error.message : String(error),
          end_time: Date.now()
        }).catch(err => console.error("Failed to update LangSmith run with error:", err));
      }
    } finally {
      if (live()) setIsAiThinking(false);
    }
  }, [aiInstructions, getGameStateString, gameState]);

  useEffect(() => {
    if (isAiPlayer({ gameMode: gameState.gameMode, aiPlayer: gameState.aiPlayer }, gameState.currentPlayer) && !gameState.winner && !isAiThinking && !aiPaused && !aiStalled) {
      // Check if we've already started processing this turn/player
      if (aiTurnRef.current?.turn === gameState.turn && aiTurnRef.current?.player === gameState.currentPlayer) {
        return;
      }

      // Small delay before AI starts its turn
      const timer = setTimeout(() => {
        aiTurnRef.current = { turn: gameState.turn, player: gameState.currentPlayer };
        runAiTurn();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [gameState.gameMode, gameState.aiPlayer, gameState.currentPlayer, gameState.winner, gameState.turn, isAiThinking, aiPaused, aiStalled, runAiTurn]);

  /** Runs the current AI general's turn again after it failed, from where it stopped. */
  const retryAiTurn = () => {
    aiTurnRef.current = null;
    setAiStalled(false);
  };

  // Leaves the battle for the start screen. The AI settings (keys included) carry over to the next one,
  // and a battle online that is not over can be returned to.
  const resetGame = () => {
    clearScreen();
    if (online.line) online.leave();
    setWithFriend(false);
    setLeaving(false);
    setSeedInput(randomSeed());
    setGameState(prev => ({ ...getInitialState(), aiConfigs: prev.aiConfigs }));
  };

  const abandonBattle = () => {
    if (duel && !gameState.winner) setLeaving(true);
    else if (duel || window.confirm('Abandon this battle and return to the start screen?')) resetGame();
  };

  // Each finished battle is recorded once, so rematches on the same map can be compared. (Those online are not, so far.)
  useEffect(() => {
    if (!gameState.winner || duel || battleHistory.some(b => b.battleId === gameState.battleId)) return;
    const record = recordBattle(gameState);
    if (record) setBattleHistory(saveBattle(record));
  }, [gameState.winner, gameState.battleId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The battle report as JSON: result, each side's account, strength turn by turn, and the generals' dispatches. */
  const exportReport = () => {
    const s = gameState;
    const report = {
      game: 'Regiments',
      seed: s.seed,
      mode: s.gameMode,
      turns: s.turn,
      winner: s.winner,
      victory: victoryReason(s),
      sides: [1, 2].map(p => ({ player: p, nation: nationOf(s, p), army: DOCTRINES[doctrineOf(s, p)].name, general: generalOf(s, p), ...sideStats(s, p) })),
      timeline: s.timeline,
      dispatches: s.monologueHistory,
      battlefieldLog: s.battlefieldLogs,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `regiments_report_${s.seed}_turn_${s.turn}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportLogs = () => {
    const content = `--- MAP ${gameState.seed} ---\n\n--- BATTLEFIELD LOGS ---\n${gameState.battlefieldLogs.join('\n')}\n\n--- CLI HISTORY ---\n${gameState.cliHistory.join('\n')}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `regiments_logs_turn_${gameState.turn}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (gameState.gameMode === null) {
    if (withFriend || online.invite || online.line) {
      return <OnlineLobby online={online} armyFor={armyFor} onArmy={rememberArmy} notice={refusal} onBack={() => { online.leave(); setWithFriend(false); }} />;
    }
    return (
      <div className="fixed inset-0 bg-[#E4E3E0] flex overflow-y-auto z-50 p-3 sm:p-8">
        {/* m-auto centres the card when it fits and lets it scroll from the top when it does not (a phone held sideways) */}
        <div className="m-auto max-w-2xl w-full border border-[#141414] p-5 sm:p-12 [@media(max-height:560px)]:p-5 bg-white shadow-2xl flex flex-col gap-6 sm:gap-8 [@media(max-height:560px)]:gap-5">
          <div className="text-center space-y-2">
            <h1 className="text-4xl sm:text-6xl [@media(max-height:560px)]:text-4xl font-serif italic tracking-tighter leading-none">REGIMENTS</h1>
          </div>
          
          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-widest font-mono opacity-50 text-center">Armies &amp; commanders</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2].map(player => {
                const n = chosenNations[player];
                const rename = (name: string) => setCommanderNames(c => ({ ...c, [n]: name }));
                return (
                  <Fragment key={player}>
                    <ArmyCard
                      title={`Player ${player} commands`}
                      whose={`Player ${player}'s`}
                      nation={n}
                      taken={{ nation: chosenNations[3 - player], note: people => `Player ${3 - player} commands the ${people}: choose them to swap sides`, open: true }}
                      onNation={k => setChosenNations(c => chooseNation(c, player, k))}
                      name={commanderNames[n]}
                      onName={rename}
                      onGeneral={rename}
                      doctrine={doctrineByNation[n]}
                      onDoctrine={d => setDoctrineByNation(c => ({ ...c, [n]: d }))}
                    />
                  </Fragment>
                );
              })}
            </div>
            <p className="text-[10px] font-mono text-center opacity-50">
              Choosing the other side's army swaps the two. Pick a marshal or general of the period, or type any name and tap the portrait to give them your own. The armies cost about the same; an AI general fights to its army's strengths.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 border border-[#141414]/15 p-4">
            {(() => {
              const code = normalizeSeed(seedInput);
              const preview = code ? getInitialState(chosenNations, code, { 1: doctrineByNation[chosenNations[1]], 2: doctrineByNation[chosenNations[2]] }) : null;
              return preview
                ? <MapPreview map={preview.map} regiments={preview.regiments} nations={preview.nations} size={112} />
                : <div className="w-[112px] h-[112px] shrink-0 border border-dashed border-[#141414]/30 flex items-center justify-center text-[9px] font-mono uppercase opacity-50 text-center p-2">Random map</div>;
            })()}
            <div className="flex-1 space-y-2">
              <label htmlFor="map-code" className="block text-[10px] uppercase tracking-widest font-mono opacity-50">Map code</label>
              <div className="flex gap-2">
                <input
                  id="map-code"
                  value={seedInput}
                  onChange={e => setSeedInput(normalizeSeed(e.target.value))}
                  placeholder="Random"
                  spellCheck={false}
                  className="w-36 px-3 py-2 border border-[#141414] font-mono text-lg font-bold tracking-[0.2em] uppercase bg-white outline-none focus:ring-1 focus:ring-[#141414]"
                />
                <button
                  onClick={() => setSeedInput(randomSeed())}
                  className="px-3 border border-[#141414] text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
                  title="Roll a new map"
                >
                  <Shuffle size={14} /> New map
                </button>
              </div>
              <p className="text-[10px] font-mono opacity-50 leading-snug">
                The same code always gives the same battlefield. Note it to replay a map, or to pit two generals on it from both sides.
              </p>
            </div>
          </div>

          <div className={cn("grid grid-cols-1 gap-4", MATCH_SERVER ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            <button 
              onClick={() => startGame('manual', gameState.aiConfigs)}
              className="p-4 sm:p-6 [@media(max-height:560px)]:p-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex flex-col items-center gap-3 sm:gap-4 group"
            >
              <Users size={44} className="group-hover:scale-110 transition-transform" />
              <div className="text-center">
                <h2 className="text-lg font-bold uppercase">Manual Play</h2>
                <p className="text-[10px] uppercase opacity-50 font-mono mt-1">Command both armies yourself</p>
              </div>
            </button>

            <button 
              onClick={() => { setAiSetupMode('versus'); setShowAiConfig(true); }}
              className="p-4 sm:p-6 [@media(max-height:560px)]:p-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex flex-col items-center gap-3 sm:gap-4 group"
            >
              <Swords size={44} className="group-hover:scale-110 transition-transform" />
              <div className="text-center">
                <h2 className="text-lg font-bold uppercase">Human vs AI</h2>
                <p className="text-[10px] uppercase opacity-50 font-mono mt-1">You command one army against an AI General</p>
              </div>
            </button>
            
            <button 
              onClick={() => { setAiSetupMode('ai'); setShowAiConfig(true); }}
              className="p-4 sm:p-6 [@media(max-height:560px)]:p-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex flex-col items-center gap-3 sm:gap-4 group"
            >
              <Terminal size={44} className="group-hover:scale-110 transition-transform" />
              <div className="text-center">
                <h2 className="text-lg font-bold uppercase">AI Gameplay</h2>
                <p className="text-[10px] uppercase opacity-50 font-mono mt-1">Watch AI Generals battle</p>
              </div>
            </button>

            {MATCH_SERVER && (
              <button 
                onClick={() => setWithFriend(true)}
                className="p-4 sm:p-6 [@media(max-height:560px)]:p-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex flex-col items-center gap-3 sm:gap-4 group"
              >
                <Handshake size={44} className="group-hover:scale-110 transition-transform" />
                <div className="text-center">
                  <h2 className="text-lg font-bold uppercase">Play a friend</h2>
                  <p className="text-[10px] uppercase opacity-50 font-mono mt-1">Each on your own device, by private link</p>
                </div>
              </button>
            )}
          </div>
          
          <AiConfigModal 
            isOpen={showAiConfig}
            onClose={() => setShowAiConfig(false)}
            aiConfigs={gameState.aiConfigs}
            nations={chosenNations}
            commanders={{ 1: chosenCommander(chosenNations[1]), 2: chosenCommander(chosenNations[2]) }}
            armies={{ 1: doctrineByNation[chosenNations[1]], 2: doctrineByNation[chosenNations[2]] }}
            players={aiSetupMode === 'versus' ? [versusAiPlayer] : [1, 2]}
            onAiPlayerChange={setVersusAiPlayer}
            onSave={(configs) => {
              startGame(aiSetupMode, configs);
              setShowAiConfig(false);
            }}
          />

          <button
            onClick={() => setShowRecords(true)}
            className="w-full p-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex items-center justify-center gap-3 group"
          >
            <Trophy size={18} className="group-hover:scale-110 transition-transform" />
            <span className="text-sm font-bold uppercase">Records &amp; leaderboard</span>
            <span className="text-[10px] font-mono opacity-60">{battleHistory.length} battle{battleHistory.length === 1 ? '' : 's'}</span>
          </button>

          <div className="border-t border-[#141414]/10 pt-6 text-center">
            <p className="text-[10px] uppercase font-mono opacity-40">Bring your own API keys!</p>
          </div>
        </div>
        {showRecords && (
          <RecordsView
            records={battleHistory}
            onChange={setBattleHistory}
            onClose={() => setShowRecords(false)}
            onPlayMap={seed => { setSeedInput(seed); setShowRecords(false); }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="h-dvh flex flex-col bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0] overflow-hidden">
      {/* Header: one slim row on a phone, with the less used controls in a menu */}
      {compact ? (
      <header className="border-b border-[#141414] px-2 py-1 flex items-center gap-2 relative z-[85] bg-[#E4E3E0]">
        <h1 className="hidden sm:block text-lg font-bold tracking-tighter uppercase italic font-serif shrink-0">Regiments</h1>
        <div className="flex-1 min-w-0 flex items-center gap-3 overflow-x-auto">
          <div className="leading-tight shrink-0">
            <p className={cn("text-sm font-bold font-serif italic whitespace-nowrap max-w-[11rem] truncate", side(gameState.currentPlayer).text)}>
              {commanderOf(gameState, gameState.currentPlayer)}
            </p>
            <p className="text-[9px] font-mono uppercase opacity-70 whitespace-nowrap flex items-center gap-1">
              {aiTurn
                ? <><ProviderIcon provider={resolveAiModel(gameState.aiConfigs[gameState.currentPlayer]).provider} model={resolveAiModel(gameState.aiConfigs[gameState.currentPlayer]).model} size={10} className={isAiThinking ? 'animate-pulse' : ''} /> {describeModel(gameState.aiConfigs[gameState.currentPlayer])}</>
                : `P${gameState.currentPlayer} · ${NATIONS[nationOf(gameState, gameState.currentPlayer)].adjective}${gameState.gameMode === 'versus' ? ' · your command' : duel ? (humanTurn ? ' · your command' : ' · your opponent') : ''}`}
            </p>
          </div>
          {[
            { label: 'Supply', value: String(gameState.supply[here]), cls: side(here).textSoft },
            { label: 'Center', value: gameState.capturePointOwner ? `${gameState.capturePointTurns}/5` : '---', cls: gameState.capturePointOwner ? side(gameState.capturePointOwner).text : 'opacity-30' },
            { label: 'Turn', value: String(gameState.turn), cls: '' },
          ].map(st => (
            <div key={st.label} className="leading-tight shrink-0 text-center">
              <p className="text-[8px] uppercase font-mono opacity-50">{st.label}</p>
              <p className={cn("text-sm font-bold font-mono", st.cls)}>{st.value}</p>
            </div>
          ))}
        </div>
        {duel?.ends && !gameState.winner && (
          <div className="leading-tight shrink-0 text-center">
            <p className="text-[8px] uppercase font-mono opacity-50">Time</p>
            <p className="text-sm font-bold font-mono"><TurnClock ends={duel.ends} mine={humanTurn} /></p>
          </div>
        )}
        {aiStalled && aiTurn && !gameState.winner && (
          <button onClick={retryAiTurn} className="h-9 px-2 border border-red-700 text-red-700 text-[9px] font-bold uppercase flex items-center gap-1 shrink-0" title="The AI general's turn failed. Run it again.">
            <RotateCcw size={14} /> Retry
          </button>
        )}
        {(gameState.gameMode === 'ai' || gameState.gameMode === 'versus') && (
          <button
            onClick={() => setAiPaused(p => !p)}
            className={cn("h-9 w-9 border border-[#141414] flex items-center justify-center shrink-0", aiPaused && "bg-[#141414] text-[#E4E3E0]")}
            title={aiPaused ? 'Resume the AI generals' : 'Pause the AI generals after the current turn'}
            aria-label={aiPaused ? 'Resume AI' : 'Pause AI'}
          >
            {aiPaused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        )}
        <button
          onClick={() => setMenuOpen(o => !o)}
          className={cn("h-9 w-9 border border-[#141414] flex items-center justify-center shrink-0", menuOpen && "bg-[#141414] text-[#E4E3E0]")}
          aria-label="Menu"
          aria-expanded={menuOpen}
        >
          <EllipsisVertical size={16} />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-[86]" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-2 top-full mt-1 z-[87] w-60 bg-[#E4E3E0] border border-[#141414] shadow-2xl p-2 space-y-2">
              <div className="grid grid-cols-2 border border-[#141414]" role="group" aria-label="Battlefield view">
                {(['3d', '2d'] as const).map(mode => (
                  <button
                    key={mode}
                    onClick={() => { setViewMode(mode); setMenuOpen(false); }}
                    className={cn("py-2.5 flex items-center justify-center gap-1.5 text-[10px] uppercase font-bold", viewMode === mode ? "bg-[#141414] text-[#E4E3E0]" : "bg-white")}
                  >
                    {mode === '3d' ? <Box size={14} /> : <LayoutGrid size={14} />} {mode === '3d' ? '3D field' : '2D map'}
                  </button>
                ))}
              </div>
              {!duel && (
                <button onClick={() => { setShowAiConfig(true); setMenuOpen(false); }} className="w-full py-2.5 px-3 border border-[#141414] bg-white text-[10px] uppercase font-bold flex items-center gap-2">
                  <Settings size={14} /> AI settings
                </button>
              )}
              <button onClick={() => { setMenuOpen(false); abandonBattle(); }} className="w-full py-2.5 px-3 border border-[#141414] bg-white text-[10px] uppercase font-bold flex items-center gap-2">
                <RotateCcw size={14} /> {duel ? 'Leave battle' : 'Abandon battle'}
              </button>
            </div>
          </>
        )}
      </header>
      ) : (
      <header className="border-b border-[#141414] p-4 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tighter uppercase italic font-serif">Regiments</h1>
          <p className="text-[10px] uppercase tracking-widest opacity-50 font-mono">19th Century Warfare Simulation</p>
        </div>
        <div className="flex gap-4 xl:gap-8 items-center">
          {isAiThinking && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 px-3 py-1 bg-[#141414] text-[#E4E3E0] text-[10px] font-bold uppercase tracking-widest animate-pulse"
            >
              <Cpu size={12} className="animate-spin" /> 
              {/* On narrower screens only the icon, so the buttons at the end stay on screen. */}
              <span className="sr-only min-[1400px]:not-sr-only">AI Player {gameState.currentPlayer} is processing...</span>
            </motion.div>
          )}
          <div className="flex border border-[#141414]" role="group" aria-label="Battlefield view">
            {(['3d', '2d'] as const).map(mode => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={cn(
                  "px-2.5 py-2 flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-tighter transition-colors",
                  viewMode === mode ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414]/10"
                )}
                title={mode === '3d' ? '3D battlefield' : 'Classic 2D map'}
              >
                {mode === '3d' ? <Box size={14} /> : <LayoutGrid size={14} />} {mode.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex gap-2 mr-4 border-r border-[#141414]/20 pr-4">
            <button 
              onClick={() => setIsLeftSidebarOpen(!isLeftSidebarOpen)}
              className={cn(
                "p-2 border border-[#141414] transition-colors flex items-center gap-2 text-[10px] uppercase font-bold tracking-tighter",
                isLeftSidebarOpen ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
              )}
              title="Toggle Unit Intel"
            >
              <Users size={14} /> {isLeftSidebarOpen ? 'Hide Intel' : 'Show Intel'}
            </button>
            <button 
              onClick={() => setIsRightSidebarOpen(!isRightSidebarOpen)}
              className={cn(
                "p-2 border border-[#141414] transition-colors flex items-center gap-2 text-[10px] uppercase font-bold tracking-tighter",
                isRightSidebarOpen ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
              )}
              title="Toggle Tactical HUD"
            >
              <Terminal size={14} /> {isRightSidebarOpen ? 'Hide HUD' : 'Show HUD'}
            </button>
            {!duel && (
              <button 
                onClick={() => setShowAiConfig(true)}
                className="p-2 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors flex items-center gap-2 text-[10px] uppercase font-bold tracking-tighter"
                title="AI Settings"
              >
                <Settings size={14} /> AI Settings
              </button>
            )}
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-50 font-mono italic">Supply</p>
            <p className={cn("text-xl font-bold font-mono", side(here).textSoft)}>{gameState.supply[here]}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-50 font-mono italic">Capture Point</p>
            <p className={cn(
              "text-xl font-bold font-mono",
              gameState.capturePointOwner ? side(gameState.capturePointOwner).text : "opacity-30"
            )}>
              {gameState.capturePointOwner ? `${gameState.capturePointTurns}/5` : "---"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-50 font-mono italic">Current Turn</p>
            <p className="text-xl font-bold font-mono">{gameState.turn}</p>
          </div>
          {duel?.ends && !gameState.winner && (
            <div className="text-right">
              <p className="text-[10px] uppercase opacity-50 font-mono italic">Time left</p>
              <p className="text-xl font-bold font-mono"><TurnClock ends={duel.ends} mine={humanTurn} /></p>
            </div>
          )}
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-50 font-mono italic">Player {gameState.currentPlayer} · {NATIONS[nationOf(gameState, gameState.currentPlayer)].adjective}</p>
            <p className={cn(
              "text-xl font-bold font-serif italic whitespace-nowrap",
              side(gameState.currentPlayer).text
            )}>
              {commanderOf(gameState, gameState.currentPlayer)}
            </p>
            {(gameState.gameMode === 'versus' || duel) && !aiTurn && (
              <p className="text-[9px] uppercase font-mono tracking-wider opacity-60 flex items-center justify-end gap-1 whitespace-nowrap">
                <Users size={10} /> {humanTurn ? 'Your command' : 'Your opponent'}
              </p>
            )}
            {aiTurn && (() => {
              const ai = resolveAiModel(gameState.aiConfigs[gameState.currentPlayer]);
              return (
                <p className="text-[9px] uppercase font-mono tracking-wider opacity-70 flex items-center justify-end gap-1 whitespace-nowrap">
                  <ProviderIcon provider={ai.provider} model={ai.model} size={12} /> {describeModel(gameState.aiConfigs[gameState.currentPlayer])}
                </p>
              );
            })()}
          </div>
          {aiStalled && aiTurn && !gameState.winner && (
            <button
              onClick={retryAiTurn}
              className="px-3 py-2 border border-red-700 text-red-700 text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 hover:bg-red-700 hover:text-white transition-colors"
              title="The AI general's turn failed (see the battlefield log). Run it again from where it stopped."
            >
              <RotateCcw size={14} /> Retry AI turn
            </button>
          )}
          {(gameState.gameMode === 'ai' || gameState.gameMode === 'versus') && (
            <button
              onClick={() => setAiPaused(p => !p)}
              className={cn(
                "px-3 py-2 border border-[#141414] text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-colors",
                aiPaused ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
              )}
              title={aiPaused ? 'Resume the AI generals' : 'Pause the AI generals after the current turn'}
            >
              {aiPaused ? <Play size={14} /> : <Pause size={14} />}
              {aiPaused ? (isAiThinking ? 'Pausing…' : 'Resume AI') : 'Pause AI'}
            </button>
          )}
          <button 
            onClick={abandonBattle}
            className="p-2 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
            title={duel ? 'Leave this battle' : 'Abandon this battle and return to the start screen'}
            aria-label={duel ? 'Leave this battle' : 'Abandon this battle and return to the start screen'}
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </header>
      )}

      {duel && !gameState.winner && <LineNotice view={duel} onClaim={() => online.line!.claim()} />}

      <main className="flex-1 flex overflow-hidden relative">
        {/* The latest AI dispatch, as a speech bubble from its general beside the HUD column:
            minimisable to a tab, or closed until the next dispatch. */}
        {latestDispatch && !gameState.winner && latestDispatch.timestamp > dispatchClosedAt && (
          <DispatchBubble
            state={gameState}
            entry={latestDispatch}
            minimized={dispatchMinimized}
            onMinimize={setDispatchMinimized}
            onClose={() => setDispatchClosedAt(latestDispatch.timestamp)}
            className={compact ? 'top-14 right-2' : cn('top-14', isRightSidebarOpen ? 'right-[17rem]' : 'right-4')}
          />
        )}

        {compact && (isLeftSidebarOpen || isRightSidebarOpen) && (
          <div className="absolute inset-0 z-[70] bg-[#141414]/30" onClick={closePanels} aria-hidden />
        )}

        {/* Sidebar Left: Unit Info */}
        <AnimatePresence>
          {isLeftSidebarOpen && (
            <motion.aside 
              initial={compact ? { x: '-100%' } : { width: 0, opacity: 0 }}
              animate={compact ? { x: 0 } : { width: 320, opacity: 1 }}
              exit={compact ? { x: '-100%' } : { width: 0, opacity: 0 }}
              transition={compact ? { type: 'tween', duration: 0.2 } : { type: 'spring', stiffness: 300, damping: 30 }}
              className={cn(
                "border-r border-[#141414] flex flex-col gap-6 overflow-hidden bg-[#E4E3E0] z-20",
                compact && "absolute inset-y-0 left-0 z-[75] shadow-2xl"
              )}
            >
              <div className={cn("flex flex-col gap-6 overflow-y-auto h-full", compact ? "w-[min(20rem,88vw)] p-4" : "w-80 p-6")}>
                {compact && (
                  <div className="flex items-center justify-between -mb-2">
                    <p className="text-[10px] uppercase tracking-widest font-bold font-mono">Intel</p>
                    <button onClick={closePanels} className="h-9 w-9 flex items-center justify-center border border-[#141414]" aria-label="Close Intel"><X size={16} /></button>
                  </div>
                )}
                <section>
                  <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4">Selected Regiment</h2>
                  <AnimatePresence mode="wait">
                    {selectedUnit ? (
                      <motion.div 
                        key={selectedUnit.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="space-y-4"
                      >
                        <div className="p-4 border border-[#141414] bg-white/50 relative overflow-hidden">
                          {/* Standard Placeholder */}
                          <div 
                            className="absolute top-0 right-0 w-12 h-16 opacity-20 pointer-events-none"
                            style={{ 
                              backgroundColor: selectedUnit.standardColor,
                              clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 50% 85%, 0% 100%)' 
                            }}
                          />

                          <div className="flex justify-between items-start mb-2 relative z-10">
                            <div className="space-y-0.5">
                              <h3 className="text-xl font-bold uppercase tracking-tight leading-none">{selectedUnit.name}</h3>
                              <p className="text-[10px] uppercase opacity-50 font-mono italic">{UNITS[selectedUnit.type].label}</p>
                            </div>
                            <span className={cn(
                              "px-2 py-0.5 text-[10px] font-bold uppercase border border-[#141414]",
                              side(selectedUnit.owner).chip
                            )}>
                              P{selectedUnit.owner}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-4 mt-4 relative z-10">
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase opacity-50 font-mono flex items-center gap-1"><Users size={10} /> Strength</p>
                              <p className="text-lg font-bold font-mono">{selectedUnit.men} / {selectedUnit.maxMen}</p>
                              <div className="w-full h-1 bg-gray-200">
                                <div 
                                  className="h-full bg-[#141414]" 
                                  style={{ width: `${(selectedUnit.men / selectedUnit.maxMen) * 100}%` }} 
                                />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase opacity-50 font-mono flex items-center gap-1"><Move size={10} /> Movement</p>
                              <p className="text-lg font-bold font-mono">{selectedUnit.mp} / {selectedUnit.maxMp}</p>
                            </div>
                          </div>
                          <div className="flex justify-between items-center mt-4 text-[9px] font-mono opacity-40 uppercase tracking-tighter relative z-10">
                            <span>UID: {selectedUnit.id}</span>
                            <span>Color: {selectedUnit.standardColor}</span>
                          </div>
                        </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-3 border border-[#141414] flex flex-col items-center gap-1">
                              <Sword size={16} className="opacity-50" />
                              <p className="text-[10px] uppercase font-mono">Attack</p>
                              <p className="font-bold">{Math.round(selectedUnit.attack * 100)}</p>
                            </div>
                            <div className="p-3 border border-[#141414] flex flex-col items-center gap-1">
                              <Shield size={16} className="opacity-50" />
                              <p className="text-[10px] uppercase font-mono">Defense</p>
                              <p className="font-bold">{Math.round(selectedUnit.defense * 100)}</p>
                            </div>
                          </div>

                          {/* Buff Indicators */}
                          <div className="flex flex-wrap gap-2">
                            {UNITS[selectedUnit.type].trait && (
                              <div className="px-2 py-1 border border-[#141414] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1" title={traitDetail(selectedUnit.type)}>
                                <UnitIcon type={selectedUnit.type} size={10} /> {UNITS[selectedUnit.type].trait!.label}
                              </div>
                            )}
                            {advantages(gameState, selectedUnit).map(a => (
                              <div key={a} className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Check size={10} /> {a}
                              </div>
                            ))}
                            {hasJaegerAid(selectedUnit, gameState.regiments) && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1" title="Volunteer Jäger stand beside it: 15% more damage.">
                                <UserPlus size={10} /> Volunteers beside +15%
                              </div>
                            )}
                            {selectedUnit.isEntrenched && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Shield size={10} /> Entrenched +6
                              </div>
                            )}
                            {selectedUnit.isPalisaded && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Fence size={10} /> Palisaded +7
                              </div>
                            )}
                            {selectedUnit.isBoxFormation && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Square size={10} /> Box Formation
                              </div>
                            )}
                            {(() => {
                              const tile = gameState.map[selectedUnit.y][selectedUnit.x];
                              const bonus = getTerrainDefenseBonus(tile.terrain, selectedUnit);
                              if (bonus > 0) {
                                const label = tile.terrain === 'mountain' ? 'Hill' : tile.terrain === 'buildings' ? 'Village' : tile.terrain;
                                const value = Math.round(bonus * 10);
                                return (
                                  <div className="px-2 py-1 border border-[#141414] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                    <MapPin size={10} /> {label} +{value}
                                  </div>
                                );
                              }
                              return null;
                            })()}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="grid grid-cols-2 gap-1">
                              <button 
                                onClick={() => turnSelected('left')}
                                disabled={selectedUnit.mp < 1 || !commandable(selectedUnit)}
                                className="py-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] disabled:opacity-30 transition-all flex items-center justify-center"
                                title="Rotate CCW (1 MP)"
                              >
                                <RotateCcw size={14} />
                              </button>
                              <button 
                                onClick={() => turnSelected('right')}
                                disabled={selectedUnit.mp < 1 || !commandable(selectedUnit)}
                                className="py-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] disabled:opacity-30 transition-all flex items-center justify-center"
                                title="Rotate CW (1 MP)"
                              >
                                <RotateCw size={14} />
                              </button>
                            </div>
                            <button 
                              onClick={() => changeSelected('ent')}
                              disabled={selectedUnit.mp < 1 || !commandable(selectedUnit) || isAfloat(selectedUnit)}
                              className={cn(
                                "py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest disabled:opacity-30 transition-all flex items-center justify-center gap-2",
                                selectedUnit.isEntrenched ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
                              )}
                            >
                              <Shield size={14} /> {selectedUnit.isEntrenched ? 'Leave Earthworks (1 MP)' : 'Entrench (All MP)'}
                            </button>
                          </div>

                          {isHeavyInfantry(selectedUnit) && (
                            <button 
                              onClick={() => changeSelected('box')}
                              disabled={selectedUnit.mp < 1 || !commandable(selectedUnit)}
                              className={cn(
                                "w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest transition-all flex items-center justify-center gap-2",
                                selectedUnit.isBoxFormation ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
                              )}
                            >
                              <Square size={14} /> {selectedUnit.isBoxFormation ? 'Disband Box' : 'Form Box'} (1 MP)
                            </button>
                          )}

                          {isGuns(selectedUnit) && (
                            <button 
                              onClick={() => changeSelected('pal')}
                              disabled={selectedUnit.mp < 1 || !commandable(selectedUnit)}
                              className={cn(
                                "w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest transition-all flex items-center justify-center gap-2",
                                selectedUnit.isPalisaded ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
                              )}
                            >
                              <Fence size={14} /> {selectedUnit.isPalisaded ? 'Remove Palisades' : 'Erect Palisades'} (All MP)
                            </button>
                          )}
                      </motion.div>
                    ) : (
                      <div className="p-8 border border-dashed border-[#141414]/30 text-center opacity-30">
                        <Info className="mx-auto mb-2" size={24} />
                        <p className="text-xs uppercase font-mono">No Regiment Selected</p>
                      </div>
                    )}
                  </AnimatePresence>
                </section>

                <section>
                  <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-3">Casualties</h2>
                  <CasualtyPanel state={gameState} />
                </section>

                <section>
                  <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4">Reinforcements</h2>
                  <div className="grid grid-cols-1 gap-2">
                    {unitTypesFor(nationOf(gameState, here)).map(type => (
                      <button
                        key={type}
                        onClick={() => handleReinforce(type)}
                        disabled={!mayOrder || gameState.supply[here] < UNITS[type].cost || atUnitLimit(gameState.regiments, here, type)}
                        title={[traitDetail(type), UNITS[type].limit && `At most ${UNITS[type].limit} in the field at once.`].filter(Boolean).join(' ') || undefined}
                        aria-pressed={choosesArrival(type) ? placingType === type : undefined}
                        className={cn("p-2 border border-[#141414] text-[10px] uppercase font-bold flex justify-between items-center hover:bg-[#141414] hover:text-[#E4E3E0] disabled:opacity-30 transition-all", placingType === type && "bg-[#141414] text-[#E4E3E0]")}
                      >
                        <span className="text-left">{UNITS[type].label}{UNITS[type].limit ? <span className="font-mono font-normal opacity-60"> {gameState.regiments.filter(r => r.owner === here && r.type === type).length}/{UNITS[type].limit}</span> : null}</span>
                        <span className="font-mono">{UNITS[type].cost} S</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="mt-auto">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic">Battlefield Logs</h2>
                    <button 
                      onClick={exportLogs}
                      className="text-[9px] uppercase font-mono px-2 py-1 border border-[#141414]/20 hover:bg-[#141414] hover:text-[#E4E3E0] transition-all"
                    >
                      Export Logs
                    </button>
                  </div>
                  <div className="space-y-2 font-mono text-[10px]">
                    {gameState.battlefieldLogs.map((log, i) => (
                      <div key={i} className={cn(
                        "p-2 border-l-2 border-[#141414] bg-white/30",
                        i === 0 ? "opacity-100" : "opacity-40"
                      )}>
                        {log}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Game Map */}
        <section ref={mapArea} className={cn(
          "flex-1 relative",
          viewMode === '3d' ? "overflow-hidden bg-[#c9d2c6]" : cn("bg-[#D1D0CC] overflow-auto flex flex-col items-start", compact ? "p-4" : "p-12")
        )}>
          {viewMode === '3d' ? (
            <Suspense fallback={
              <div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] uppercase tracking-widest opacity-50">
                Surveying the battlefield…
              </div>
            }>
              <BattlefieldView
                gameState={gameState}
                mapRotation={mapRotation}
                aiMode={!humanTurn}
                compact={compact}
                arrivals={arrivals}
                onTileClick={handleTileClick}
                onTileHover={setHoveredTile}
              />
            </Suspense>
          ) : (
          <motion.div 
            animate={{ rotate: mapRotation }}
            transition={{ type: 'spring', stiffness: 100, damping: 20 }}
            className="grid gap-0 border border-[#141414] shadow-2xl relative shrink-0 mx-auto"
            style={{ 
              gridTemplateColumns: `repeat(${gameState.map[0].length}, ${TILE_SIZE}px)`,
              gridTemplateRows: `repeat(${gameState.map.length}, ${TILE_SIZE}px)`
            }}
          >
            <GameAnimations animations={gameState.animations} mapRotation={mapRotation} />
            {gameState.map.map((row, y) => (
              row.map((tile, x) => {
                const unit = gameState.regiments.find(r => r.x === x && r.y === y);
                const isSelected = selectedUnit?.id === unit?.id;
                const isHovered = hoveredTile?.x === x && hoveredTile?.y === y;
                const dx = selectedUnit ? Math.abs(selectedUnit.x - x) : 0;
                const dy = selectedUnit ? Math.abs(selectedUnit.y - y) : 0;
                const dist = Math.max(dx, dy);
                
                const range = selectedUnit ? rangeAt(selectedUnit, gameState.map) : 0;
                const canMoveTo = freeToMarch && !!reach?.has(tileKey(x, y));
                const canAttack = commandable(selectedUnit) && unit && unit.owner !== gameState.currentPlayer && dist <= range && !selectedUnit.hasAttacked && selectedUnit.mp >= 1 && isTargetInFiringLine(selectedUnit, x, y) && canStrike(selectedUnit, unit);

                const isDangerous = canMoveTo && getZoCStatus(x, y, selectedUnit!, gameState.regiments).takesDamage;

                const canArrive = !!arrivals?.some(t => t.x === x && t.y === y);
                const isInFiringRange = selectedUnit && dist > 0 && dist <= range && isTargetInFiringLine(selectedUnit, x, y);

                return (
                  <div 
                    key={`${x}-${y}`}
                    onClick={() => handleTileClick(x, y)}
                    onMouseEnter={() => setHoveredTile(tile)}
                    onMouseLeave={() => setHoveredTile(null)}
                    className={cn(
                      "relative border-[0.5px] border-[#141414]/10 cursor-pointer transition-all",
                      tile.terrain === 'grass' && "bg-[#8BC34A]",
                      tile.terrain === 'forest' && "bg-[#558B2F]",
                      tile.terrain === 'mountain' && "bg-[#33691E]",
                      tile.terrain === 'river' && "bg-[#0288D1]",
                      tile.terrain === 'buildings' && "bg-[#795548]",
                      tile.terrain === 'road' && "bg-[#9E9E9E]",
                      tile.terrain === 'command_center' && "bg-[#F5F5F5]",
                      tile.terrain === 'supply_node' && "bg-[#FFD54F]",
                      tile.terrain === 'capture_point' && "bg-[#FF5252]/20",
                      isHovered && "bg-[#141414]/5",
                      isInFiringRange && "bg-red-500/10",
                      canMoveTo && !isDangerous && "after:absolute after:inset-2 after:border-2 after:border-dashed after:border-blue-500/40",
                      canMoveTo && isDangerous && "after:absolute after:inset-2 after:border-2 after:border-dashed after:border-orange-500/60",
                      canAttack && "after:absolute after:inset-2 after:border-2 after:border-dashed after:border-red-500/40",
                      canArrive && "after:absolute after:inset-1 after:border-4 after:border-dashed after:border-amber-400 after:bg-amber-300/40"
                    )}
                    style={{ width: TILE_SIZE, height: TILE_SIZE }}
                  >
                    {/* Terrain Icon (Subtle) */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none">
                      {tile.terrain === 'forest' && <Trees size={24} />}
                      {tile.terrain === 'mountain' && <Mountain size={24} />}
                      {tile.terrain === 'buildings' && <Home size={24} />}
                      {tile.terrain === 'road' && <Route size={24} />}
                      {tile.terrain === 'supply_node' && (
                        <div className={cn(
                          "absolute inset-0 flex items-center justify-center border-2 border-dotted",
                          tile.owner ? side(tile.owner).ring60 : "border-[#141414]/20"
                        )}>
                          <CircleDot size={20} className={tile.owner ? side(tile.owner).textSoft : "text-[#141414]/40"} />
                        </div>
                      )}
                      {tile.terrain === 'capture_point' && (
                        <div className={cn(
                          "absolute inset-0 flex items-center justify-center border-4 border-double",
                          tile.owner ? side(tile.owner).ring80 : "border-[#141414]/40"
                        )}>
                          <Target size={28} className={cn(
                            "animate-pulse",
                            tile.owner ? side(tile.owner).textSoft : "text-[#141414]/60"
                          )} />
                        </div>
                      )}
                      {tile.terrain === 'command_center' && (
                        <div className={cn(
                          "absolute inset-0 flex items-center justify-center border-2 border-dashed",
                          side(tile.owner ?? 1).ring40
                        )}>
                          <Flag size={24} className={side(tile.owner ?? 1).textSoft} />
                        </div>
                      )}
                    </div>

                    {/* Unit */}
                    {unit && (
                      <motion.div 
                        layoutId={unit.id}
                        className={cn(
                          "absolute inset-2 flex flex-col items-center justify-center border-2 shadow-sm",
                          side(unit.owner).unit,
                          isSelected && "ring-4 ring-yellow-400 ring-offset-2",
                          unit.mp === 0 && unit.hasAttacked && "grayscale opacity-80"
                        )}
                      >
                        <div className="relative w-full h-full flex items-center justify-center">
                          {/* Facing Indicator - Locked to Grid */}
                          <div className={cn(
                            "absolute inset-0 flex items-center justify-center transition-transform duration-300",
                            unit.facing === 'north' && "rotate-0",
                            unit.facing === 'east' && "rotate-90",
                            unit.facing === 'south' && "rotate-180",
                            unit.facing === 'west' && "-rotate-90"
                          )}>
                            <ArrowUp size={12} className="absolute -top-2 left-1/2 -translate-x-1/2 opacity-60" />
                          </div>
                          
                          {/* Unit Icon - Upright for User */}
                          <motion.div 
                            animate={{ rotate: -mapRotation }}
                            transition={{ type: 'spring', stiffness: 100, damping: 20 }}
                          >
                            <UnitIcon type={unit.type} />
                          </motion.div>
                        </div>
                        
                        {unit.isEntrenched && (
                          <div className="absolute -top-1 -right-1 bg-white text-[#141414] p-0.5 rounded-full border border-[#141414] z-10">
                            <Shield size={8} />
                          </div>
                        )}
                        {unit.isPalisaded && (
                          <div className="absolute -top-1 -right-1 bg-white text-[#141414] p-0.5 rounded-full border border-[#141414] z-10">
                            <Fence size={8} />
                          </div>
                        )}
                        {unit.isBoxFormation && (
                          <div className="absolute -top-1 -left-1 bg-white text-[#141414] p-0.5 rounded-full border border-[#141414] z-10">
                            <Square size={8} />
                          </div>
                        )}
                        {(() => {
                          const tile = gameState.map[unit.y][unit.x];
                          const bonus = getTerrainDefenseBonus(tile.terrain, unit);
                          if (bonus > 0) {
                            return (
                              <div className="absolute -bottom-1 -right-1 bg-white text-[#141414] p-0.5 rounded-full border border-[#141414] z-10">
                                <MapPin size={8} />
                              </div>
                            );
                          }
                          return null;
                        })()}

                        <div className="absolute bottom-0 left-0 w-full h-1 bg-black/20">
                          <div 
                            className="h-full bg-current" 
                            style={{ width: `${(unit.men / unit.maxMen) * 100}%` }} 
                          />
                        </div>
                      </motion.div>
                    )}
                  </div>
                );
              })
            ))}
          </motion.div>
          )}

          <AiConfigModal 
        isOpen={showAiConfig}
        onClose={() => setShowAiConfig(false)}
        aiConfigs={gameState.aiConfigs}
        nations={gameState.nations}
        commanders={{ 1: commanderOf(gameState, 1), 2: commanderOf(gameState, 2) }}
        players={gameState.gameMode === 'versus' ? [aiPlayerOf(gameState)] : [1, 2]}
        onSave={(configs) => {
          setGameState(prev => ({ ...prev, aiConfigs: configs }));
          setShowAiConfig(false);
          // A turn that failed (for instance for want of a key) goes again with the new settings.
          if (aiStalled) retryAiTurn();
        }}
      />

      {/* End-of-battle report */}
          {gameState.winner && !reportHidden && (
            <BattleReport
              state={gameState}
              history={battleHistory}
              onRematch={duel ? undefined : rematch}
              onExport={exportReport}
              onViewField={() => { setReportHidden(true); if (compact) closePanels(); }}
              onNewCampaign={resetGame}
              onOpenRecords={() => setShowRecords(true)}
            />
          )}
          {showRecords && gameState.gameMode !== null && (
            <RecordsView records={battleHistory} onChange={setBattleHistory} onClose={() => setShowRecords(false)} />
          )}
          {gameState.winner && reportHidden && (
            <button
              onClick={() => setReportHidden(false)}
              className={cn("fixed z-[78] px-4 py-2.5 bg-[#141414] text-[#E4E3E0] text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 shadow-xl hover:bg-[#2a2a2a]", compact ? "top-14 right-2" : cn("top-24", isRightSidebarOpen ? "right-[17rem]" : "right-4"))}
            >
              <ClipboardList size={14} /> Battle report
            </button>
          )}
        </section>

        {/* Sidebar Right: Controls */}
        <AnimatePresence>
          {isRightSidebarOpen && (
            <motion.aside 
              initial={compact ? { x: '100%' } : { width: 0, opacity: 0 }}
              animate={compact ? { x: 0 } : { width: 256, opacity: 1 }}
              exit={compact ? { x: '100%' } : { width: 0, opacity: 0 }}
              transition={compact ? { type: 'tween', duration: 0.2 } : { type: 'spring', stiffness: 300, damping: 30 }}
              className={cn(
                "border-l border-[#141414] flex flex-col gap-8 overflow-hidden bg-[#E4E3E0] z-20",
                compact && "absolute inset-y-0 right-0 z-[75] shadow-2xl"
              )}
            >
              <div className={cn("flex flex-col h-full overflow-y-auto", compact ? "w-[min(18rem,88vw)] p-4 gap-6" : "w-64 p-6 gap-8")}>
                {compact && (
                  <div className="flex justify-end -mb-10 relative z-10">
                    <button onClick={closePanels} className="h-9 w-9 flex items-center justify-center border border-[#141414]" aria-label="Close HUD"><X size={16} /></button>
                  </div>
                )}
                <section>
                  <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4">Tactical HUD</h2>
                  <div className="space-y-4">
                    <button 
                      onClick={rotateView}
                      className="w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex items-center justify-center gap-2"
                    >
                      <Compass size={14} /> Rotate View
                    </button>
                    <div className="px-4 py-2 border border-[#141414] bg-white/50 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] uppercase opacity-50 font-mono italic">Map code</p>
                        <p className="font-mono font-bold tracking-[0.2em]">{gameState.seed}</p>
                      </div>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(gameState.seed).then(
                            () => addBattlefieldLog(`Map code ${gameState.seed} copied.`),
                            () => addBattlefieldLog(`Map code: ${gameState.seed}`),
                          );
                        }}
                        className="p-2 hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
                        title="Copy the map code"
                        aria-label="Copy the map code"
                      >
                        <Copy size={14} />
                      </button>
                    </div>
                    <div className="p-4 border border-[#141414] bg-white/50">
                      <p className="text-[10px] uppercase opacity-50 font-mono italic">Terrain Info</p>
                      {hoveredTile ? (
                        <div className="mt-2">
                          <p className="text-lg font-bold uppercase">
                            {hoveredTile.terrain === 'mountain' ? 'Hills' : 
                             hoveredTile.terrain === 'buildings' ? 'Village' : 
                             hoveredTile.terrain === 'road' ? 'Road' : 
                             hoveredTile.terrain === 'command_center' ? 'Command Center' :
                             hoveredTile.terrain === 'supply_node' ? 'Supply Node' :
                             hoveredTile.terrain === 'capture_point' ? 'Capture Point' :
                             hoveredTile.terrain}
                          </p>
                          <p className="text-[10px] font-mono opacity-70">{(cost => (Number.isFinite(cost) ? `MP Cost: ${cost}` : 'Out of reach by boat'))(getTerrainMpCost(hoveredTile.terrain, commandable(selectedUnit) ? selectedUnit : null))}</p>
                          {freeToMarch && reach?.has(tileKey(hoveredTile.x, hoveredTile.y)) && (
                            <p className="text-[10px] font-mono font-bold uppercase text-blue-800">March here · {reach.get(tileKey(hoveredTile.x, hoveredTile.y))} MP</p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs font-mono opacity-30 mt-2 italic">Hover over map...</p>
                      )}
                    </div>
                  </div>
                </section>


                <section>
                  <button 
                    onClick={() => setIsArchiveOpen(!isArchiveOpen)}
                    className="w-full flex items-center justify-between text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4 hover:opacity-100 transition-opacity"
                  >
                    <span>Strategic Archive</span>
                    {isArchiveOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                  
                  <AnimatePresence>
                    {isArchiveOpen && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-3 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                          {gameState.monologueHistory.length === 0 ? (
                            <p className="text-[10px] font-mono opacity-30 italic">No strategic data recorded.</p>
                          ) : (
                            [...gameState.monologueHistory].reverse().map((m, i) => (
                              <div key={i} className={cn(
                                "p-3 border-l-2 text-[10px] leading-relaxed",
                                side(m.player).archive
                              )}>
                                <div className="flex justify-between items-center mb-1 opacity-60 font-bold uppercase text-[8px]">
                                  <span>Turn {m.turn} · {commanderOf(gameState, m.player)}</span>
                                  <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                                <Markdown text={m.text} className="space-y-1 font-serif italic text-[#141414]/80" />
                              </div>
                            ))
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                <section className="mt-auto space-y-4">
                  <div className="p-4 border border-[#141414] bg-[#141414] text-[#E4E3E0] flex flex-col gap-2">
                    <div className="flex items-center gap-2 opacity-50">
                      <Terminal size={12} />
                      <p className="text-[10px] uppercase font-mono italic">Command Line</p>
                    </div>

                    {/* CLI History Area */}
                    <div className="h-32 overflow-y-auto flex flex-col-reverse gap-1 mb-2 scrollbar-hide border-b border-white/5 pb-2">
                      {gameState.cliHistory.map((msg, i) => (
                        <p key={i} className="text-[10px] font-mono opacity-80 leading-tight border-l border-white/10 pl-2">
                          {msg}
                        </p>
                      ))}
                    </div>

                    <div className="relative">
                      {isAiThinking && (
                        <div className="absolute inset-0 bg-[#141414]/80 flex items-center justify-center z-10">
                          <div className="flex gap-1">
                            <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0 }} className="w-1 h-1 bg-white rounded-full" />
                            <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1 h-1 bg-white rounded-full" />
                            <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1 h-1 bg-white rounded-full" />
                          </div>
                          <span className="ml-2 text-[8px] font-mono text-white uppercase tracking-widest">AI Thinking</span>
                        </div>
                      )}
                      <textarea 
                        autoFocus={!compact}
                        rows={3}
                        value={commandInput}
                        disabled={isAiThinking}
                        onChange={(e) => {
                          setCommandInput(e.target.value);
                          if (commandError) setCommandError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            executeCommand(commandInput);
                          }
                        }}
                        placeholder="mv p1-l1 10:15..."
                        className="w-full bg-transparent border-b border-[#E4E3E0]/30 py-1 text-xs font-mono focus:outline-none focus:border-[#E4E3E0] placeholder:opacity-30 resize-none"
                      />
                      {commandError && (
                        <p className="text-[9px] text-red-400 mt-1 font-mono leading-tight">{commandError}</p>
                      )}
                    </div>
                    <p className="text-[8px] opacity-30 font-mono mt-1 italic">Type 'help' for commands</p>
                  </div>
                  <button 
                    onClick={endTurn}
                    disabled={!mayOrder}
                    className="w-full py-6 bg-[#141414] text-[#E4E3E0] uppercase font-bold tracking-[0.2em] hover:bg-[#2a2a2a] disabled:opacity-40 disabled:hover:bg-[#141414] transition-all flex items-center justify-center gap-3 group"
                  >
                    {humanTurn ? (
                      <>End Turn <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" /></>
                    ) : duel ? (
                      'Opponent\'s Turn'
                    ) : (
                      <><Cpu size={18} /> AI's Turn</>
                    )}
                  </button>
                </section>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </main>

      <TurnBanner state={gameState} compact={compact} />

      {placing && (
        <div className="fixed left-1/2 -translate-x-1/2 top-32 z-[70] w-max max-w-[min(26rem,calc(100vw-1rem))] bg-[#E4E3E0] border-2 border-[#141414] shadow-2xl px-3 py-2 flex items-center gap-3" role="status">
          <Compass size={18} className="shrink-0" />
          <div className="min-w-0 text-[11px] leading-snug">
            <p className="font-bold uppercase tracking-tight">{UNITS[placing.type].label}: choose where they arrive</p>
            <p className={placing.refused ? 'text-red-800' : 'opacity-70'}>
              {placing.refused ? `Not at ${placing.refused.x}:${placing.refused.y}. ${arrivalRule(placing.type)}` : `Pick a marked tile ${arrivalPlace(placing.type)} (${UNITS[placing.type].cost} supply).`}
            </p>
          </div>
          <button onClick={() => setPlacing(null)} className="shrink-0 h-9 px-3 border border-[#141414] bg-white text-[10px] uppercase font-bold hover:bg-[#141414] hover:text-[#E4E3E0]" title="Cancel (Esc)">Cancel</button>
        </div>
      )}

      {refusal && !placing && (
        <p className="fixed left-1/2 -translate-x-1/2 top-32 z-[70] w-max max-w-[min(26rem,calc(100vw-1rem))] pointer-events-none bg-[#E4E3E0] border-2 border-[#141414] shadow-2xl px-3 py-2 text-[11px] leading-snug text-red-800" role="status">{refusal}</p>
      )}

      {duel?.sending && !refusal && !placing && (
        <p className="online-sending fixed left-1/2 -translate-x-1/2 top-32 z-[70] pointer-events-none bg-[#E4E3E0] border-2 border-[#141414] shadow-2xl px-3 py-2 text-[11px] leading-snug">Your order is on its way…</p>
      )}
      {duel && leaving && !gameState.winner && (
        <LeaveBattle view={duel} onStay={() => setLeaving(false)} onLeave={resetGame} onResign={() => { online.line!.resign(); setLeaving(false); }} />
      )}
      {duel?.line === 'over' && !gameState.winner && <LineOverBattle why={duel.why} onReturn={online.line!.comeBack} onLeave={resetGame} />}

      {/* Phone command bar: the panels, the selected regiment's orders and End Turn, within thumb's reach */}
      {compact && (
        <nav className="border-t border-[#141414] bg-[#E4E3E0] flex flex-wrap sm:flex-nowrap items-center gap-1.5 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-[80]" aria-label="Commands">
          <div className={cn(
            "min-w-0 items-center gap-1.5 order-first basis-full sm:order-none sm:basis-auto sm:flex-1",
            selectedUnit ? "flex" : "hidden sm:flex"
          )}>
            {selectedUnit ? (
              <>
                <div className="min-w-0 flex-1 leading-tight px-1">
                  <p className={cn("text-[11px] font-bold uppercase truncate", side(selectedUnit.owner).text)}>{selectedUnit.name}</p>
                  <p className="text-[9px] font-mono opacity-60 truncate">
                    {selectedUnit.id} · {selectedUnit.men} men · {selectedUnit.mp}/{selectedUnit.maxMp} MP
                    {selectedUnit.isEntrenched ? ' · dug in' : selectedUnit.isBoxFormation ? ' · square' : selectedUnit.isPalisaded ? ' · palisaded' : ''}
                  </p>
                </div>
                {commandable(selectedUnit) && (
                  <div className="flex items-center gap-1 shrink-0">
                    {[
                      { key: 'ccw', icon: <RotateCcw size={16} />, label: 'Turn left (1 MP)', on: false, run: () => turnSelected('left'), show: true },
                      { key: 'cw', icon: <RotateCw size={16} />, label: 'Turn right (1 MP)', on: false, run: () => turnSelected('right'), show: true },
                      { key: 'ent', icon: <Shield size={16} />, label: selectedUnit.isEntrenched ? 'Leave earthworks (1 MP)' : 'Entrench (all MP)', on: selectedUnit.isEntrenched, run: () => changeSelected('ent'), show: true },
                      { key: 'box', icon: <Square size={16} />, label: selectedUnit.isBoxFormation ? 'Disband square (1 MP)' : 'Form square (1 MP)', on: selectedUnit.isBoxFormation, run: () => changeSelected('box'), show: isHeavyInfantry(selectedUnit) },
                      { key: 'pal', icon: <Fence size={16} />, label: selectedUnit.isPalisaded ? 'Remove palisades (all MP)' : 'Erect palisades (all MP)', on: selectedUnit.isPalisaded, run: () => changeSelected('pal'), show: isGuns(selectedUnit) },
                    ].filter(b => b.show).map(b => (
                      <button
                        key={b.key}
                        onClick={b.run}
                        disabled={selectedUnit.mp < 1}
                        title={b.label}
                        aria-label={b.label}
                        aria-pressed={b.on}
                        className={cn("h-10 w-10 border border-[#141414] flex items-center justify-center disabled:opacity-30", b.on ? "bg-[#141414] text-[#E4E3E0]" : "bg-white")}
                      >
                        {b.icon}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[10px] font-mono uppercase opacity-50 px-1 truncate">
                {humanTurn ? 'Tap a regiment to give it orders' : duel ? 'Your opponent is moving' : "The AI general is moving"}
              </p>
            )}
          </div>
          <button
            onClick={() => togglePanel('left')}
            className={cn("h-10 px-3 border border-[#141414] flex items-center gap-1.5 text-[10px] uppercase font-bold", isLeftSidebarOpen ? "bg-[#141414] text-[#E4E3E0]" : "bg-white")}
            aria-expanded={isLeftSidebarOpen}
          >
            <Users size={14} /> Intel
          </button>
          <button
            onClick={() => togglePanel('right')}
            className={cn("h-10 px-3 border border-[#141414] flex items-center gap-1.5 text-[10px] uppercase font-bold", isRightSidebarOpen ? "bg-[#141414] text-[#E4E3E0]" : "bg-white")}
            aria-expanded={isRightSidebarOpen}
          >
            <Terminal size={14} /> HUD
          </button>
          <button
            onClick={endTurn}
            disabled={!mayOrder}
            className="h-10 px-4 ml-auto sm:ml-0 bg-[#141414] text-[#E4E3E0] text-[10px] uppercase font-bold tracking-widest flex items-center gap-1.5 disabled:opacity-40"
          >
            {humanTurn ? <>End turn <ChevronRight size={14} /></> : duel ? 'Their turn' : <><Cpu size={14} /> AI's turn</>}
          </button>
        </nav>
      )}
    </div>
  );
}
