import React from 'react';
import type { CharacterSectionKey } from '../../utils/sectionCharacters';

export interface CharacterDialogueBannerProps {
  section: CharacterSectionKey;
  variant?: 'default' | 'compact' | 'dark';
  customGreeting?: string;
  enableLocalFallbackReplies?: boolean;
  className?: string;
  onTalk?: (prompt?: string) => void;
}

/**
 * Intentionally renders null: all character interaction now lives in the
 * persistent pure-voice FloatingVoiceCharacter with zero inline text boxes or option chips.
 */
export const CharacterDialogueBanner: React.FC<CharacterDialogueBannerProps> = () => {
  return null;
};
