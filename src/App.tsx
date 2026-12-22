/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Sword, 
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
  Compass,
  Trees,
  Mountain,
  Home,
  Route,
  CircleDot,
  Terminal,
  Settings,
  Cpu,
  Box,
  LayoutGrid
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { GoogleGenAI } from "@google/genai";
import { Client } from "langsmith";
import { Tile, GameState, UnitType, GameAnimation, Side } from './game/types';
import { CONTROLLER_NAMES, defaultMatch, MatchSettings, onlyHuman, SIDES, viewRotation, withControllers } from './game/match';
import { MatchSettingsDialog } from './ui/MatchSettingsDialog';
import { MainMenu } from './ui/MainMenu';
import { BriefingDialog } from './ui/BriefingDialog';
import { BattleStatus } from './ui/BattleStatus';
import { Reinforcements } from './ui/Reinforcements';
import { ResultOverlay } from './ui/ResultOverlay';
import { UnitIcon } from './ui/UnitIcon';
import { WithdrawButton } from './ui/WithdrawButton';
import { sideText } from './ui/theme';
import { CampaignScreen } from './ui/campaign/CampaignScreen';
import { useCampaign } from './ui/campaign/useCampaign';
import { pendingBattle } from './campaign/rules';
import type { Session } from './campaign/play';
import { applyCommands } from './game/commands';
import { botTurn } from './game/bot';
import { autoResolve } from './game/resolve';
import { computeReach, costTo } from './game/reach';
import { buildPrompt, MAX_ITERATIONS } from './ai/prompt';
import { createBattle, getResult, objectiveAt } from './game/battle';
import { SCENARIOS } from './scenarios';
import { getTerrainMpCost, isTargetInFiringLine, getZoCStatus, getTerrainDefenseFor, ENTRENCH_DEFENSE, PALISADE_DEFENSE } from './game/engine';

// The 3D battlefield (three.js) is code-split so the 2D view stays light.
const BattlefieldView = lazy(() => import('./three/BattlefieldView'));

/** Time between two orders of the bot, so that people can follow what it does. */
const BOT_PACE = 500;

