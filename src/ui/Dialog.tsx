import React, { useEffect } from 'react';
import { motion } from 'motion/react';

/** The window that all dialogs of the campaign share. Without `onClose` it has to be answered. */
export const Dialog = ({ label, onClose, wide, children }: {
  label: string;
  onClose?: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) => {
  useEffect(() => {
    if (!onClose) return;
    const listen = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [onClose]);
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4" role="dialog" aria-modal="true" aria-label={label}>
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={`bg-[#E4E3E0] text-[#141414] border-2 border-[#141414] p-6 md:p-8 ${wide ? 'max-w-3xl' : 'max-w-xl'} w-full max-h-full overflow-y-auto shadow-2xl flex flex-col gap-5`}
      >
        {children}
      </motion.div>
    </div>
  );
};

const base = 'border border-[#141414] uppercase font-bold tracking-widest transition-colors disabled:opacity-30';
export const mainButton = `${base} bg-[#141414] text-[#E4E3E0] enabled:hover:bg-[#2a2a2a]`;
export const plainButton = `${base} enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0]`;
