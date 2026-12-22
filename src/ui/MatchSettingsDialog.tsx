import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { AiConfig, Controller, CONTROLLER_NAMES, MatchSettings, SIDES, sidesMissingKey } from '../game/match';
import { BattleTerms, Side } from '../game/types';
import { sideText } from './theme';

/** Chooses who commands each side, and sets up the AI generals. Mount it to open it. */
export const MatchSettingsDialog = ({ match, terms, submitLabel, onSubmit, onClose }: {
  match: MatchSettings;
  /** The battle these settings are for, to show what each player commands. */
  terms: BattleTerms;
  submitLabel: string;
  onSubmit: (match: MatchSettings) => void;
  onClose: () => void;
}) => {
  const [draft, setDraft] = useState(match);
  const missing = sidesMissingKey(draft);
  const setController = (side: Side, controller: Controller) =>
    setDraft(prev => ({ ...prev, [side]: { ...prev[side], controller } }));
  const setAi = (side: Side, change: Partial<AiConfig>) =>
    setDraft(prev => ({ ...prev, [side]: { ...prev[side], ai: { ...prev[side].ai, ...change } } }));

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-[#E4E3E0] border-2 border-[#141414] p-8 max-w-2xl w-full max-h-full overflow-y-auto shadow-2xl flex flex-col gap-6"
      >
        <div className="flex justify-between items-center border-b border-[#141414] pb-4">
          <h2 className="text-2xl font-bold uppercase tracking-tight">Who Commands?</h2>
          <button onClick={onClose} className="hover:rotate-90 transition-transform">
            <X size={24} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {SIDES.map(side => (
            <div key={side} className="space-y-4 p-4 border border-[#141414]/20 bg-white/50">
              <div className="flex items-center justify-between border-b border-[#141414] pb-2">
                <h3 className="font-bold uppercase text-sm">
                  Player {side}
                  {terms.armies[side].name !== `Player ${side}` && <span className={`block ${sideText(side)}`}>{terms.armies[side].name}</span>}
                </h3>
                <div className="flex border border-[#141414]" role="group" aria-label={`Player ${side} is commanded by`}>
                  {(['human', 'bot', 'llm'] as const).map(controller => (
                    <button
                      key={controller}
                      onClick={() => setController(side, controller)}
                      aria-pressed={draft[side].controller === controller}
                      className={`px-2 py-1 text-[10px] uppercase font-bold transition-colors ${draft[side].controller === controller ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414]/10'}`}
                    >
                      {controller === 'llm' ? 'AI' : CONTROLLER_NAMES[controller]}
                    </button>
                  ))}
                </div>
              </div>

              {terms.attacker !== null && (
                <p className="text-xs">{terms.attacker === side ? 'Attacks' : 'Defends'} in this battle.</p>
              )}

              {draft[side].controller !== 'llm' ? (
                <p className="text-[10px] uppercase font-mono opacity-50 leading-relaxed">
                  {draft[side].controller === 'human' ? 'Commanded by hand, with the mouse or the command line.' : 'Commanded by the built-in general. Needs no API key.'}
                </p>
              ) : (
              <>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold opacity-60">Gemini API Key</label>
                <input 
                  type="password"
                  value={draft[side].ai.apiKey}
                  onChange={(e) => setAi(side, { apiKey: e.target.value })}
                  placeholder="Paste your key here..."
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input 
                  type="checkbox"
                  id={`vertex-${side}`}
                  checked={draft[side].ai.useVertexAI || false}
                  onChange={(e) => setAi(side, { useVertexAI: e.target.checked })}
                  className="accent-[#141414]"
                />
                <label htmlFor={`vertex-${side}`} className="text-[10px] uppercase font-bold opacity-60 cursor-pointer">Use Vertex AI (Google Cloud)</label>
              </div>

              {draft[side].ai.useVertexAI && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold opacity-60">Project ID</label>
                    <input 
                      type="text"
                      value={draft[side].ai.projectId || ''}
                      onChange={(e) => setAi(side, { projectId: e.target.value })}
                      placeholder="my-project-id"
                      className="w-full p-2 bg-white border border-[#141414] font-mono text-[10px] focus:ring-1 focus:ring-[#141414] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold opacity-60">Location</label>
                    <input 
                      type="text"
                      value={draft[side].ai.location || ''}
                      onChange={(e) => setAi(side, { location: e.target.value })}
                      placeholder="us-central1"
                      className="w-full p-2 bg-white border border-[#141414] font-mono text-[10px] focus:ring-1 focus:ring-[#141414] outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold opacity-60">Model Selection</label>
                <select 
                  value={draft[side].ai.model}
                  onChange={(e) => setAi(side, { model: e.target.value })}
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                >
                  <optgroup label="Gemini 3 Series">
                    <option value="gemini-3-flash-preview">Gemini 3 Flash (Fast)</option>
                    <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Advanced)</option>
                    <option value="gemini-3.1-flash-lite-preview">Gemini 3.1 Flash Lite (Lite)</option>
                  </optgroup>
                  <optgroup label="Gemini 2.5 Series">
                    <option value="gemini-2.5-flash-latest">Gemini 2.5 Flash (Latest)</option>
                  </optgroup>
                  <optgroup label="Gemini 2.0 Series">
                    <option value="gemini-2.0-flash-exp">Gemini 2.0 Flash (Exp)</option>
                  </optgroup>
                  <optgroup label="Gemini 1.5 Series">
                    <option value="gemini-1.5-pro-latest">Gemini 1.5 Pro (Stable)</option>
                    <option value="gemini-1.5-flash-latest">Gemini 1.5 Flash (Stable)</option>
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1 pt-2 border-t border-[#141414]/10">
                <label className="text-[10px] uppercase font-bold opacity-60">LangSmith API Key (Optional)</label>
                <input 
                  type="password"
                  value={draft[side].ai.langsmithApiKey || ''}
                  onChange={(e) => setAi(side, { langsmithApiKey: e.target.value })}
                  placeholder="ls__..."
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold opacity-60">LangSmith Project</label>
                <input 
                  type="text"
                  value={draft[side].ai.langsmithProject || ''}
                  onChange={(e) => setAi(side, { langsmithProject: e.target.value })}
                  className="w-full p-2 bg-white border border-[#141414] font-mono text-xs focus:ring-1 focus:ring-[#141414] outline-none"
                />
              </div>
              </>
              )}
            </div>
          ))}
        </div>

        <div className="text-[10px] uppercase opacity-50 font-mono leading-relaxed">
          * Your API keys are kept in memory only and never saved to any server. 
          Configure different models for each player to see how they compete tactically.
        </div>

        {missing.length > 0 && (
          <p className="text-[10px] uppercase font-mono font-bold text-red-700">
            {missing.length === 2 ? 'Both players need' : `Player ${missing[0]} needs`} an API key to be commanded by the AI.
          </p>
        )}

        <div className="flex gap-4 mt-4">
          <button 
            onClick={() => {
              onSubmit(draft);
            }}
            disabled={missing.length > 0}
            className="flex-1 disabled:opacity-30 bg-[#141414] text-[#E4E3E0] p-3 uppercase font-bold hover:bg-opacity-90 transition-all"
          >
            {submitLabel}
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
