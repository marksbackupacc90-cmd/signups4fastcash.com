import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, CircleDollarSign, Clock3, Coins, Copy, LoaderCircle, MessageCircle, RefreshCw, Share2, ShieldCheck, Swords } from 'lucide-react';

type RpsChoice = 'rock' | 'paper' | 'scissors';
type WagerCurrency = 'cash' | 'points';
type LobbyStateName = 'waiting' | 'active' | 'completed';

interface OpenLobby {
  id: string;
  player1Username: string;
  wagerAmount: number;
  currency: WagerCurrency;
  bestOf: 1 | 3 | 5;
  createdAt: string;
}

interface RpsLobbyState {
  lobby: {
    id: string;
    state: LobbyStateName;
    endedReason: 'settled' | 'expired' | null;
    wagerAmount: number;
    currency: WagerCurrency;
    bestOf: 1 | 3 | 5;
    createdAt: string;
    hostUsername?: string;
  };
  isParticipant: boolean;
  isPlayer1: boolean;
  joinable: boolean;
  roundsPlayed: number;
  player1Wins: number;
  player2Wins: number;
  yourChoice: RpsChoice | null;
  opponentMoveSubmitted: boolean;
  match?: {
    player1Choice: RpsChoice;
    player2Choice: RpsChoice;
    roundNumber: number;
    winnerId: string | null;
    outcome: 'player1' | 'player2' | 'draw';
    poolAmount: number;
    rakeAmount: number;
  };
}

class ArenaRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ArenaRequestError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isChoice(value: unknown): value is RpsChoice {
  return value === 'rock' || value === 'paper' || value === 'scissors';
}

function isCurrency(value: unknown): value is WagerCurrency {
  return value === 'cash' || value === 'points';
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

async function requestApi(path: string, options?: RequestInit): Promise<unknown> {
  const response = await fetch(path, { credentials: 'same-origin', ...options });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : 'The arena request could not be completed.';
    throw new ArenaRequestError(message, response.status);
  }
  if (!isRecord(payload)) throw new Error('The arena returned an invalid response.');
  return payload;
}

function parseOpenLobby(value: unknown): OpenLobby | null {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.player1Username !== 'string'
    || typeof value.wagerAmount !== 'number'
    || !Number.isFinite(value.wagerAmount)
    || !isCurrency(value.currency)
    || (value.bestOf !== 1 && value.bestOf !== 3 && value.bestOf !== 5)
    || typeof value.createdAt !== 'string') return null;
  return {
    id: value.id,
    player1Username: value.player1Username,
    wagerAmount: value.wagerAmount,
    currency: value.currency,
    bestOf: value.bestOf,
    createdAt: value.createdAt,
  };
}

function parseLobbyState(value: unknown): RpsLobbyState | null {
  if (!isRecord(value) || !isRecord(value.lobby)) return null;
  const lobby = value.lobby;
  if (typeof lobby.id !== 'string'
    || (lobby.state !== 'waiting' && lobby.state !== 'active' && lobby.state !== 'completed')
    || (lobby.endedReason !== null && lobby.endedReason !== 'settled' && lobby.endedReason !== 'expired')
    || typeof lobby.wagerAmount !== 'number'
    || !Number.isFinite(lobby.wagerAmount)
    || !isCurrency(lobby.currency)
    || (lobby.bestOf !== 1 && lobby.bestOf !== 3 && lobby.bestOf !== 5)
    || typeof lobby.createdAt !== 'string'
    || typeof value.isParticipant !== 'boolean'
    || typeof value.isPlayer1 !== 'boolean'
    || typeof value.joinable !== 'boolean'
    || !isNonNegativeInteger(value.roundsPlayed)
    || !isNonNegativeInteger(value.player1Wins)
    || !isNonNegativeInteger(value.player2Wins)
    || (value.yourChoice !== null && !isChoice(value.yourChoice))
    || typeof value.opponentMoveSubmitted !== 'boolean') return null;

  let match: RpsLobbyState['match'];
  if (value.match !== undefined) {
    if (!isRecord(value.match)
      || !isChoice(value.match.player1Choice)
      || !isChoice(value.match.player2Choice)
      || !isPositiveInteger(value.match.roundNumber)
      || (value.match.winnerId !== null && typeof value.match.winnerId !== 'string')
      || (value.match.outcome !== 'player1' && value.match.outcome !== 'player2' && value.match.outcome !== 'draw')
      || typeof value.match.poolAmount !== 'number'
      || !Number.isFinite(value.match.poolAmount)
      || typeof value.match.rakeAmount !== 'number'
      || !Number.isFinite(value.match.rakeAmount)) return null;
    match = {
      player1Choice: value.match.player1Choice,
      player2Choice: value.match.player2Choice,
      roundNumber: value.match.roundNumber,
      winnerId: typeof value.match.winnerId === 'string' ? value.match.winnerId : null,
      outcome: value.match.outcome,
      poolAmount: value.match.poolAmount,
      rakeAmount: value.match.rakeAmount,
    };
  }

  return {
    lobby: {
      id: lobby.id,
      state: lobby.state,
      endedReason: lobby.endedReason === 'settled' || lobby.endedReason === 'expired' ? lobby.endedReason : null,
      wagerAmount: lobby.wagerAmount,
      currency: lobby.currency,
      bestOf: lobby.bestOf,
      createdAt: lobby.createdAt,
      ...(typeof lobby.hostUsername === 'string' ? { hostUsername: lobby.hostUsername } : {}),
    },
    isParticipant: value.isParticipant,
    isPlayer1: value.isPlayer1,
    joinable: value.joinable,
    roundsPlayed: value.roundsPlayed,
    player1Wins: value.player1Wins,
    player2Wins: value.player2Wins,
    yourChoice: isChoice(value.yourChoice) ? value.yourChoice : null,
    opponentMoveSubmitted: value.opponentMoveSubmitted,
    ...(match ? { match } : {}),
  };
}

