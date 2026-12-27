import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CloudDownload,
  CloudUpload,
  Copy,
  Crosshair,
  Flag,
  Lock,
  Monitor,
  Share2,
  Smartphone,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  BRAND_NAME,
  CAREER_EVENTS,
  CAR_BY_ID,
  CONTENT_UPDATES,
  TOURNAMENTS,
  TRACKS,
  TRACK_BY_ID,
  WEATHERS,
  WEATHER_BY_ID,
} from '../game/catalog';
import { fetchLeaderboards, formatLapTime } from '../game/api';
import type {
  CareerEvent,
  LeaderboardEntry,
  MpRoomState,
  MpRoomSummary,
  PlatformKind,
  PlayerProfile,
  RaceResult,
  RoomMode,
  TournamentSpec,
  TrackId,
  WeatherId,
} from '../game/types';

/* ───────────────────── CAREER PANEL ───────────────────── */
export function CareerPanel({
  profile,
  onStartEvent,
  onClose,
}: {
  profile: PlayerProfile;
  onStartEvent: (ev: CareerEvent) => void;
  onClose: () => void;
}) {
  const highestCompleted = profile.careerCompleted.reduce((max, id) => {
    const ev = CAREER_EVENTS.find((e) => e.id === id);
    return ev ? Math.max(max, ev.stage) : max;
  }, 0);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center safe-pad-screen bg-[#06070a]/76">
      <div className="w-full max-w-[920px] max-h-[92dvh] bg-[#0b0e15] border border-white/12 rounded-sm flex flex-col animate-slide-up">
        <div className="px-6 py-1.5 bg-[#07090e] border-b border-white/8 text-[10px] font-bold tracking-[0.26em] text-amber-400">
          {BRAND_NAME}
        </div>
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-2xl text-white tracking-wide">Career Championship</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {profile.careerCompleted.length} / {CAREER_EVENTS.length} Events Won · Level {profile.level} · {profile.credits.toLocaleString()} Credits
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Career" className="p-2 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5 overflow-y-auto racing-scroll">
          {CAREER_EVENTS.map((ev) => {
            const unlocked = ev.stage <= highestCompleted + 1;
            const completed = profile.careerCompleted.includes(ev.id);
            const bestPos = profile.careerBestPos[ev.id];
            const track = TRACK_BY_ID[ev.trackId];
            const weather = WEATHER_BY_ID[ev.weatherId];
            return (
              <div
                key={ev.id}
                className={`p-4 border rounded-sm flex flex-col justify-between gap-3 ${
                  completed
                    ? 'border-amber-500/40 bg-amber-500/[0.05]'
                    : unlocked
                    ? 'border-white/14 bg-white/[0.02]'
                    : 'border-white/6 bg-black/30 opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Stage {ev.stage} · {ev.series}</span>
                    {completed ? (
                      <span className="text-amber-400 font-semibold flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5" /> Best P{bestPos || 1}
                      </span>
                    ) : !unlocked ? (
                      <span className="flex items-center gap-1 text-slate-500">
                        <Lock className="w-3.5 h-3.5" /> Locked
                      </span>
                    ) : (
                      <span className="text-slate-200">Target P{ev.targetPosition}+</span>
                    )}
                  </div>
                  <h3 className="font-display font-bold text-lg text-white mt-1">{ev.title}</h3>
                  <div className="text-xs text-slate-300 mt-1">
                    {track.name} · {weather.name} (Grip {Math.round(weather.gripMultiplier * 100)}%) · {ev.laps} Laps
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/8">
                  <div className="text-xs font-mono-num text-amber-300">
                    +{ev.rewardCredits.toLocaleString()} CR · +{ev.rewardXp} XP
                  </div>
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onStartEvent(ev)}
                    className={`px-4 py-1.5 text-xs font-bold rounded-sm transition-colors ${
                      unlocked
                        ? 'bg-amber-500 hover:bg-amber-400 text-black cursor-pointer'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {completed ? 'Race Again' : 'Start Event'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────── MULTIPLAYER & TEAM CODE BATTLES ───────────────────── */
export function MultiplayerPanel({
  profile,
  connected,
  onlineCount,
  rooms,
  activeRoom,
  selfId,
  mpError,
  initialInviteCode,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onSwitchTeam,
  onStartRace,
  onStartOfflineBattle,
  onReconnectServer,
  onClose,
}: {
  profile: PlayerProfile;
  connected: boolean;
  onlineCount: number;
  rooms: MpRoomSummary[];
  activeRoom: MpRoomState | null;
  selfId: string;
  mpError: string | null;
  initialInviteCode?: string;
  onQuickMatch: (trackId: TrackId, weatherId: WeatherId, laps: number, mode: RoomMode) => void;
  onCreateRoom: (roomName: string, trackId: TrackId, weatherId: WeatherId, laps: number, mode: RoomMode) => void;
  onJoinRoom: (roomIdOrCode: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onSwitchTeam: (team: 'red' | 'blue') => void;
  onStartRace: () => void;
  onStartOfflineBattle: (trackId: TrackId, weatherId: WeatherId, mode: 'battle' | 'team_battle') => void;
  onReconnectServer?: (url: string) => void;
  onClose: () => void;
}) {
  const [roomName, setRoomName] = useState(`${profile.driverName.split(' ')[0]}'s Squad`);
  const [trackId, setTrackId] = useState<TrackId>('arena');
  const [weatherId, setWeatherId] = useState<WeatherId>('dusk');
  const [laps, setLaps] = useState(3);
  const [roomMode, setRoomMode] = useState<RoomMode>('team_battle');
  const [joinCode, setJoinCode] = useState(initialInviteCode || '');
  const [serverDraft, setServerDraft] = useState(profile.settings.serverUrl || '');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const selfPlayer = activeRoom?.players.find((p) => p.id === selfId);
  const isHost = activeRoom?.hostId === selfId;

  const inviteUrl = activeRoom
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeRoom.teamCode)}`
    : '';

  const copyTeamCode = () => {
    if (!activeRoom) return;
    void navigator.clipboard?.writeText(activeRoom.teamCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = () => {
    if (!inviteUrl) return;
    void navigator.clipboard?.writeText(inviteUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const shareInvite = () => {
    if (!activeRoom) return;
    if (navigator.share) {
      void navigator.share({
        title: `${BRAND_NAME} — Team Battle`,
        text: `Join my Apex Vortex Battle Squad! Team Code: ${activeRoom.teamCode}`,
        url: inviteUrl,
      }).catch(() => copyInviteLink());
    } else {
      copyInviteLink();
    }
  };

  const modeLabel = (m: RoomMode) =>
    m === 'team_battle' ? 'Team Battle' : m === 'battle' ? 'Battle FFA' : 'Race';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center safe-pad-screen bg-[#06070a]/76">
      <div className="w-full max-w-[960px] max-h-[92dvh] bg-[#0b0e15] border border-white/12 rounded-sm flex flex-col animate-slide-up">
        <div className="px-6 py-1.5 bg-[#07090e] border-b border-white/8 text-[10px] font-bold tracking-[0.26em] text-amber-400">
          {BRAND_NAME}
        </div>
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-2xl text-white tracking-wide">Multiplayer & Team Battle</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {connected
                ? `Online Server Live · ${onlineCount} Online · Invite Friends via Team Code`
                : 'Offline Mode — Play Battle vs AI below, or connect Wi-Fi/internet for friend invites'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Multiplayer" className="p-2 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto racing-scroll space-y-5">
          {mpError && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 px-4 py-2 rounded-sm">
              {mpError}
            </div>
          )}

          {!connected && onReconnectServer && (
            <div className="p-3 bg-amber-500/[0.08] border border-amber-500/35 rounded-sm flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="text-[11px] text-amber-200 shrink-0 font-semibold">
                APK Server URL:
              </div>
              <input
                type="url"
                value={serverDraft}
                onChange={(e) => setServerDraft(e.target.value)}
                placeholder="https://your-game-server.com"
                className="flex-1 bg-black/50 border border-white/15 px-2.5 py-1.5 text-xs text-white rounded-sm outline-none"
              />
              <button
                type="button"
                onClick={() => onReconnectServer(serverDraft.trim())}
                className="px-4 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer shrink-0"
              >
                Connect Live Server
              </button>
            </div>
          )}

          {activeRoom ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2 text-xs text-amber-400 font-mono-num font-bold">
                    <span>TEAM CODE: {activeRoom.teamCode}</span>
                    <span className="text-white/30">·</span>
                    <span className="text-red-400">{modeLabel(activeRoom.mode)}</span>
                  </div>
                  <h3 className="font-display font-bold text-xl text-white">{activeRoom.name}</h3>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {TRACK_BY_ID[activeRoom.trackId].name} · {WEATHER_BY_ID[activeRoom.weatherId].name} · {activeRoom.laps} Laps
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyTeamCode}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/18 text-white rounded-sm cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Code Copied' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={shareInvite}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 rounded-sm cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Link Copied' : 'Invite Friends'}
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 rounded-sm cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Leave
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleReady(!(selfPlayer?.ready))}
                    className={`px-4 py-2 text-xs font-bold rounded-sm cursor-pointer ${
                      selfPlayer?.ready ? 'bg-emerald-500 text-black' : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    {selfPlayer?.ready ? 'Ready' : 'Mark Ready'}
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onStartRace}
                      className="px-5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer"
                    >
                      {activeRoom.mode === 'race' ? 'Start Race' : 'Start Battle'}
                    </button>
                  )}
                </div>
              </div>

              {activeRoom.mode === 'team_battle' && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Your Team:</span>
                  <button
                    type="button"
                    onClick={() => onSwitchTeam('red')}
                    className={`px-3.5 py-1.5 font-bold rounded-sm border cursor-pointer ${
                      selfPlayer?.team === 'red'
                        ? 'bg-red-600 border-red-300 text-white'
                        : 'bg-red-950/40 border-red-500/30 text-red-300'
                    }`}
                  >
                    RED SQUAD
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTeam('blue')}
                    className={`px-3.5 py-1.5 font-bold rounded-sm border cursor-pointer ${
                      selfPlayer?.team === 'blue'
                        ? 'bg-sky-600 border-sky-300 text-white'
                        : 'bg-sky-950/40 border-sky-500/30 text-sky-300'
                    }`}
                  >
                    BLUE SQUAD
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {activeRoom.players.map((pl) => (
                  <div
                    key={pl.id}
                    className={`p-3.5 border rounded-sm flex items-center justify-between gap-2 ${
                      pl.team === 'red'
                        ? 'bg-red-500/[0.06] border-red-500/35'
                        : pl.team === 'blue'
                        ? 'bg-sky-500/[0.06] border-sky-500/35'
                        : 'bg-white/[0.03] border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: pl.team === 'red' ? '#ef4444' : pl.team === 'blue' ? '#38bdf8' : pl.color }} />
                        <span className="text-sm font-semibold text-white truncate">
                          {pl.name} {pl.id === selfId ? '(You)' : ''}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
                        {pl.platform === 'Mobile' ? <Smartphone className="w-3 h-3" /> : <Monitor className="w-3 h-3" />}
                        <span>{CAR_BY_ID[pl.carId].name}</span>
                        <span>·</span>
                        <span className="font-mono-num">{pl.pingMs}ms</span>
                      </div>
                    </div>
                    <span className={`text-[11px] font-semibold ${pl.ready ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {pl.isHost ? 'Host' : pl.ready ? 'Ready' : 'Wait'}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                Share Team Code <span className="text-amber-400 font-mono-num font-bold">{activeRoom.teamCode}</span> or click Invite Friends to battle on any PC or phone. Controls in Battle: <span className="text-white">F = Fire Gun</span>, <span className="text-white">Q = Rocket</span>, <span className="text-white">E = Ram Slam</span>. AI rivals fill open team slots.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left: Offline Battle + Quick Match + Create Team Squad */}
              <div className="space-y-4">
                {/* Offline Play Anytime Card */}
                <div className="p-4 bg-red-600/[0.12] border border-red-500/45 rounded-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-base text-white flex items-center gap-1.5">
                        <Crosshair className="w-4 h-4 text-red-400" />
                        Offline Battle Arena (No Internet)
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Play GTA-style car combat right now offline against AI squads
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onStartOfflineBattle(trackId, weatherId, 'team_battle')}
                      className="py-2 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded-sm cursor-pointer"
                    >
                      Play Team Battle (Offline)
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartOfflineBattle(trackId, weatherId, 'battle')}
                      className="py-2 text-xs font-bold bg-white/12 hover:bg-white/20 text-white rounded-sm cursor-pointer"
                    >
                      Play Battle FFA (Offline)
                    </button>
                  </div>
                </div>

                {/* Join by Team Code */}
                <div className="p-4 bg-amber-500/[0.08] border border-amber-500/35 rounded-sm space-y-2.5">
                  <div className="font-display font-bold text-base text-white">Join with Team Code</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Enter Code (e.g. DK4X9A)"
                      className="flex-1 bg-black/45 border border-white/15 px-3 py-2 text-sm font-mono-num uppercase tracking-wider text-white rounded-sm outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      disabled={!connected || !joinCode.trim()}
                      onClick={() => onJoinRoom(joinCode.trim())}
                      className="px-5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-black rounded-sm cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                </div>

                {/* Create Squad / Host Lobby */}
                <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-3">
                  <div className="font-display font-bold text-base text-white">Create Team Code / Invite Lobby</div>
                  <input
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Squad name"
                    className="w-full bg-black/40 border border-white/15 px-3 py-2 text-sm text-white rounded-sm outline-none focus:border-amber-500"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'team_battle', label: 'Team Battle' },
                      { id: 'battle', label: 'Battle FFA' },
                      { id: 'race', label: 'Race' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setRoomMode(m.id)}
                        className={`py-1.5 text-[11px] font-bold rounded-sm border cursor-pointer ${
                          roomMode === m.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/12 text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      aria-label="Room Track"
                      value={trackId}
                      onChange={(e) => setTrackId(e.target.value as TrackId)}
                      className="bg-black/50 border border-white/15 px-2.5 py-2 text-xs text-white rounded-sm"
                    >
                      {TRACKS.map((t) => (
                        <option key={t.id} value={t.id} className="bg-[#0b0e15]">{t.name}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Room Weather"
                      value={weatherId}
                      onChange={(e) => setWeatherId(e.target.value as WeatherId)}
                      className="bg-black/50 border border-white/15 px-2.5 py-2 text-xs text-white rounded-sm"
                    >
                      {WEATHERS.map((w) => (
                        <option key={w.id} value={w.id} className="bg-[#0b0e15]">{w.name}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Room Laps"
                      value={laps}
                      onChange={(e) => setLaps(Number(e.target.value))}
                      className="bg-black/50 border border-white/15 px-2.5 py-2 text-xs text-white rounded-sm"
                    >
                      {[1, 2, 3, 5].map((l) => (
                        <option key={l} value={l} className="bg-[#0b0e15]">{l} {l === 1 ? 'Lap' : 'Laps'}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!connected}
                      onClick={() => onCreateRoom(roomName, trackId, weatherId, laps, roomMode)}
                      className="py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer disabled:opacity-40"
                    >
                      Create & Get Code
                    </button>
                    <button
                      type="button"
                      disabled={!connected}
                      onClick={() => onQuickMatch(trackId, weatherId, laps, roomMode)}
                      className="py-2 text-xs font-bold bg-white/12 hover:bg-white/20 text-white rounded-sm cursor-pointer disabled:opacity-40"
                    >
                      Quick Match
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Active Rooms List + Note */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-display font-bold text-base text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" /> Open Lobbies & Squads
                  </div>
                  <span className="text-xs text-slate-400 font-mono-num">{rooms.length} Active</span>
                </div>
                {rooms.length === 0 ? (
                  <div className="p-8 border border-white/10 border-dashed rounded-sm text-center text-xs text-slate-400 space-y-1.5">
                    <div>No online squads open yet.</div>
                    <div>Click <strong className="text-white">Create & Get Code</strong> to invite friends online, or jump into <strong className="text-red-300">Offline Battle Arena</strong> anytime without internet.</div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rooms.map((rm) => (
                      <div key={rm.id} className="p-3.5 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-white flex items-center gap-2">
                            <span>{rm.name}</span>
                            <span className="text-[10px] font-mono-num text-amber-400">{rm.teamCode}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {modeLabel(rm.mode)} · {TRACK_BY_ID[rm.trackId].name} · {rm.playerCount}/{rm.maxPlayers}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinRoom(rm.teamCode)}
                          className="px-3.5 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────── LEADERBOARDS & TOURNAMENTS ───────────────────── */
export function RankingsPanel({
  onEnterTournament,
  onClose,
}: {
  onEnterTournament: (t: TournamentSpec) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'tournaments' | 'leaderboards'>('leaderboards');
  const [trackFilter, setTrackFilter] = useState<TrackId>('solaris');
  const [weatherFilter, setWeatherFilter] = useState<string>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLeaderboards({
      trackId: trackFilter,
      weatherId: weatherFilter === 'all' ? undefined : (weatherFilter as WeatherId),
    })
      .then((res) => {
        if (active) setEntries(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [trackFilter, weatherFilter]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center safe-pad-screen bg-[#06070a]/76">
      <div className="w-full max-w-[920px] max-h-[92dvh] bg-[#0b0e15] border border-white/12 rounded-sm flex flex-col animate-slide-up">
        <div className="px-6 py-1.5 bg-[#07090e] border-b border-white/8 text-[10px] font-bold tracking-[0.26em] text-amber-400">
          {BRAND_NAME}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-5">
            <h2 className="font-display font-bold text-2xl text-white tracking-wide">Rankings</h2>
            <div className="flex gap-1 bg-white/5 p-1 rounded-sm">
              <button
                type="button"
                onClick={() => setTab('leaderboards')}
                className={`px-3.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                  tab === 'leaderboards' ? 'bg-amber-500 text-black' : 'text-slate-300'
                }`}
              >
                Leaderboards
              </button>
              <button
                type="button"
                onClick={() => setTab('tournaments')}
                className={`px-3.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                  tab === 'tournaments' ? 'bg-amber-500 text-black' : 'text-slate-300'
                }`}
              >
                Global Tournaments
              </button>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Rankings" className="p-2 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto racing-scroll">
          {tab === 'leaderboards' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1 bg-white/5 p-1 rounded-sm">
                  {TRACKS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTrackFilter(t.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-sm cursor-pointer ${
                        trackFilter === t.id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Filter Weather"
                  value={weatherFilter}
                  onChange={(e) => setWeatherFilter(e.target.value)}
                  className="bg-black/50 border border-white/15 px-3 py-1.5 text-xs text-slate-200 rounded-sm"
                >
                  <option value="all">All Weather</option>
                  {WEATHERS.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>

              {loading ? (
                <div className="py-12 text-center text-xs text-slate-400">Loading records...</div>
              ) : entries.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No times recorded for this filter yet.</div>
              ) : (
                <div className="overflow-x-auto racing-scroll">
                <table className="w-full min-w-[460px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="text-slate-400 border-b border-white/10">
                      <th className="py-2.5 pr-3">Rank</th>
                      <th className="py-2.5 pr-3">Driver</th>
                      <th className="py-2.5 pr-3">Car</th>
                      <th className="py-2.5 pr-3">Weather</th>
                      <th className="py-2.5 pr-3">Device</th>
                      <th className="py-2.5 text-right">Best Lap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry, idx) => (
                      <tr key={entry.id} className="border-b border-white/6 hover:bg-white/[0.03]">
                        <td className="py-3 pr-3 font-mono-num font-bold text-amber-400">#{idx + 1}</td>
                        <td className="py-3 pr-3 text-white font-medium">{entry.driverName}</td>
                        <td className="py-3 pr-3 text-slate-300">{CAR_BY_ID[entry.carId]?.name || entry.carId}</td>
                        <td className="py-3 pr-3 text-slate-400">{WEATHER_BY_ID[entry.weatherId]?.name || entry.weatherId}</td>
                        <td className="py-3 pr-3 text-slate-400">{entry.platform}</td>
                        <td className="py-3 text-right font-mono-num font-semibold text-white">{formatLapTime(entry.bestLapMs)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TOURNAMENTS.map((tour) => (
                <div key={tour.id} className="p-4 border border-white/12 bg-white/[0.02] rounded-sm flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-[11px] text-amber-400 font-medium">{tour.endsInLabel} · {tour.entryRequirement}</div>
                    <h3 className="font-display font-bold text-lg text-white mt-1">{tour.title}</h3>
                    <div className="text-xs text-slate-300 mt-1.5">
                      {TRACK_BY_ID[tour.trackId].name} · {WEATHER_BY_ID[tour.weatherId].name} · {tour.laps} Laps
                    </div>
                    <div className="mt-3 pt-3 border-t border-white/8 text-xs text-slate-400 flex justify-between">
                      <span>Prize Pool</span>
                      <span className="font-mono-num text-amber-300 font-bold">{tour.prizePool.toLocaleString()} CR</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400 flex justify-between">
                      <span>Entrants</span>
                      <span className="font-mono-num text-slate-200">{tour.participants.toLocaleString()}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterTournament(tour)}
                    className="w-full py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer"
                  >
                    Enter Tournament
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────── CLOUD PROFILE & UPDATES ───────────────────── */
export function ProfilePanel({
  profile,
  syncStatus,
  onUpdateProfile,
  onPushCloud,
  onPullCloud,
  onClose,
}: {
  profile: PlayerProfile;
  syncStatus: string | null;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => void;
  onPushCloud: () => void;
  onPullCloud: (code: string) => void;
  onClose: () => void;
}) {
  const [restoreCode, setRestoreCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(profile.saveCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center safe-pad-screen bg-[#06070a]/76">
      <div className="w-full max-w-[820px] max-h-[92dvh] bg-[#0b0e15] border border-white/12 rounded-sm flex flex-col animate-slide-up">
        <div className="px-6 py-1.5 bg-[#07090e] border-b border-white/8 text-[10px] font-bold tracking-[0.26em] text-amber-400">
          {BRAND_NAME}
        </div>
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display font-bold text-2xl text-white tracking-wide">Driver Profile & Cloud Save</h2>
          <button type="button" onClick={onClose} aria-label="Close Profile" className="p-2 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto racing-scroll grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Driver Name</label>
              <input
                type="text"
                maxLength={20}
                value={profile.driverName}
                onChange={(e) => onUpdateProfile({ driverName: e.target.value })}
                className="w-full bg-black/40 border border-white/15 px-3 py-2 text-sm text-white rounded-sm outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Cross-Play Platform Tag</label>
              <div className="flex gap-2">
                {(['PC', 'Mobile'] as PlatformKind[]).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => onUpdateProfile({ platform: plat })}
                    className={`flex-1 py-2 text-xs font-semibold rounded-sm border cursor-pointer ${
                      profile.platform === plat
                        ? 'border-amber-500 bg-amber-500/20 text-white'
                        : 'border-white/12 text-slate-300'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-3">
              <div className="text-xs text-slate-400">Your Cloud Save Code</div>
              <div className="flex items-center justify-between gap-2 bg-black/45 px-3 py-2 border border-white/12 rounded-sm">
                <span className="font-mono-num font-bold text-amber-400 tracking-wider">{profile.saveCode}</span>
                <button type="button" onClick={handleCopy} className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer">
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <button
                type="button"
                onClick={onPushCloud}
                className="w-full py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" /> Save Progress to Cloud
              </button>

              <div className="pt-2 border-t border-white/8 flex gap-2">
                <input
                  type="text"
                  value={restoreCode}
                  onChange={(e) => setRestoreCode(e.target.value.toUpperCase())}
                  placeholder="APX-XXXX-XXXX"
                  className="flex-1 bg-black/40 border border-white/15 px-3 py-1.5 text-xs font-mono-num text-white rounded-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => onPullCloud(restoreCode)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white/12 hover:bg-white/20 text-white rounded-sm flex items-center gap-1 cursor-pointer"
                >
                  <CloudDownload className="w-3.5 h-3.5" /> Restore
                </button>
              </div>
              {syncStatus && <div className="text-[11px] text-amber-300">{syncStatus}</div>}
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
                <div className="text-[10px] text-slate-400">Races</div>
                <div className="font-display font-bold text-2xl text-white font-mono-num">{profile.totalRaces}</div>
              </div>
              <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
                <div className="text-[10px] text-slate-400">Wins</div>
                <div className="font-display font-bold text-2xl text-amber-400 font-mono-num">{profile.totalWins}</div>
              </div>
              <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
                <div className="text-[10px] text-slate-400">Top Speed</div>
                <div className="font-display font-bold text-2xl text-white font-mono-num">{profile.highestSpeedKmh}</div>
              </div>
              <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
                <div className="text-[10px] text-slate-400">Level</div>
                <div className="font-display font-bold text-2xl text-white font-mono-num">{profile.level}</div>
              </div>
            </div>

            <div>
              <div className="font-display font-bold text-sm text-white mb-2">Season 4 Updates</div>
              <div className="space-y-2">
                {CONTENT_UPDATES.map((u) => (
                  <div key={u.id} className="p-3 border border-white/8 bg-white/[0.02] rounded-sm">
                    <div className="text-[10px] text-amber-400 font-medium">{u.tag} · {u.dateLabel}</div>
                    <div className="text-xs font-semibold text-white mt-0.5">{u.title}</div>
                    <div className="text-[11px] text-slate-400">{u.summary}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="px-6 py-3 border-t border-white/8 text-center text-xs text-slate-400">
          Developed by <span className="text-amber-400 font-medium">DK Enterprisess · Coder DK</span>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────── PAUSE MODAL ───────────────────── */
export function PauseModal({
  onResume,
  onRestart,
  onCycleCamera,
  onOpenSettings,
  onTitle,
}: {
  onResume: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onOpenSettings?: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center safe-pad-screen bg-[#06070a]/78">
      <div className="w-full max-w-[360px] max-h-[92dvh] overflow-y-auto bg-[#0b0e15] border border-white/14 rounded-sm text-center animate-slide-up">
        <div className="px-4 py-1.5 bg-[#07090e] border-b border-white/8 text-[10px] font-bold tracking-[0.24em] text-amber-400">
          {BRAND_NAME}
        </div>
        <div className="p-6 space-y-4">
          <h2 className="font-display font-bold text-3xl text-white tracking-wider">PAUSED</h2>
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={onResume} className="w-full py-2.5 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer">
              Resume Race
            </button>
            <button type="button" onClick={onCycleCamera} className="w-full py-2.5 text-sm font-medium bg-white/10 hover:bg-white/18 text-white rounded-sm cursor-pointer">
              Switch Camera View
            </button>
            {onOpenSettings && (
              <button type="button" onClick={onOpenSettings} className="w-full py-2.5 text-sm font-medium bg-white/10 hover:bg-white/18 text-white rounded-sm cursor-pointer">
                Customize Game
              </button>
            )}
            <button type="button" onClick={onRestart} className="w-full py-2.5 text-sm font-medium bg-white/10 hover:bg-white/18 text-white rounded-sm cursor-pointer">
              Restart Race
            </button>
            <button type="button" onClick={onTitle} className="w-full py-2.5 text-sm font-medium text-slate-400 hover:text-white rounded-sm cursor-pointer">
              Exit to Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────── RESULTS MODAL ───────────────────── */
export function ResultsModal({
  result,
  onRaceAgain,
  onGarage,
  onTitle,
}: {
  result: RaceResult;
  onRaceAgain: () => void;
  onGarage: () => void;
  onTitle: () => void;
}) {
  const podium = result.position <= 3;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center safe-pad-screen bg-[#06070a]/82">
      <div className="w-full max-w-[640px] max-h-[92dvh] overflow-y-auto bg-[#0b0e15] border border-white/14 rounded-sm animate-slide-up">
        <div className="px-6 py-1.5 bg-[#07090e] border-b border-white/8 text-[10px] font-bold tracking-[0.26em] text-amber-400">
          {BRAND_NAME}
        </div>
        <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-medium text-amber-400 tracking-wider">
              {TRACK_BY_ID[result.trackId].name} · {WEATHER_BY_ID[result.weatherId].name}
            </div>
            <h2 className="font-display font-extrabold text-4xl text-white mt-1 flex items-center gap-3">
              {podium ? <Trophy className="w-8 h-8 text-amber-400" /> : <Flag className="w-8 h-8 text-slate-300" />}
              FINISHED P{result.position}
            </h2>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-[11px] text-slate-400">Earned</div>
            <div className="text-xl font-bold text-amber-400">+{result.creditsEarned.toLocaleString()} CR</div>
            <div className="text-xs text-slate-300">+{result.xpEarned} XP</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
            <div className="text-[10px] text-slate-400">{typeof result.kills === 'number' ? 'KOs / Deaths' : 'Best Lap'}</div>
            <div className="font-mono-num font-bold text-base text-white mt-0.5">
              {typeof result.kills === 'number' ? `${result.kills} / ${result.deaths || 0}` : formatLapTime(result.bestLapMs)}
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
            <div className="text-[10px] text-slate-400">Top Speed</div>
            <div className="font-mono-num font-bold text-base text-white mt-0.5">{result.topSpeedKmh} km/h</div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10 rounded-sm">
            <div className="text-[10px] text-slate-400">{result.battleWinner ? 'Team Score' : 'Drift Score'}</div>
            <div className="font-mono-num font-bold text-base text-amber-400 mt-0.5">
              {result.battleWinner ? `${result.redScore || 0} – ${result.blueScore || 0}` : result.driftScore.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="max-h-[175px] overflow-y-auto racing-scroll divide-y divide-white/8 text-xs">
          {result.standings.map((row, idx) => (
            <div key={row.id} className={`flex items-center justify-between py-2 px-2 ${row.isPlayer ? 'bg-amber-500/12 text-white font-semibold' : 'text-slate-300'}`}>
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-amber-400 w-6">P{idx + 1}</span>
                <span>{row.name}{row.isRemote ? ' (Online)' : ''}</span>
                {typeof row.kills === 'number' && (
                  <span className="text-[10px] font-mono-num text-red-400">{row.kills} KO</span>
                )}
              </div>
              <span className="font-mono-num text-slate-400">
                {idx === 0 ? formatLapTime(row.finishTimeMs) : `+${(row.gapMs / 1000).toFixed(2)}s`}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button type="button" onClick={onTitle} className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer">
            Main Menu
          </button>
          <button type="button" onClick={onGarage} className="px-4 py-2 text-xs font-semibold bg-white/12 hover:bg-white/20 text-white rounded-sm cursor-pointer">
            Garage
          </button>
          <button type="button" data-start="true" onClick={onRaceAgain} className="px-6 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-sm cursor-pointer">
            Race Again
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
