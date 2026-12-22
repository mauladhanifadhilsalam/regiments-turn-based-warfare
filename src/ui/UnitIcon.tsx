import React from 'react';
import { Crosshair, Footprints, Sword, Users, Wind } from 'lucide-react';
import { UnitType } from '../game/types';

const ICONS: Record<UnitType, { icon: typeof Users; size: number; strokeWidth?: number }> = {
  line_infantry: { icon: Users, size: 24, strokeWidth: 2.5 },
  light_infantry: { icon: Footprints, size: 22 },
  cannon: { icon: Crosshair, size: 24, strokeWidth: 2.5 },
  hussars: { icon: Sword, size: 24 },
  chasseurs: { icon: Wind, size: 22 },
};

/** The sign of a type of regiment, on the battlefield and in the lists of the campaign. */
export const UnitIcon = ({ type, scale = 1 }: { type: UnitType; scale?: number }) => {
  const { icon: Icon, size, strokeWidth } = ICONS[type];
  return <Icon size={size * scale} strokeWidth={strokeWidth} aria-hidden />;
};
