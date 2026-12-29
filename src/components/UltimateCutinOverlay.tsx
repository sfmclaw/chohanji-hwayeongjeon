import React from 'react';
import type { DualBondSkill, Officer } from '../types/game';
import { SpecialCutinOverlay } from './SpecialCutinOverlay';

interface UltimateCutinOverlayProps {
  officer: Officer;
  partnerOfficer?: Officer;
  dualSkill?: DualBondSkill;
  onComplete: () => void;
}

/**
 * 하위 호환 래퍼: 기존 단독/합체 오의 컷인을 SpecialCutinOverlay로 위임
 */
export const UltimateCutinOverlay: React.FC<UltimateCutinOverlayProps> = ({
  officer,
  partnerOfficer,
  dualSkill,
  onComplete,
}) => {
  const isDual = Boolean(dualSkill && partnerOfficer);
  if (!isDual && !officer.ultimate) return null;
  return (
    <SpecialCutinOverlay
      kind={isDual ? 'dual' : 'ultimate'}
      officer={officer}
      partnerOfficer={partnerOfficer}
      dualSkill={dualSkill}
      onComplete={onComplete}
    />
  );
};

export default UltimateCutinOverlay;
