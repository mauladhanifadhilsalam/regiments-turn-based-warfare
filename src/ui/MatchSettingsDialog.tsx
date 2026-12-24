import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import {
  AI_MODELS, AI_PROVIDERS, isOpenRouterId, keyPatch, modelPatch, PROVIDERS, resolveAiModel, THINKING_LEVELS, thinkingLevelsFor,
} from '../ai/models';
import { commanderOf, DOCTRINES, doctrineOf, nationOf } from '../game/engine';
import { Controller, CONTROLLER_NAMES, MatchSettings, SIDES, sidesMissingKey, swapGenerals } from '../game/match';
import { AiConfig, GameState, Nation, Side, ThinkingLevelSetting } from '../game/types';
import { CommanderPortrait } from './CommanderPortrait';
import { ProviderIcon } from './ProviderIcon';
import { ARMY_UI, cn } from './theme';

/** The model menu's entry for typing in any OpenRouter model ID. */
const CUSTOM_MODEL = '__custom';

const field = 'w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none';
const caption = 'block text-[10px] uppercase font-bold opacity-60';

/** The service, model and manner of one AI general. */
const AiSettings = ({ side, nation, config, onChange }: {
  side: Side;
  nation: Nation;
  config: AiConfig;
  onChange: (change: Partial<AiConfig>) => void;
}) => {
  const [customOpen, setCustomOpen] = useState(false);
  const ai = resolveAiModel(config);
  const id = (name: string) => `${name}-${side}`;
  // An OpenRouter model typed in rather than picked from the list.
  const custom = ai.provider === 'openrouter' && (customOpen || (!!config.openrouterModel && !AI_MODELS.openrouter.some(m => m.id === config.openrouterModel)));
  const levels = thinkingLevelsFor(ai.info);
  return (
    <>
      <div className="space-y-1">
        <p className={caption}>AI provider</p>
        <div className="grid grid-cols-2 border border-[#141414]" role="radiogroup" aria-label={`Player ${side}'s AI provider`}>
          {PROVIDERS.map(p => (
            <button
              key={p}
              role="radio"
              aria-checked={ai.provider === p}
              onClick={() => onChange({ provider: p })}
              className={cn('p-2 text-left transition-all', ai.provider === p ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white hover:bg-[#141414]/10')}
            >
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase"><ProviderIcon provider={p} size={14} /> {AI_PROVIDERS[p].label}</span>
              <span className="block text-[9px] font-mono uppercase opacity-60 truncate">{AI_PROVIDERS[p].vendor}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={id('key')} className={caption}>{AI_PROVIDERS[ai.provider].label} API key</label>
        <input
          id={id('key')} type="password" autoComplete="off" value={ai.apiKey} className={field}
          onChange={e => onChange(keyPatch(ai.provider, e.target.value))}
          placeholder={AI_PROVIDERS[ai.provider].keyPlaceholder}
        />
        <p className="text-[9px] font-mono opacity-50">{AI_PROVIDERS[ai.provider].keyHint}</p>
      </div>

      {ai.provider === 'gemini' && (
        <>
          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input type="checkbox" checked={config.useVertexAI || false} onChange={e => onChange({ useVertexAI: e.target.checked })} className="accent-[#141414]" />
            <span className={caption}>Use Vertex AI (Google Cloud)</span>
          </label>
          {config.useVertexAI && (
            <div className="grid grid-cols-2 gap-2">
              {([['projectId', 'Project ID', 'my-project-id'], ['location', 'Location', 'us-central1']] as const).map(([name, label, example]) => (
                <label key={name} className="space-y-1">
                  <span className={caption}>{label}</span>
                  <input type="text" value={config[name] || ''} onChange={e => onChange({ [name]: e.target.value })} placeholder={example} className={field} />
                </label>
              ))}
            </div>
          )}
        </>
      )}

      <div className="space-y-1">
        <label htmlFor={id('model')} className={caption}>Model</label>
        <select
          id={id('model')} value={custom ? CUSTOM_MODEL : ai.model} className={field}
          onChange={e => {
            const other = e.target.value === CUSTOM_MODEL;
            setCustomOpen(other);
            onChange(modelPatch(ai.provider, other ? '' : e.target.value));
          }}
        >
          {AI_MODELS[ai.provider].map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          {ai.provider === 'openrouter' && <option value={CUSTOM_MODEL}>Another OpenRouter model…</option>}
        </select>
        {custom && (
          <>
            <input
              type="text" value={config.openrouterModel ?? ''} spellCheck={false} aria-label="OpenRouter model ID" className={field}
              onChange={e => onChange(modelPatch('openrouter', e.target.value.trim()))}
              placeholder="maker/model, e.g. qwen/qwen3.8-flash"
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
        <label htmlFor={id('thinking')} className={caption}>Thinking level</label>
        {levels.length > 1 ? (
          <select id={id('thinking')} value={ai.thinkingLevel} onChange={e => onChange({ thinkingLevel: e.target.value as ThinkingLevelSetting })} className={field}>
            {THINKING_LEVELS.filter(l => levels.includes(l.id)).map(l => <option key={l.id} value={l.id}>{l.label}: {l.hint}</option>)}
          </select>
        ) : (
          <p id={id('thinking')} className="p-2 border border-[#141414]/30 font-mono text-xs text-[#141414]/70">
            {levels.length === 1 ? `${THINKING_LEVELS.find(l => l.id === levels[0])!.label}: the only level this model offers`
              : ai.info.reasoning === 'none' ? 'None: this model answers without reasoning'
              : 'Built in: this model reasons, with no levels to choose'}
          </p>
        )}
      </div>

      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" checked={config.inCharacter !== false} onChange={e => onChange({ inCharacter: e.target.checked })} className="accent-[#141414] mt-0.5" />
        <span>
          <span className={caption}>In character</span>
          <span className="block text-[9px] font-mono opacity-50 leading-snug">
            Knows both commanders by name and writes like a {nation === 'french' ? 'French marshal (mon Dieu !)' : 'British general (steady, lads!)'}. Turn off for neutral prompts when comparing models.
          </span>
        </span>
      </label>

      <details className="pt-2 border-t border-[#141414]/10">
        <summary className={`${caption} cursor-pointer`}>Record the prompts with LangSmith (optional)</summary>
        <div className="mt-2 space-y-2">
          <input type="password" autoComplete="off" aria-label="LangSmith API key" value={config.langsmithApiKey || ''} onChange={e => onChange({ langsmithApiKey: e.target.value })} placeholder="ls__..." className={field} />
          <input type="text" aria-label="LangSmith project" value={config.langsmithProject || ''} onChange={e => onChange({ langsmithProject: e.target.value })} placeholder="Project" className={field} />
        </div>
      </details>
    </>
  );
};

/** Chooses who commands each side, and sets up the AI generals. Mount it to open it. */
export const MatchSettingsDialog = ({ match, battle, submitLabel, onSubmit, onClose }: {
  match: MatchSettings;
  /** The battle these settings are for, to show what each player commands. */
  battle: Pick<GameState, 'terms' | 'nations' | 'commanders' | 'doctrines'>;
  submitLabel: string;
  onSubmit: (match: MatchSettings) => void;
  onClose: () => void;
}) => {
  const [draft, setDraft] = useState(match);
  const { terms } = battle;
  const missing = sidesMissingKey(draft);
  const setController = (side: Side, controller: Controller) =>
    setDraft(prev => ({ ...prev, [side]: { ...prev[side], controller } }));
  const setAi = (side: Side, change: Partial<AiConfig>) =>
    setDraft(prev => ({ ...prev, [side]: { ...prev[side], ai: { ...prev[side].ai, ...change } } }));

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Who commands?">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-[#E4E3E0] border-2 border-[#141414] p-4 sm:p-8 max-w-2xl w-full max-h-full overflow-y-auto shadow-2xl flex flex-col gap-5 sm:gap-6"
      >
        <div className="flex justify-between items-center border-b border-[#141414] pb-4">
          <h2 className="text-xl sm:text-2xl font-bold uppercase tracking-tight">Who Commands?</h2>
          <button onClick={onClose} className="hover:rotate-90 transition-transform" aria-label="Close">
            <X size={24} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8 items-start">
          {SIDES.map(side => {
            const nation = nationOf(battle, side), { name } = terms.armies[side];
            const { controller, ai } = draft[side];
            const doctrine = battle.doctrines && doctrineOf(battle, side);
            return (
              <div key={side} className="space-y-4 p-4 border border-[#141414]/20 bg-white/50">
                <div className="border-b border-[#141414] pb-3 space-y-2">
                  <h3 className={cn('font-bold uppercase text-sm', ARMY_UI[nation].text)}>Player {side} · {name.replace(/^The /, '')}</h3>
                  <div className="flex items-center gap-2.5">
                    <CommanderPortrait name={commanderOf(battle, side)} nation={nation} size={34} />
                    <div className="min-w-0">
                      <p className="font-serif italic text-base leading-tight">{commanderOf(battle, side)}</p>
                      <p className="text-[10px] font-mono uppercase text-[#141414]/60">
                        {doctrine ? `${DOCTRINES[doctrine].name}, ` : ''}{terms.attacker !== null ? `${terms.attacker === side ? 'attacks' : 'defends'}, ` : ''}moves {terms.firstPlayer === side ? 'first' : 'second'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 border border-[#141414]" role="radiogroup" aria-label={`Player ${side} is commanded by`}>
                    {(['human', 'bot', 'llm'] as const).map(c => (
                      <button
                        key={c}
                        role="radio"
                        aria-checked={controller === c}
                        onClick={() => setController(side, c)}
                        className={cn('px-2 py-1.5 text-[10px] uppercase font-bold transition-colors', controller === c ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white hover:bg-[#141414]/10')}
                      >
                        {CONTROLLER_NAMES[c]}
                      </button>
                    ))}
                  </div>
                </div>

                {controller === 'llm'
                  ? <AiSettings side={side} nation={nation} config={ai} onChange={change => setAi(side, change)} />
                  : (
                    <p className="text-xs opacity-60 leading-relaxed">
                      {controller === 'human' ? 'Commanded by hand, with the mouse or the command line.' : 'Commanded by the built-in general. Needs no API key.'}
                    </p>
                  )}
              </div>
            );
          })}
        </div>

        <button
          onClick={() => setDraft(swapGenerals)}
          className="self-start px-3 py-2 border border-[#141414] text-[10px] uppercase font-bold tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
        >
          Swap the generals
        </button>

        {SIDES.some(s => draft[s].controller === 'llm') && (
          <p className="text-[10px] font-mono opacity-60 leading-relaxed">
            Your API keys are kept in memory only and never saved. Requests go straight from this browser to the service you choose.
          </p>
        )}

        {missing.length > 0 && (
          <p className="text-[10px] uppercase font-mono font-bold text-red-700" role="status">
            {missing.length === 2 ? 'Both players need' : `Player ${missing[0]} needs`} an API key to be commanded by an AI general.
          </p>
        )}

        <div className="flex gap-4">
          <button
            onClick={() => onSubmit(draft)}
            disabled={missing.length > 0}
            className="flex-1 disabled:opacity-30 bg-[#141414] text-[#E4E3E0] p-3 uppercase font-bold enabled:hover:bg-[#2a2a2a] transition-all"
          >
            {submitLabel}
          </button>
          <button onClick={onClose} className="px-6 border border-[#141414] uppercase font-bold hover:bg-[#141414] hover:text-[#E4E3E0] transition-all">
            Cancel
          </button>
        </div>
      </motion.div>
    </div>
  );
};
