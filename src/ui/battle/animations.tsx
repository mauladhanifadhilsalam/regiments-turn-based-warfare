import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Fence, Shield, Square, Sword, Swords } from 'lucide-react';
import { GameAnimation } from '../../game/types';

/** Width of a tile on the flat map, in pixels. */
export const TILE_SIZE = 48;

/** What the last orders look like on the flat map: shots, charges, marches and losses. */
export const GameAnimations = ({ animations, mapRotation }: { animations: GameAnimation[]; mapRotation: number }) => {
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
            return (
              <div key={anim.id} className="absolute pointer-events-none">
                <motion.div
                  initial={{ x: fromX, y: fromY, opacity: 1, scale: 0.8, rotate: -mapRotation }}
                  animate={{ x: toX, y: toY, opacity: [1, 1, 0], scale: [0.8, 1.1, 1.5], rotate: -mapRotation }}
                  transition={{ duration: 0.7, ease: 'easeIn' }}
                  className="absolute -ml-4 -mt-4 text-white drop-shadow-[0_0_4px_rgba(0,0,0,0.8)]"
                >
                  <Swords size={32} />
                </motion.div>
                <motion.div
                  initial={{ x: toX, y: toY, opacity: 0, scale: 0.4 }}
                  animate={{ opacity: [0, 0.9, 0], scale: [0.4, 1.6, 2] }}
                  transition={{ duration: 0.5, delay: 0.55 }}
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