/** Thrown inside an AI turn that is no longer wanted. */
class CalledOff extends Error {}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TILE_SIZE = 48;

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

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
                
                {anim.unitType === 'cannon' ? (
                  <motion.div
                    initial={{ x: fromX, y: fromY, opacity: 1, scale: 1.5 }}
                    animate={{ x: toX, y: toY, opacity: 0.5, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-gray-800 shadow-[0_0_15px_#1f2937]"
                  />
                ) : (anim.unitType === 'hussars' || anim.unitType === 'chasseurs') ? (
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

export default function App() {
  const [scenario, setScenario] = useState(SCENARIOS[0]);
  /** The current battle. Until one is started, a battle nobody sees. */
  const [gameState, setGameState] = useState<GameState>(() => createBattle(scenario.setup(newSeed())));
  const [hoveredTile, setHoveredTile] = useState<Tile | null>(null);
  const [mapRotation, setMapRotation] = useState(0);
  const [commandInput, setCommandInput] = useState('');
  const [commandError, setCommandError] = useState<string | null>(null);
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(true);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(true);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [aiMonologue, setAiMonologue] = useState<string | null>(null);
  const [aiInstructions, setAiInstructions] = useState<string>('');
  const [match, setMatch] = useState<MatchSettings>(defaultMatch);
  const [inBattle, setInBattle] = useState(false);
  /** Where the battle stood when it was auto-resolved, to show it again from there. */
  const [resolvedFrom, setResolvedFrom] = useState<GameState | null>(null);
  /** Counts how often that has been shown, or 0 while it is not. Two bots then stand in for whoever commands. */
  const [watching, setWatching] = useState(0);
  const commanders = useMemo(() => (watching ? withControllers(match, 'bot', 'bot') : match), [watching, match]);
  /** Settings being edited in the dialog, or null while it is closed. */
  const [editing, setEditing] = useState<MatchSettings | null>(null);
  /** 'before' the battle, which waits for it to be read, or opened again 'during' the battle. */
  const [briefing, setBriefing] = useState<'before' | 'during' | null>(null);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  /** The operation being played, if there is one. Its battles are fought on this same battlefield. */
  const operation = useCampaign();
  const [briefed, setBriefed] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => {
    try {
      return localStorage.getItem('regiments.view') === '2d' ? '2d' : '3d';
    } catch {
      return '3d';
    }
  });
  const aiTurnRef = useRef<{ turn: number, player: number } | null>(null);
  /** Counts AI turns, so that one still waiting for an answer can tell it was called off. */
  const aiRunRef = useRef(0);
  /** Bumped to make the AI start its turn again, even if nothing else has changed. */
  const [aiAttempt, setAiAttempt] = useState(0);

  const mover: Side = gameState.currentPlayer === 1 ? 1 : 2;
  const aiToMove = commanders[mover].controller !== 'human';
  const humanToMove = !aiToMove && !gameState.winner;
  const { terms } = gameState;
  /** Whose supply and reserves to show: the only human's, or else those of whoever is moving. */
  const ours = onlyHuman(commanders) ?? mover;
  const result = getResult(gameState);

  useEffect(() => {
    try {
      localStorage.setItem('regiments.view', viewMode);
    } catch {
      /* storage unavailable */
    }
  }, [viewMode]);

  useEffect(() => {
    fetch('/llm_instruction.md')
      .then(res => res.text())
      .then(text => setAiInstructions(text))
      .catch(err => console.error("Failed to load AI instructions", err));
  }, []);

  const rotationForMatch = viewRotation(commanders, terms, gameState.currentPlayer);
  useEffect(() => {
    if (inBattle) setMapRotation(rotationForMatch);
  }, [inBattle, rotationForMatch]);

  const addBattlefieldLog = (msg: string) => {
    setGameState(prev => ({
      ...prev,
      battlefieldLogs: [msg, ...prev.battlefieldLogs].slice(0, 20)
    }));
  };

  // Animations play for a second and are then dropped. The rules do not use a
  // clock, so the moment each one first appeared is remembered here.
  const animationsSeen = useRef(new Map<string, number>());
  useEffect(() => {
    for (const { id } of gameState.animations) {
      if (!animationsSeen.current.has(id)) animationsSeen.current.set(id, Date.now());
    }
  }, [gameState.animations]);
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setGameState(prev => {
        const filtered = prev.animations.filter(a => now - (animationsSeen.current.get(a.id) ?? now) < 1000);
        if (filtered.length === prev.animations.length) return prev;
        return { ...prev, animations: filtered };
      });
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const rotateView = () => {
    setMapRotation(prev => (prev + 90) % 360);
    addBattlefieldLog("Adjusting tactical view perspective.");
  };

  const selectedUnit = gameState.regiments.find(r => r.id === gameState.selectedUnitId);
  const canCommand = humanToMove && selectedUnit?.owner === gameState.currentPlayer;

  /** Runs commands on the battle and keeps animations that are still playing. */
  const runCommands = (cmd: string) => {
    const result = applyCommands(gameState, cmd);
    setGameState(prev => ({ ...result.newState, animations: [...prev.animations, ...result.newState.animations] }));
    if (result.exportRequested) exportLogs();
    return result;
  };

  // Clicks and buttons use the same commands as the CLI and the AI generals, so
  // everyone plays by the same rules. Refused orders are explained in the log.
  const giveOrder = (cmd: string) => {
    const { error } = runCommands(cmd);
    if (error) addBattlefieldLog(error);
  };

  const executeCommand = (cmd: string) => {
    setCommandError(runCommands(cmd).error);
    setCommandInput('');
  };

  const reach = useMemo(
    () => (selectedUnit ? computeReach(selectedUnit, gameState) : null),
    [selectedUnit, gameState.regiments, gameState.map]
  );

  /** `marchFar` lets a click on any tile in reach march there, as in the 3D view. */
  const handleTileClick = (x: number, y: number, marchFar = false) => {
    if (gameState.winner) return;

    const unitAtTile = gameState.regiments.find(r => r.x === x && r.y === y);

    if (selectedUnit && canCommand) {
      const dist = Math.max(Math.abs(selectedUnit.x - x), Math.abs(selectedUnit.y - y));

      if (unitAtTile && unitAtTile.owner !== gameState.currentPlayer) {
        if (dist <= selectedUnit.range && !selectedUnit.hasAttacked && selectedUnit.mp >= 1) {
          if (!isTargetInFiringLine(selectedUnit, x, y)) {
            addBattlefieldLog(selectedUnit.isPalisaded ? "Palisaded cannons have a limited firing arc!" : "Line Infantry can only shoot straight!");
            return;
          }
          giveOrder(`eg ${selectedUnit.id} ${unitAtTile.id}`);
          return;
        }
      }

      if (!unitAtTile) {
        if (selectedUnit.isBoxFormation) {
          addBattlefieldLog("Line Infantry cannot move while in Box Formation!");
          return;
        }
        if (dist === 1 && !getZoCStatus(x, y, selectedUnit, gameState.regiments).canPass) {
          addBattlefieldLog("Infantry cannot bypass enemy line formation!");
          return;
        }
        if ((dist === 1 || marchFar) && reach && costTo(reach, x, y) !== null) {
          giveOrder(`mv ${selectedUnit.id} ${x}:${y}`);
          return;
        }
      }
    }

    setGameState(prev => ({ ...prev, selectedUnitId: unitAtTile ? unitAtTile.id : null }));
  };

  /** The bot gives its orders one by one, with a pause after each. */
  const runBotTurn = useCallback(async () => {
    const run = ++aiRunRef.current;
    setIsAiThinking(true);
    let battle = gameState;
    const turn = botTurn(battle);
    for (let step = turn.next(); step.done !== true; step = turn.next(battle)) {
      const { newState } = applyCommands(battle, step.value);
      battle = newState;
      const turnOver = newState.winner !== null || newState.currentPlayer !== mover;
      // Leave alone what the player has selected, and animations that are still playing.
      setGameState(prev => ({
        ...newState,
        selectedUnitId: turnOver ? null : prev.selectedUnitId,
        animations: [...prev.animations, ...newState.animations],
      }));
      if (turnOver) break;
      await new Promise(resolve => setTimeout(resolve, BOT_PACE));
      if (run !== aiRunRef.current) return;
    }
    setIsAiThinking(false);
  }, [gameState, mover]);

  const runAiTurn = useCallback(async () => {
    const config = match[mover].ai;
    const apiKey = config.apiKey;
    const run = ++aiRunRef.current;
    const stopIfCalledOff = () => {
      if (run !== aiRunRef.current) throw new CalledOff();
    };

    setIsAiThinking(true);
    setAiMonologue(null);
    
    // LangSmith tracing setup
    let parentRunId: string | undefined;
    let client: Client | undefined;

    // Helper for exponential backoff
    const retryWithBackoff = async <T extends unknown>(fn: () => Promise<T>, maxRetries = 3): Promise<T> => {
      let lastError: any;
      for (let i = 0; i < maxRetries; i++) {
        try {
          return await fn();
        } catch (error: any) {
          lastError = error;
          const isRateLimit = error?.message?.includes('429') || error?.status === 429 || JSON.stringify(error).includes('429');
          if (isRateLimit && i < maxRetries - 1) {
            const delay = Math.pow(2, i) * 2000 + Math.random() * 1000;
            addBattlefieldLog(`AI Player ${gameState.currentPlayer} is hitting rate limits. Retrying in ${Math.round(delay/1000)}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            stopIfCalledOff();
            continue;
          }
          throw error;
        }
      }
      throw lastError;
    };

    try {
      const ai = new GoogleGenAI({ 
        apiKey,
        vertexai: config.useVertexAI
      });
      let currentGameState = gameState;
      let turnEnded = false;
      let iteration = 0;
      let turnOutput = "";

      // Start a chat session to maintain context across iterations
      const chat = ai.chats.create({
        model: config.model,
        config: {
          systemInstruction: aiInstructions,
        },
      });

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
            model: config.model
          },
          project_name: config.langsmithProject || 'regiments-simulation',
        });
      }

      while (!turnEnded && iteration < MAX_ITERATIONS) {
        const prompt = buildPrompt(currentGameState, iteration, turnOutput);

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
            response = await retryWithBackoff(() => chat.sendMessage({ message: prompt }));
            await client.updateRun(runId, {
              outputs: { response: response.text },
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
          response = await retryWithBackoff(() => chat.sendMessage({ message: prompt }));
        }

        stopIfCalledOff();
        const responseText = response.text;
        if (!responseText) {
          throw new Error("Empty response from AI");
        }

        // Extract monologue (text before the first code block)
        const monologue = responseText.split('```')[0].trim();
        if (monologue) {
          setAiMonologue(monologue);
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
          setGameState(prev => ({ ...prev, monologueHistory: [...prev.monologueHistory, newMonologueEntry] }));
        }

        const commandMatch = responseText.match(/```(?:bash|text|cli|sh)?\s*([\s\S]*?)```/i);
        let commands = commandMatch ? commandMatch[1].trim().split('\n') : [];

        if (commands.length === 0) {
          // Fallback: try to find lines that look like commands in the whole text
          // This handles cases where the AI forgets triple backticks
          const lines = responseText.split('\n');
          const commandKeywords = ['mv', 'eg', 'ent', 'rtr', 'rtl', 'rlt', 'rtn', 'rte', 'rts', 'rtw', 'box', 'pal', 'sel', 'spawn', 'withdraw', 'end', 'ls', 'whoami', 'status', 'help', 'clear'];
          commands = lines.filter(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return false;
            const firstWord = trimmed.toLowerCase().split(' ')[0];
            return commandKeywords.includes(firstWord);
          });
        }

        if (commands.length > 0) {
          addBattlefieldLog(`AI Player ${currentGameState.currentPlayer} (${config.model}) is executing commands...`);
          
          let iterationLogs: string[] = [];
          let iterationCli: string[] = [];

          for (const cmd of commands) {
            const trimmedCmd = cmd.trim();
            if (!trimmedCmd || trimmedCmd.startsWith('#')) continue;

            // Execute one command
            const { newState, logs, cli, error, exportRequested } = applyCommands(currentGameState, trimmedCmd);
            if (exportRequested) exportLogs();
            
            // Update the UI immediately, without taking away what the player is looking at.
            const selectionMoved = newState.selectedUnitId !== currentGameState.selectedUnitId;
            currentGameState = newState;
            setGameState(prev => (selectionMoved ? newState : { ...newState, selectedUnitId: prev.selectedUnitId }));
            
            iterationLogs = [...logs, ...iterationLogs];
            iterationCli = [...cli, ...iterationCli];
            
            if (error) {
              iterationCli = [`ERROR: ${error} (cmd: ${trimmedCmd})`, ...iterationCli];
              // Continue to next command instead of breaking
            }

            // Ask the battle, not the text: "end # done" ends the turn too.
            if (currentGameState.currentPlayer !== gameState.currentPlayer || currentGameState.winner) {
              turnEnded = true;
              break;
            }

            await new Promise(resolve => setTimeout(resolve, 800));
            stopIfCalledOff();
          }

          // Collect output for AI's next iteration
          turnOutput += `\n--- Iteration ${iteration + 1} Results ---\n`;
          turnOutput += iterationCli.reverse().join('\n') + '\n' + iterationLogs.reverse().join('\n') + '\n';
        } else {
          // No commands found, assume AI is done or confused
          turnEnded = true;
        }

        iteration++;
        if (!turnEnded && iteration < MAX_ITERATIONS) {
          addBattlefieldLog(`AI Player ${currentGameState.currentPlayer} is analyzing results...`);
          // Increased delay to stay under RPM limits
          await new Promise(resolve => setTimeout(resolve, 3500));
          stopIfCalledOff();
        }
      }

      // Final safety check: if the turn hasn't ended after all iterations, force an end
      // This prevents the game from getting stuck if the AI fails to issue 'end'
      if (currentGameState.currentPlayer === gameState.currentPlayer && !currentGameState.winner) {
        addBattlefieldLog(`AI Player ${currentGameState.currentPlayer} turn timed out. Forcing end.`);
        const { newState } = applyCommands(currentGameState, 'end');
        setGameState(newState);
      }

      // Update LangSmith parent run with end time
      if (client && parentRunId) {
        await client.updateRun(parentRunId, {
          end_time: Date.now()
        });
      }

      // Clear monologue after turn ends
      setTimeout(() => setAiMonologue(null), 3000);
    } catch (error: any) {
      const calledOff = error instanceof CalledOff;
      if (!calledOff) console.error("AI Turn Error:", error);
      const isRateLimit = error?.message?.includes('429') || error?.status === 429 || JSON.stringify(error).includes('429');
      if (calledOff) {
        // The battle was reset or the player took over: nothing to report.
      } else if (isRateLimit) {
        addBattlefieldLog(`CRITICAL: AI Player ${gameState.currentPlayer} hit API rate limits. Wait a minute, then open "Players" to try again, use another key or take command yourself.`);
      } else {
        addBattlefieldLog(`AI Player ${mover} encountered an error during its turn. Open "Players" to try again or take command yourself.`);
      }
      
      // Update LangSmith parent run with error
      if (client && parentRunId) {
        await client.updateRun(parentRunId, {
          error: error instanceof Error ? error.message : String(error),
          end_time: Date.now()
        }).catch(err => console.error("Failed to update LangSmith run with error:", err));
      }
    } finally {
      if (run === aiRunRef.current) setIsAiThinking(false);
    }
  }, [aiInstructions, gameState, match, mover]);

  useEffect(() => {
    if (inBattle && briefing !== 'before' && aiToMove && !gameState.winner && !isAiThinking) {
      // Check if we've already started processing this turn/player
      if (aiTurnRef.current?.turn === gameState.turn && aiTurnRef.current?.player === gameState.currentPlayer) {
        return;
      }

      // Small delay before AI starts its turn
      const timer = setTimeout(() => {
        aiTurnRef.current = { turn: gameState.turn, player: gameState.currentPlayer };
        if (commanders[mover].controller === 'bot') runBotTurn();
        else runAiTurn();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [inBattle, briefing, aiToMove, gameState.currentPlayer, gameState.winner, gameState.turn, isAiThinking, runAiTurn, runBotTurn, commanders, mover, aiAttempt]);

  /** Drops an AI turn in progress. If it is still an AI's turn afterwards, it starts afresh. */
  const callOffAi = () => {
    aiRunRef.current += 1;
    aiTurnRef.current = null;
    setAiAttempt(n => n + 1);
    setIsAiThinking(false);
    setAiMonologue(null);
  };

  /** Opens the battlefield. */
  const enterBattle = (battle: GameState, settings: MatchSettings, briefingFirst = true) => {
    callOffAi();
    animationsSeen.current.clear();
    setGameState(battle);
    // Set here and not only by the effect above, so that the 3D camera starts in the right place.
    setMapRotation(viewRotation(settings, battle.terms, battle.currentPlayer));
    setMatch(settings);
    setEditing(null);
    setResolvedFrom(null);
    setWatching(0);
    setBriefing(briefingFirst ? 'before' : null);
    setInBattle(true);
  };

  /** Starts the chosen battle from the beginning. */
  const startBattle = (settings: MatchSettings) => enterBattle(createBattle(scenario.setup(newSeed())), settings);

  // -- the operation -------------------------------------------------------------

  const startOperation = (side: Side) => {
    operation.start(side, newSeed());
    setBriefed(false);
  };

  /** Goes on with a saved operation, on the battlefield if it was saved there. */
  const resumeOperation = (saved: Session) => {
    operation.resume(saved);
    setBriefed(true);
    if (saved.battle) enterBattle(saved.battle, withControllers(match, saved.side === 1 ? 'human' : 'bot', saved.side === 2 ? 'human' : 'bot'), false);
  };

  /** Fights the battle that the operation is waiting for. */
  const fightForOperation = (watch: boolean) => {
    const { campaign, side } = operation.session!;
    enterBattle(pendingBattle(campaign), withControllers(match, !watch && side === 1 ? 'human' : 'bot', !watch && side === 2 ? 'human' : 'bot'), !watch);
  };

  const backToOperation = () => {
    callOffAi();
    operation.conclude(gameState);
    setInBattle(false);
  };

  // A battle of the operation can be left and gone on with later. One that only the computer fights can just as well be started again.
  const { keepBattle } = operation;
  const watchedOnly = SIDES.every(s => match[s].controller === 'bot');
  useEffect(() => {
    if (inBattle && operation.session && !watching && !watchedOnly) keepBattle(gameState);
  }, [inBattle, operation.session, watching, watchedOnly, gameState, keepBattle]);

  /** Lets two bots fight the battle to its end, from where it stands. */
  const resolveBattle = () => {
    callOffAi();
    setResolvedFrom(gameState);
    setGameState({ ...autoResolve(gameState), animations: [], selectedUnitId: null });
    setWatching(0);
    setBriefing(null);
  };

  /** Goes back to where the battle was auto-resolved and shows it move by move. It ends the same way. */
  const watchBattle = () => {
    if (!resolvedFrom) return;
    callOffAi();
    animationsSeen.current.clear();
    setGameState({ ...resolvedFrom, animations: [], selectedUnitId: null });
    setWatching(n => n + 1);
  };

  /** Changes who commands during a battle. */
  const applySettings = (settings: MatchSettings) => {
    callOffAi();
    setMatch(settings);
    setEditing(null);
    // Whoever takes over now decides how the battle ends.
    if (!gameState.winner) setResolvedFrom(null);
    setWatching(0);
  };

  const leaveBattle = () => {
    callOffAi();
    operation.close();
    setBriefing(null);
    setInBattle(false);
  };

  const exportLogs = () => {
    const content = `Battle: ${terms.title}\nSeed: ${gameState.seed}\n${result ? `Result: ${result.reason}\n` : ''}\n--- BATTLEFIELD LOGS ---\n${gameState.battlefieldLogs.join('\n')}\n\n--- CLI HISTORY ---\n${gameState.cliHistory.join('\n')}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `regiments_${terms.id}_turn_${gameState.turn}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const settingsDialog = editing && (
    <MatchSettingsDialog
      match={editing}
      terms={inBattle ? terms : scenario.terms}
      submitLabel={inBattle ? 'Apply' : 'To Battle'}
      onSubmit={inBattle ? applySettings : startBattle}
      onClose={() => setEditing(null)}
    />
  );

  if (!inBattle && operation.session) {
    return (
      <CampaignScreen
        game={operation}
        session={operation.session}
        briefed={briefed}
        onBriefed={() => setBriefed(true)}
        onFight={fightForOperation}
        onAgain={() => startOperation(operation.session!.side)}
        onMenu={operation.close}
      />
    );
  }

  if (!inBattle) {
    return (
      <>
        <MainMenu
          scenario={scenario}
          onPick={setScenario}
          onStart={startOperation}
          onResume={resumeOperation}
          onPlay={(one, two) => {
            const settings = withControllers(match, one, two);
            if (one === 'human' && two === 'human') startBattle(settings);
            else setEditing(settings);
          }}
        />
        {settingsDialog}
      </>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0] overflow-hidden">
      {/* Header */}
      <header className="border-b border-[#141414] p-4 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tighter uppercase italic font-serif">Regiments</h1>
          <p className="text-[10px] uppercase tracking-widest opacity-50 font-mono">{operation.session ? `The battle of ${terms.title}` : terms.title}</p>
        </div>
        <div className="flex gap-4 xl:gap-8 items-center">
          {isAiThinking && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 px-3 py-1 bg-[#141414] text-[#E4E3E0] text-[10px] font-bold uppercase tracking-widest animate-pulse"
            >
              <Cpu size={12} className="animate-spin" /> 
              {commanders[mover].controller === 'bot' ? `${CONTROLLER_NAMES.bot} is moving...` : `AI Player ${gameState.currentPlayer} is processing...`}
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
            <button 
              onClick={() => setEditing(commanders)}
              // The result of a battle that counts for an operation cannot be changed by fighting it again.
              disabled={!!operation.session && watching > 0}
              className="p-2 border border-[#141414] enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0] disabled:opacity-30 transition-colors flex items-center gap-2 text-[10px] uppercase font-bold tracking-tighter"
              title="Who commands each side"
            >
              <Settings size={14} /> Players
            </button>
            <button 
              onClick={() => setBriefing('during')}
              className="p-2 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors flex items-center gap-2 text-[10px] uppercase font-bold tracking-tighter"
              title="How each side wins this battle"
            >
              <Info size={14} /> Briefing
            </button>
          </div>
          {terms.economy === 'supply' && (
            <div className="text-right">
              <p className="text-[10px] uppercase opacity-50 font-mono italic">Supply</p>
              <p className="text-xl font-bold font-mono text-blue-600">{gameState.supply[ours]}</p>
            </div>
          )}
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-50 font-mono italic">Turn</p>
            <p className="text-xl font-bold font-mono whitespace-nowrap">{gameState.turn}{terms.turnLimit !== null && <span className="text-sm opacity-50"> of {terms.turnLimit}</span>}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-50 font-mono italic">To Move</p>
            <p className={cn("text-xl font-bold uppercase whitespace-nowrap", sideText(mover))}>
              {terms.armies[mover].name}
            </p>
          </div>
          <button 
            onClick={leaveBattle}
            className="p-2 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
            title={operation.session ? 'Back to the main menu. The operation and this battle are saved.' : 'Leave this battle and choose another'}
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </header>

      <BattleStatus state={gameState} side={ours} />

      <main className="flex-1 flex overflow-hidden relative">
        {/* AI Monologue Bubble */}
        <AnimatePresence>
          {aiMonologue && (
            <motion.div
              initial={{ opacity: 0, x: 20, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 10, scale: 0.9 }}
              className={cn(
                "absolute z-[60] bottom-8 transition-all duration-300 max-w-[500px] w-full px-6 py-4 border-2 border-[#141414] shadow-2xl font-serif italic text-sm leading-relaxed bg-white",
                isRightSidebarOpen ? "right-[280px]" : "right-8",
                gameState.currentPlayer === 1 ? "text-blue-900 border-blue-900" : "text-red-900 border-red-900"
              )}
            >
              <div className="absolute -top-2 right-8 w-4 h-4 bg-white border-l-2 border-t-2 border-inherit rotate-45" />
              <p className="relative z-10">"{aiMonologue}"</p>
              <div className="mt-3 flex items-center justify-end gap-2 not-italic font-sans font-bold uppercase text-[9px] opacity-40">
                <Cpu size={10} /> AI General {gameState.currentPlayer} Strategic Insight
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sidebar Left: Unit Info */}
        <AnimatePresence>
          {isLeftSidebarOpen && (
            <motion.aside 
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 320, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="border-r border-[#141414] flex flex-col gap-6 overflow-hidden bg-[#E4E3E0] z-20"
            >
              <div className="w-80 p-6 flex flex-col gap-6 overflow-y-auto h-full">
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
                              <p className="text-[10px] uppercase opacity-50 font-mono italic">{selectedUnit.type.replace('_', ' ')}</p>
                            </div>
                            <span className={cn(
                              "px-2 py-0.5 text-[10px] font-bold uppercase border border-[#141414]",
                              selectedUnit.owner === 1 ? "bg-blue-100" : "bg-red-100"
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
                            {selectedUnit.isEntrenched && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Shield size={10} /> Entrenched +{ENTRENCH_DEFENSE * 100}
                              </div>
                            )}
                            {selectedUnit.isPalisaded && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Fence size={10} /> Palisaded +{PALISADE_DEFENSE * 100}
                              </div>
                            )}
                            {selectedUnit.isBoxFormation && (
                              <div className="px-2 py-1 bg-[#141414] text-[#E4E3E0] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                <Square size={10} /> Box Formation
                              </div>
                            )}
                            {(() => {
                              const tile = gameState.map[selectedUnit.y][selectedUnit.x];
                              const bonus = getTerrainDefenseFor(selectedUnit.type, tile.terrain);
                              if (bonus !== 0) {
                                const label = tile.terrain === 'mountain' ? 'Hill' : tile.terrain === 'buildings' ? 'Village' : tile.terrain.replace('_', ' ');
                                const value = Math.round(bonus * 100);
                                return (
                                  <div className="px-2 py-1 border border-[#141414] text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1">
                                    <MapPin size={10} /> {label} {value > 0 ? '+' : ''}{value}
                                  </div>
                                );
                              }
                              return null;
                            })()}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="grid grid-cols-2 gap-1">
                              <button 
                                onClick={() => giveOrder(`rtl ${selectedUnit.id}`)}
                                disabled={selectedUnit.mp < 1 || !canCommand}
                                className="py-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] disabled:opacity-30 transition-all flex items-center justify-center"
                                title="Rotate CCW (1 MP)"
                              >
                                <RotateCcw size={14} />
                              </button>
                              <button 
                                onClick={() => giveOrder(`rtr ${selectedUnit.id}`)}
                                disabled={selectedUnit.mp < 1 || !canCommand}
                                className="py-3 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] disabled:opacity-30 transition-all flex items-center justify-center"
                                title="Rotate CW (1 MP)"
                              >
                                <RotateCw size={14} />
                              </button>
                            </div>
                            <button 
                              onClick={() => giveOrder(`ent ${selectedUnit.id}`)}
                              disabled={selectedUnit.mp < 1 || selectedUnit.isEntrenched || !canCommand}
                              className="py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] disabled:opacity-30 transition-all flex items-center justify-center gap-2"
                            >
                              <Shield size={14} /> Entrench
                            </button>
                          </div>

                          {selectedUnit.type === 'line_infantry' && (
                            <button 
                              onClick={() => giveOrder(`box ${selectedUnit.id}`)}
                              disabled={selectedUnit.mp < 1 || !canCommand}
                              className={cn(
                                "w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest transition-all flex items-center justify-center gap-2",
                                selectedUnit.isBoxFormation ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
                              )}
                            >
                              <Square size={14} /> {selectedUnit.isBoxFormation ? 'Disband Box' : 'Form Box'} (1 MP)
                            </button>
                          )}

                          {selectedUnit.type === 'cannon' && (
                            <button 
                              onClick={() => giveOrder(`pal ${selectedUnit.id}`)}
                              disabled={selectedUnit.mp < 1 || !canCommand}
                              className={cn(
                                "w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest transition-all flex items-center justify-center gap-2",
                                selectedUnit.isPalisaded ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414] hover:text-[#E4E3E0]"
                              )}
                            >
                              <Fence size={14} /> {selectedUnit.isPalisaded ? 'Remove Palisades' : 'Erect Palisades'} (all MP)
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

                <Reinforcements state={gameState} side={ours} disabled={!humanToMove} onOrder={giveOrder} />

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
        <section className={cn("flex-1 relative overflow-hidden", viewMode === '3d' ? "bg-[#c9d2c6]" : "bg-[#D1D0CC]")}>
          {viewMode === '3d' ? (
            <Suspense fallback={
              <div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] uppercase tracking-widest opacity-50">
                Surveying the battlefield…
              </div>
            }>
              <BattlefieldView
                key={`${gameState.seed}:${watching}`}
                gameState={gameState}
                mapRotation={mapRotation}
                aiMode={SIDES.some(s => commanders[s].controller !== 'human')}
                canCommand={canCommand}
                onTileClick={(x, y) => handleTileClick(x, y, true)}
                onTileHover={setHoveredTile}
              />
            </Suspense>
          ) : (
          <div className="absolute inset-0 overflow-auto p-12 flex">
          <motion.div 
            animate={{ rotate: mapRotation }}
            transition={{ type: 'spring', stiffness: 100, damping: 20 }}
            className="grid gap-0 border border-[#141414] shadow-2xl relative shrink-0 m-auto"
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
                const zocStatus = selectedUnit && !unit ? getZoCStatus(x, y, selectedUnit, gameState.regiments) : { canPass: true, takesDamage: false };
                const dx = selectedUnit ? Math.abs(selectedUnit.x - x) : 0;
                const dy = selectedUnit ? Math.abs(selectedUnit.y - y) : 0;
                const dist = Math.max(dx, dy);
                
                const canMoveTo = selectedUnit && canCommand && !unit && dist === 1 && !selectedUnit.isBoxFormation && !selectedUnit.isPalisaded && reach !== null && costTo(reach, x, y) !== null;
                const canAttack = selectedUnit && canCommand && unit && unit.owner !== gameState.currentPlayer && dist <= selectedUnit.range && !selectedUnit.hasAttacked && selectedUnit.mp >= 1 && isTargetInFiringLine(selectedUnit, x, y);

                const isDangerous = zocStatus.takesDamage;

                const isInFiringRange = selectedUnit && dist > 0 && dist <= selectedUnit.range && isTargetInFiringLine(selectedUnit, x, y);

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
                      canAttack && "after:absolute after:inset-2 after:border-2 after:border-dashed after:border-red-500/40"
                    )}
                    style={{ width: TILE_SIZE, height: TILE_SIZE }}
                  >
                    {/* Terrain Icon (Subtle) */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none" style={{ rotate: `${-mapRotation}deg` }}>
                      {tile.terrain === 'forest' && <Trees size={24} />}
                      {tile.terrain === 'mountain' && <Mountain size={24} />}
                      {tile.terrain === 'buildings' && <Home size={24} />}
                      {tile.terrain === 'road' && <Route size={24} />}
                      {tile.terrain === 'supply_node' && (
                        <div className={cn(
                          "absolute inset-0 flex items-center justify-center border-2 border-dotted",
                          tile.owner === 1 ? "border-blue-500/60" : tile.owner === 2 ? "border-red-500/60" : "border-[#141414]/20"
                        )}>
                          <CircleDot size={20} className={tile.owner === 1 ? "text-blue-600" : tile.owner === 2 ? "text-red-600" : "text-[#141414]/40"} />
                        </div>
                      )}
                      {tile.terrain === 'capture_point' && (
                        <div className={cn(
                          "absolute inset-0 flex items-center justify-center border-4 border-double",
                          tile.owner === 1 ? "border-blue-500/80" : tile.owner === 2 ? "border-red-500/80" : "border-[#141414]/40"
                        )}>
                          <Target size={28} className={cn(
                            "animate-pulse",
                            tile.owner === 1 ? "text-blue-600" : tile.owner === 2 ? "text-red-600" : "text-[#141414]/60"
                          )} />
                        </div>
                      )}
                      {tile.terrain === 'command_center' && (
                        <div className={cn(
                          "absolute inset-0 flex items-center justify-center border-2 border-dashed",
                          tile.owner === 1 ? "border-blue-500/40" : "border-red-500/40"
                        )}>
                          <Flag size={24} className={tile.owner === 1 ? "text-blue-600" : "text-red-600"} />
                        </div>
                      )}
                    </div>

                    {/* Unit */}
                    {unit && (
                      <motion.div 
                        layoutId={unit.id}
                        className={cn(
                          "absolute inset-2 flex flex-col items-center justify-center border-2 shadow-sm",
                          unit.owner === 1 ? "bg-blue-600 border-blue-900 text-white" : "bg-red-600 border-red-900 text-white",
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
                          const bonus = getTerrainDefenseFor(unit.type, tile.terrain);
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
                            className="h-full bg-white" 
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
          </div>
          )}

          {result && (
            <ResultOverlay
              result={result}
              side={operation.session?.side ?? onlyHuman(match)}
              onAgain={operation.session ? undefined : () => startBattle(match)}
              onMenu={operation.session ? backToOperation : leaveBattle}
              menuLabel={operation.session ? 'Back to the Campaign' : 'Choose a Battle'}
              onWatch={resolvedFrom ? watchBattle : undefined}
            />
          )}
        </section>

        {/* Sidebar Right: Controls */}
        <AnimatePresence>
          {isRightSidebarOpen && (
            <motion.aside 
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 256, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="border-l border-[#141414] flex flex-col gap-8 overflow-hidden bg-[#E4E3E0] z-20"
            >
              <div className="w-64 p-6 flex flex-col gap-8 h-full overflow-y-auto">
                <section>
                  <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4">Tactical HUD</h2>
                  <div className="space-y-4">
                    <button 
                      onClick={rotateView}
                      className="w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex items-center justify-center gap-2"
                    >
                      <Compass size={14} /> Rotate View
                    </button>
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
                             hoveredTile.terrain === 'capture_point' ? objectiveAt(terms, hoveredTile)?.name :
                             hoveredTile.terrain}
                          </p>
                          <p className="text-[10px] font-mono opacity-70">MP Cost: {getTerrainMpCost(hoveredTile.terrain)}</p>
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
                                m.player === 1 ? "border-blue-500 bg-blue-50/50" : "border-red-500 bg-red-50/50"
                              )}>
                                <div className="flex justify-between items-center mb-1 opacity-60 font-bold uppercase text-[8px]">
                                  <span>Turn {m.turn} - Player {m.player}</span>
                                  <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                                <p className="font-serif italic text-[#141414]/80">"{m.text}"</p>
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
                          <span className="ml-2 text-[8px] font-mono text-white uppercase tracking-widest">{commanders[mover].controller === 'bot' ? 'Computer moving' : 'AI Thinking'}</span>
                        </div>
                      )}
                      <textarea 
                        autoFocus
                        rows={3}
                        value={commandInput}
                        disabled={!humanToMove}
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
                    onClick={() => {
                      giveOrder('end');
                      setCommandInput('');
                      setCommandError(null);
                    }}
                    disabled={!humanToMove}
                    className="w-full py-6 disabled:opacity-30 bg-[#141414] text-[#E4E3E0] uppercase font-bold tracking-[0.2em] hover:bg-[#2a2a2a] transition-all flex items-center justify-center gap-3 group"
                  >
                    End Turn <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                  {/* The key takes back an unanswered question when the turn passes. */}
                  <div key={`${gameState.turn}-${mover}`}>
                    <WithdrawButton disabled={!humanToMove} onWithdraw={() => giveOrder('withdraw')} />
                  </div>
                </section>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </main>

      {settingsDialog}
      {briefing && (
        <BriefingDialog
          state={gameState}
          match={commanders}
          closeLabel={briefing === 'before' ? 'Begin' : 'Back to the battle'}
          onClose={() => setBriefing(null)}
          onResolve={gameState.winner || (operation.session && briefing === 'before') ? undefined : resolveBattle}
        />
      )}
    </div>
  );
}
