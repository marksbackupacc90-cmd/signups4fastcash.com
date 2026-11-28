import React from 'react';
import { PvPLobbyArena } from './PvPLobbyArena';

interface GamesPanelProps {
  signedIn: boolean;
  onSignIn: () => void;
  inviteLobbyId?: string | null;
}

export const GamesPanel: React.FC<GamesPanelProps> = ({ signedIn, onSignIn, inviteLobbyId }) => (
  <PvPLobbyArena signedIn={signedIn} onSignIn={onSignIn} inviteLobbyId={inviteLobbyId} />
);