function maskUsername(username: string) {
  const parts = username.trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return 'Player';
  return parts.map((part) => `${part.slice(0, Math.min(2, part.length))}***`).join('_');
}

function formatWager(amount: number, currency: WagerCurrency) {
  return currency === 'cash'
    ? amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
    : `${amount.toLocaleString('en-US')} pts`;
}

const CHOICES: Array<{ value: RpsChoice; emoji: string }> = [
  { value: 'rock', emoji: '✊' },
  { value: 'paper', emoji: '✋' },
  { value: 'scissors', emoji: '✌️' },
];

interface PvPLobbyArenaProps {
  signedIn?: boolean;
  onSignIn?: () => void;
  compact?: boolean;
  inviteLobbyId?: string | null;
}

interface PvPBalance {
  cashBalance: number;
  pointsBalance: number;
  totalBalance: number;
}

export const PvPLobbyArena: React.FC<PvPLobbyArenaProps> = ({ signedIn, onSignIn, compact = false, inviteLobbyId }) => {
  const [isSignedIn, setIsSignedIn] = useState(signedIn === true);
  const [authLoading, setAuthLoading] = useState(signedIn === undefined);
  const [currency, setCurrency] = useState<WagerCurrency>('cash');
  const [wagerAmount, setWagerAmount] = useState('0.50');
  const [bestOf, setBestOf] = useState<1 | 3 | 5>(1);
  const [lobbies, setLobbies] = useState<OpenLobby[]>([]);
  const [room, setRoom] = useState<RpsLobbyState | null>(null);
  const [balance, setBalance] = useState<PvPBalance | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [loadingLobbies, setLoadingLobbies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyLobbyId, setBusyLobbyId] = useState('');
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (signedIn !== undefined) {
      setIsSignedIn(signedIn);
      setAuthLoading(false);
      return;
    }

    let active = true;
    const loadAuth = async () => {
      try {
        const payload = await requestApi('/api/auth/me');
        if (!isRecord(payload) || !('user' in payload)) throw new Error('Could not verify the current account.');
        if (active) setIsSignedIn(payload.user !== null);
      } catch (authError) {
        if (active) {
          setIsSignedIn(false);
          setError(authError instanceof Error ? authError.message : 'Could not verify the current account.');
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    void loadAuth();
    return () => { active = false; };
  }, [signedIn]);

  useEffect(() => {
    if (!isSignedIn) {
      setLobbies([]);
      setBalance(null);
      setLoadingLobbies(false);
      return;
    }
    let active = true;
    let timer: number | undefined;
    const loadLobbies = async () => {
      setLoadingLobbies(true);
      try {
        const payload = await requestApi('/api/v1/rps/lobbies');
        if (!isRecord(payload) || !Array.isArray(payload.lobbies)) throw new Error('The open rooms response was invalid.');
        const nextLobbies: OpenLobby[] = [];
        for (const item of payload.lobbies) {
          const lobby = parseOpenLobby(item);
          if (!lobby) throw new Error('An open room had invalid data.');
          nextLobbies.push(lobby);
        }
        if (active) {
          setLobbies(nextLobbies);
          setError('');
        }
      } catch (requestError) {
        if (active) {
          if (requestError instanceof ArenaRequestError && requestError.status === 401) setIsSignedIn(false);
          setError(requestError instanceof Error ? requestError.message : 'Could not load open rooms.');
        }
      } finally {
        if (active) {
          setLoadingLobbies(false);
          timer = window.setTimeout(() => void loadLobbies(), 7_000);
        }
      }
    };
    void loadLobbies();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isSignedIn, refreshIndex]);

  useEffect(() => {
    if (!isSignedIn) return;
    let active = true;
    let timer: number | undefined;
    const loadBalance = async () => {
      try {
        const payload = await requestApi('/api/v1/rps/balance');
        if (!isRecord(payload)
          || typeof payload.cashBalance !== 'number'
          || !Number.isFinite(payload.cashBalance)
          || typeof payload.pointsBalance !== 'number'
          || !Number.isSafeInteger(payload.pointsBalance)
          || typeof payload.totalBalance !== 'number'
          || !Number.isFinite(payload.totalBalance)) throw new Error('The PvP balance response was invalid.');
        if (active) setBalance({
          cashBalance: payload.cashBalance,
          pointsBalance: payload.pointsBalance,
          totalBalance: payload.totalBalance,
        });
      } catch (requestError) {
        if (active) handleApiError(requestError);
      } finally {
        if (active) timer = window.setTimeout(() => void loadBalance(), 10_000);
      }
    };
    void loadBalance();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isSignedIn]);

  useEffect(() => {
    if (!isSignedIn || !inviteLobbyId) return;
    let active = true;
    const loadInvite = async () => {
      setError('');
      try {
        const payload = await requestApi(`/api/v1/rps/lobbies/${encodeURIComponent(inviteLobbyId)}`);
        const invite = parseLobbyState(payload);
        if (!invite) throw new Error('The match invite could not be loaded.');
        if (active) {
          setRoom(invite);
          setNotice(invite.joinable ? 'You were invited to this match.' : '');
        }
      } catch (requestError) {
        if (active) handleApiError(requestError);
      }
    };
    void loadInvite();
    return () => { active = false; };
  }, [isSignedIn, inviteLobbyId]);

  useEffect(() => {
    const roomId = room?.lobby.id;
    const completed = room?.lobby.state === 'completed';
    if (!isSignedIn || !roomId || completed) return;
    let active = true;
    let timer: number | undefined;
    const pollRoom = async () => {
      try {
        const payload = await requestApi(`/api/v1/rps/lobbies/${encodeURIComponent(roomId)}`);
        const nextState = parseLobbyState(payload);
        if (!nextState) throw new Error('The match status response was invalid.');
        if (active) {
          setRoom(nextState);
          if (nextState.lobby.state === 'completed') {
            setNotice(nextState.lobby.endedReason === 'expired' ? 'This room expired.' : 'Match completed.');
            setError('');
          }
        }
      } catch (requestError) {
        if (active) {
          if (requestError instanceof ArenaRequestError && requestError.status === 401) setIsSignedIn(false);
          setError(requestError instanceof Error ? requestError.message : 'Could not refresh the match.');
        }
      } finally {
        if (active && !completed) timer = window.setTimeout(() => void pollRoom(), 2_000);
      }
    };
    void pollRoom();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isSignedIn, room?.lobby.id, room?.lobby.state]);

  const handleApiError = (requestError: unknown) => {
    if (requestError instanceof ArenaRequestError && requestError.status === 401) setIsSignedIn(false);
    setError(requestError instanceof Error ? requestError.message : 'The arena request could not be completed.');
  };

  const createLobby = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSignedIn || busy) return;
    const amount = Number(wagerAmount);
    if (!Number.isFinite(amount) || amount < (currency === 'cash' ? 0.5 : 50)) {
      setError(currency === 'cash' ? 'Cash wagers must be at least $0.50.' : 'Points wagers must be at least 50 points.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = await requestApi('/api/v1/rps/lobbies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wagerAmount: amount, currency, bestOf }),
      });
      if (!isRecord(payload) || !isRecord(payload.lobby)) throw new Error('The new room response was invalid.');
      const lobby = payload.lobby;
      if (typeof lobby.id !== 'string'
        || (lobby.state !== 'waiting' && lobby.state !== 'active' && lobby.state !== 'completed')
        || typeof lobby.wagerAmount !== 'number'
        || !isCurrency(lobby.currency)
        || (lobby.bestOf !== 1 && lobby.bestOf !== 3 && lobby.bestOf !== 5)
        || typeof lobby.createdAt !== 'string') throw new Error('The new room response was invalid.');
      setRoom({
        lobby: {
          id: lobby.id,
          state: lobby.state,
          endedReason: null,
          wagerAmount: lobby.wagerAmount,
          currency: lobby.currency,
          bestOf: lobby.bestOf,
          createdAt: lobby.createdAt,
        },
        isParticipant: true,
        isPlayer1: true,
        joinable: false,
        roundsPlayed: 0,
        player1Wins: 0,
        player2Wins: 0,
        yourChoice: null,
        opponentMoveSubmitted: false,
      });
      setNotice('Room created. Waiting for another player to join.');
    } catch (requestError) {
      handleApiError(requestError);
    } finally {
      setBusy(false);
    }
  };

  const joinLobby = async (lobby: Pick<OpenLobby, 'id' | 'wagerAmount' | 'currency'>) => {
    if (!isSignedIn || busyLobbyId) return;
    setBusyLobbyId(lobby.id);
    setError('');
    setNotice('');
    try {
      const payload = await requestApi(`/api/v1/rps/lobbies/${encodeURIComponent(lobby.id)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wagerAmount: lobby.wagerAmount, currency: lobby.currency }),
      });
      const nextState = parseLobbyState(payload);
      if (!nextState) throw new Error('The joined room response was invalid.');
      setRoom(nextState);
      setRefreshIndex((index) => index + 1);
      setNotice('You joined the room. Choose your move when ready.');
    } catch (requestError) {
      handleApiError(requestError);
    } finally {
      setBusyLobbyId('');
    }
  };

  const submitMove = async (choice: RpsChoice) => {
    if (!room || room.lobby.state !== 'active' || room.yourChoice || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = await requestApi(`/api/v1/rps/lobbies/${encodeURIComponent(room.lobby.id)}/moves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice }),
      });
      const nextState = parseLobbyState(payload);
      if (!nextState) throw new Error('The move submission response was invalid.');
      setRoom(nextState);
      setRefreshIndex((index) => index + 1);
      setNotice(nextState.lobby.state === 'completed'
        ? 'The series is complete.'
        : nextState.match
          ? `Round ${nextState.match.roundNumber} complete. The next round is ready.`
          : 'Move locked. Your opponent cannot see it until both players have submitted.');
    } catch (requestError) {
      handleApiError(requestError);
    } finally {
      setBusy(false);
    }
  };

  const openSignIn = () => {
    if (onSignIn) onSignIn();
    else window.location.assign('/?auth=signin');
  };

  const currentResult = room?.match
    ? room.match.outcome === 'draw'
      ? 'draw'
      : (room.match.outcome === 'player1') === room.isPlayer1
        ? 'win'
        : 'loss'
    : null;
  const seriesResult = room && room.player1Wins !== room.player2Wins
    ? (room.player1Wins > room.player2Wins) === room.isPlayer1 ? 'win' : 'loss'
    : 'draw';
  const inviteUrl = room ? `${window.location.origin}/?pvp=${encodeURIComponent(room.lobby.id)}` : '';

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setShareCopied(true);
      setNotice('Invite link copied. Share it privately or post it in lobby chat.');
      window.setTimeout(() => setShareCopied(false), 2500);
    } catch (copyError) {
      setError(copyError instanceof Error ? `Could not copy the invite link: ${copyError.message}` : 'Could not copy the invite link.');
    }
  };

  const shareInvite = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Join my Rock Paper Scissors match',
          text: `${formatWager(room?.lobby.wagerAmount || 0, room?.lobby.currency || 'cash')} · best of ${room?.lobby.bestOf || 1}`,
          url: inviteUrl,
        });
        setNotice('Invite link ready to share.');
      } else {
        await copyInvite();
      }
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      setError(shareError instanceof Error ? shareError.message : 'Could not share the invite link.');
    }
  };

  const postInviteToChat = () => {
    window.dispatchEvent(new CustomEvent('s4fc-post-rps-invite', {
      detail: {
        message: `Join my Rock Paper Scissors game: ${inviteUrl}`,
        onResult: (postError?: string) => {
          if (postError) setError(postError);
          else setNotice('Your match invite was posted to lobby chat.');
        },
      },
    }));
  };

  return (
    <section className={compact ? 'space-y-4' : 'mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8'} aria-labelledby="pvp-arena-title">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-violet-200">
            <Swords className="h-4 w-4" aria-hidden="true" /> PvP Battles
          </p>
          <h1 id="pvp-arena-title" className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Rock Paper Scissors</h1>
          <p className="mt-1 text-sm text-slate-400">Set a wager, choose a best-of format, and invite someone to play.</p>
        </div>
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-2.5 text-right" aria-live="polite">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Total balance</span>
          <span className="text-lg font-extrabold tabular-nums text-white">{balance ? formatWager(balance.totalBalance, 'cash') : '—'}</span>
          {balance && <span className="block text-[10px] text-slate-500">{formatWager(balance.cashBalance, 'cash')} cash · {balance.pointsBalance.toLocaleString()} points</span>}
        </div>
      </header>

      <div className="flex items-center gap-2 text-xs text-emerald-100">
        <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
        Server-settled wagers · 3% winner rake · ties refund both entries
      </div>

      {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] px-4 py-3 text-sm text-rose-100"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-cyan-300/15 bg-cyan-300/[0.05] px-4 py-3 text-sm text-cyan-100">{notice}</p>}

      {authLoading ? (
        <div className="ui-card flex items-center gap-3 text-sm text-slate-300"><LoaderCircle className="h-5 w-5 animate-spin text-cyan-300" aria-hidden="true" />Checking account access…</div>
      ) : !isSignedIn ? (
        <div className="ui-card flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-white">Sign in to play</h2>
            <p className="mt-1 text-sm text-slate-400">Room creation, wagers, and match moves require an authenticated account.</p>
          </div>
          <button type="button" onClick={openSignIn} className="ui-button ui-button-primary">Sign in to enter arena</button>
        </div>
      ) : room ? (
        <section className="rounded-2xl border border-slate-700/80 bg-[#151a24] p-4 shadow-xl sm:p-6" aria-labelledby="active-room-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">{room.joinable ? 'Match invite' : 'Game room'}</p>
              <h2 id="active-room-title" className="mt-1 text-xl font-extrabold text-white">
                {room.joinable ? `${maskUsername(room.lobby.hostUsername || 'Player')} invited you` : room.lobby.state === 'waiting' ? 'Waiting for opponent' : room.lobby.state === 'active' ? 'Match in progress' : 'Match complete'}
              </h2>
              <p className="mt-1 text-sm text-slate-300">{formatWager(room.lobby.wagerAmount, room.lobby.currency)} bet · best of {room.lobby.bestOf}</p>
            </div>
            <span className="rounded-full border border-violet-300/20 bg-violet-300/[0.08] px-3 py-1 text-xs font-bold text-violet-100">
              {room.roundsPlayed}/{room.lobby.bestOf} rounds
            </span>
          </div>

          {room.joinable && (
            <div className="mt-5 rounded-xl border border-violet-300/15 bg-violet-300/[0.04] p-4">
              <p className="text-sm text-slate-200">Join this game for {formatWager(room.lobby.wagerAmount, room.lobby.currency)}. Your balance is checked when you join.</p>
              <button type="button" onClick={() => void joinLobby({ id: room.lobby.id, wagerAmount: room.lobby.wagerAmount, currency: room.lobby.currency })} disabled={busyLobbyId !== ''} className="ui-button ui-button-primary mt-3 w-full sm:w-auto">
                {busyLobbyId === room.lobby.id ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Swords className="h-4 w-4" aria-hidden="true" />}
                {busyLobbyId === room.lobby.id ? 'Joining…' : 'Join Game'}
              </button>
            </div>
          )}

          {room.lobby.state === 'waiting' && !room.joinable && (
            <div className="mt-5 space-y-4">
              <p className="rounded-xl border border-slate-700/70 bg-slate-950/45 p-4 text-sm text-slate-300">Share a private invite link or post it in lobby chat. Your wager is checked again when another player joins.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void shareInvite()} className="ui-button ui-button-secondary"><Share2 className="h-4 w-4" aria-hidden="true" />Share privately</button>
                <button type="button" onClick={() => void copyInvite()} className="ui-button ui-button-secondary">{shareCopied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{shareCopied ? 'Copied' : 'Copy link'}</button>
                <button type="button" onClick={postInviteToChat} className="ui-button ui-button-primary"><MessageCircle className="h-4 w-4" aria-hidden="true" />Post to lobby chat</button>
              </div>
            </div>
          )}

          {room.lobby.state === 'active' && (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-700/70 bg-slate-950/45 px-4 py-3 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Series score</p>
                <p className="mt-1 text-2xl font-black tabular-nums text-white">
                  {room.isPlayer1 ? room.player1Wins : room.player2Wins} <span className="text-slate-500">–</span> {room.isPlayer1 ? room.player2Wins : room.player1Wins}
                </p>
                <p className="text-[11px] text-slate-500">You · Opponent</p>
              </div>
              {room.match && (
                <p className="text-center text-sm font-semibold text-slate-300">
                  Round {room.match.roundNumber}: {currentResult === 'win' ? 'You won' : currentResult === 'loss' ? 'Opponent won' : 'Draw'}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {CHOICES.map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() => void submitMove(choice.value)}
                    disabled={busy || Boolean(room.yourChoice)}
                    className="flex min-h-24 flex-col items-center justify-center rounded-2xl border border-slate-700 bg-slate-950/45 text-white transition hover:border-cyan-300/60 hover:bg-cyan-300/[0.08] disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-28"
                  >
                    <span className="text-4xl" aria-hidden="true">{choice.emoji}</span>
                    <span className="mt-2 text-xs font-bold capitalize">{choice.value}</span>
                  </button>
                ))}
              </div>
              <div className="grid gap-2 text-center text-xs text-slate-400 sm:grid-cols-2">
                <p>{room.yourChoice ? 'Your move is locked and hidden.' : 'Choose your move for this round.'}</p>
                <p>{room.opponentMoveSubmitted ? 'Opponent move locked and concealed.' : 'Waiting for opponent move.'}</p>
              </div>
            </div>
          )}

          {room.lobby.state === 'completed' && (
            <div className="mt-5 rounded-xl border border-slate-700/70 bg-slate-950/45 p-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Final score · you vs. opponent</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-white">
                {room.isPlayer1 ? room.player1Wins : room.player2Wins} – {room.isPlayer1 ? room.player2Wins : room.player1Wins}
              </p>
              <p className="mt-2 text-lg font-extrabold text-white">
                {room.lobby.endedReason === 'expired' ? 'Room expired · wager refunded' : seriesResult === 'draw' ? 'Series tied' : seriesResult === 'win' ? 'Victory' : 'Defeat'}
              </p>
              {room.lobby.endedReason === 'settled' && room.match && room.match.winnerId && (
                <p className="mt-1 text-sm text-slate-300">Pool {formatWager(room.match.poolAmount, room.lobby.currency)} · rake {formatWager(room.match.rakeAmount, room.lobby.currency)}</p>
              )}
            </div>
          )}

          {room.lobby.state === 'completed' && room.lobby.endedReason === 'expired' && (
            <p className="mt-3 text-sm text-slate-400">This room ended before the series was completed. Both original wagers were returned.</p>
          )}
          <button type="button" onClick={() => { setRoom(null); setNotice('Returned to open games.'); }} className="ui-button ui-button-secondary mt-5">
            Back to open games
          </button>
        </section>
      ) : (
        <>
          <form onSubmit={(event) => void createLobby(event)} className="rounded-2xl border border-slate-700/80 bg-[#151a24] p-4 shadow-xl sm:p-5">
            <div className="grid items-end gap-3 lg:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1fr)_auto_auto]">
              <label className="form-field">
                <span className="form-label">Bet amount</span>
                <span className="relative flex">
                  {currency === 'cash' ? <CircleDollarSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-300" aria-hidden="true" /> : <Coins className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-300" aria-hidden="true" />}
                  <input type="number" required min={currency === 'cash' ? '0.50' : '50'} step={currency === 'cash' ? '0.01' : '1'} value={wagerAmount} onChange={(event) => setWagerAmount(event.target.value)} className="w-full !pl-10 !pr-16" aria-describedby="rps-wager-hint" />
                  <button type="button" onClick={() => setWagerAmount(currency === 'cash' ? (balance?.cashBalance ?? 0).toFixed(2) : String(balance?.pointsBalance ?? 0))} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-slate-700">Max</button>
                </span>
                <span id="rps-wager-hint" className="field-hint">Minimum {currency === 'cash' ? '$0.50' : '50 points'} · balance {currency === 'cash' ? formatWager(balance?.cashBalance ?? 0, 'cash') : `${(balance?.pointsBalance ?? 0).toLocaleString()} points`}</span>
              </label>
              <label className="form-field">
                <span className="form-label">Currency</span>
                <select value={currency} onChange={(event) => {
                  const nextCurrency = event.target.value === 'points' ? 'points' : 'cash';
                  setCurrency(nextCurrency);
                  setWagerAmount(nextCurrency === 'cash' ? '0.50' : '50');
                }}>
                  <option value="cash">Cash balance</option>
                  <option value="points">Points balance</option>
                </select>
              </label>
              <fieldset>
                <legend className="form-label mb-1.5">Rounds</legend>
                <div className="flex h-[42px] rounded-xl border border-slate-700 bg-slate-950/50 p-1" role="group" aria-label="Choose number of rounds">
                  {([1, 3, 5] as const).map((rounds) => (
                    <button key={rounds} type="button" onClick={() => setBestOf(rounds)} aria-pressed={bestOf === rounds} className={`min-w-14 rounded-lg px-3 text-xs font-extrabold transition ${bestOf === rounds ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>BO{rounds}</button>
                  ))}
                </div>
              </fieldset>
              <button type="submit" disabled={busy} className="ui-button min-h-[42px] bg-rose-700 px-5 font-extrabold text-white shadow-[0_0_18px_rgba(190,18,60,0.24)] hover:bg-rose-600 disabled:cursor-wait disabled:opacity-60">
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Swords className="h-4 w-4" aria-hidden="true" />}
                {busy ? 'Creating…' : 'Create Game'}
              </button>
            </div>
          </form>

          <section aria-labelledby="open-lobbies-title">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="open-lobbies-title" className="text-lg font-extrabold text-white">Open games <span className="ml-1 text-sm font-semibold text-slate-400">{lobbies.length}</span></h2>
              <button type="button" onClick={() => setRefreshIndex((index) => index + 1)} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:border-cyan-300/40 hover:text-white" aria-label="Refresh open games">
                <RefreshCw className={`h-3.5 w-3.5 ${loadingLobbies ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
              </button>
            </div>
            {loadingLobbies && lobbies.length === 0 ? (
              <div className="flex min-h-48 items-center justify-center rounded-2xl border border-slate-800 bg-[#1b202b] text-sm text-slate-400"><LoaderCircle className="mr-2 h-4 w-4 animate-spin text-cyan-300" aria-hidden="true" />Loading open games…</div>
            ) : lobbies.length === 0 ? (
              <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#1b202b] p-6 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-400"><Swords className="h-5 w-5" aria-hidden="true" /></span>
                <p className="mt-3 text-sm font-extrabold text-white">There are no games started yet</p>
                <p className="mt-1 text-sm text-slate-400">Be the first to create one.</p>
              </div>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {lobbies.map((lobby) => (
                  <li key={lobby.id} className="rounded-2xl border border-slate-800 bg-[#1b202b] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Hosted by</p>
                        <p className="mt-1 truncate text-sm font-bold text-white">{maskUsername(lobby.player1Username)}</p>
                      </div>
                      <span className="shrink-0 rounded-full border border-amber-300/20 bg-amber-300/[0.06] px-2.5 py-1 text-xs font-bold tabular-nums text-amber-100">{formatWager(lobby.wagerAmount, lobby.currency)}</span>
                    </div>
                    <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />Best of {lobby.bestOf}</p>
                    <button type="button" onClick={() => void joinLobby(lobby)} disabled={busyLobbyId !== ''} className="ui-button ui-button-secondary mt-4 w-full text-xs">
                      {busyLobbyId === lobby.id ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                      {busyLobbyId === lobby.id ? 'Joining…' : 'Join game'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
};
