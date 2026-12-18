import { useEffect, useState } from 'react';
import { AudioControl } from './components/AudioControl';
import { CardCodexModal } from './components/CardCodexModal';
import { FlipbookModal } from './components/FlipbookModal';
import { GameTable } from './components/GameTable';
import { LobbyView } from './components/LobbyView';
import { RoomView } from './components/RoomView';
import { SettingsModal } from './components/SettingsModal';
import { TutorialModal } from './components/TutorialModal';
import { useGameSocket } from './hooks/useSocket';
import { useSound } from './hooks/useSound';

export default function App() {
  const socket = useGameSocket();
  const sound = useSound();

  // Play hints MUST default to OFF (false)!
  const [showPlayHints, setShowPlayHints] = useState<boolean>(false);
  const [rulebookOpen, setRulebookOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [initialRoomCode, setInitialRoomCode] = useState('');

  // Read ?room=XXXXXX from shared invite link
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rc = params.get('room');
      if (rc) setInitialRoomCode(rc.toUpperCase());
    } catch {}
  }, []);

  const inGame = Boolean(socket.gameView && socket.room);

  const startGuidedPractice = () => {
    let savedName = '阿狸新手';
    try {
      savedName = localStorage.getItem('ali_player_name') || '阿狸新手';
    } catch {}
    setShowPlayHints(true);
    void socket.createRoom(
      savedName,
      { maxPlayers: 4, aiSpeed: 'relaxed', haopaiAsWanjian: false },
      true,
      true
    );
  };

  return (
    <div
      className={
        inGame
          ? 'relative h-dvh w-full overflow-hidden'
          : 'relative min-h-dvh w-full overflow-x-hidden overflow-y-auto'
      }
    >
      {/* Top-right persistent audio control on Lobby & Waiting Room */}
      {!inGame && (
        <div className="fixed right-3 top-3 z-30">
          <AudioControl
            enabled={sound.enabled}
            volume={sound.volume}
            bgmEnabled={sound.bgmEnabled}
            bgmVolume={sound.bgmVolume}
            onToggle={sound.setEnabled}
            onVolumeChange={sound.setVolume}
            onToggleBgm={sound.setBgmEnabled}
            onBgmVolumeChange={sound.setBgmVolume}
            onTestClick={() => sound.play('click')}
          />
        </div>
      )}

      {socket.autoJoiningRoom && !socket.room ? (
        <div className="ali-table-bg flex min-h-dvh flex-col items-center justify-center px-4 text-center">
          <div className="ali-parchment w-full max-w-sm rounded-3xl p-6">
            <div className="font-storybook text-2xl text-[#4a2612]">
              正在进入房间 {socket.autoJoiningRoom}...
            </div>
            <p className="mt-2 text-xs text-[#7c5938]">
              正在为您同步牌桌与座位状态，请稍候片刻
            </p>
          </div>
        </div>
      ) : inGame && socket.gameView && socket.room ? (
        <GameTable
          view={socket.gameView}
          isHost={socket.room.hostId === socket.playerId}
          showPlayHints={showPlayHints}
          soundEnabled={sound.enabled}
          volume={sound.volume}
          bgmEnabled={sound.bgmEnabled}
          bgmVolume={sound.bgmVolume}
          onToggleSound={sound.setEnabled}
          onVolumeChange={sound.setVolume}
          onToggleBgm={sound.setBgmEnabled}
          onBgmVolumeChange={sound.setBgmVolume}
          onPlaySound={sound.play}
          onOpenRulebook={() => setRulebookOpen(true)}
          onOpenCodex={() => setCodexOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPickCharacter={socket.pickCharacter}
          onPlayCard={socket.playCard}
          onActivateSkill={socket.activateSkill}
          onEndPlayPhase={socket.endPlayPhase}
          onRespondPrompt={socket.respondPrompt}
          onPlayAgain={() => {
            sound.play('shuffle');
            void socket.startGame();
          }}
          onBackToRoom={socket.backToLobbyRoom}
          onLeave={socket.leaveRoom}
          onToggleAiTakeover={socket.toggleAiTakeover}
        />
      ) : socket.room ? (
        <RoomView
          room={socket.room}
          playerId={socket.playerId}
          errorMsg={socket.errorMsg}
          onUpdateSettings={socket.updateSettings}
          onAddAi={socket.addAi}
          onFillAi={socket.fillAi}
          onRemoveSeat={socket.removeSeat}
          onStartGame={() => {
            sound.play('shuffle');
            void socket.startGame();
          }}
          onLeave={socket.leaveRoom}
          onSwitchSpectator={socket.switchSpectator}
          onClickSound={() => sound.play('click')}
        />
      ) : (
        <LobbyView
          connected={socket.connected}
          initialRoomCode={initialRoomCode}
          errorMsg={socket.errorMsg}
          onCreateRoom={(name, settings, soloAiFill, autoStart) => {
            void socket.createRoom(name, settings, soloAiFill, autoStart);
          }}
          onJoinRoom={(code, name, asSpectator) => {
            void socket.joinRoom(code, name, asSpectator);
          }}
          onOpenRulebook={() => setRulebookOpen(true)}
          onOpenCodex={() => setCodexOpen(true)}
          onOpenTutorial={() => setTutorialOpen(true)}
          onClickSound={() => sound.play('click')}
        />
      )}

      {/* Interactive 12-Page Official Flipbook Rulebook */}
      <FlipbookModal
        open={rulebookOpen}
        onClose={() => setRulebookOpen(false)}
        onPageTurn={() => sound.play('pageTurn')}
      />

      {/* Full 162-Card Searchable Gallery Codex */}
      <CardCodexModal
        open={codexOpen}
        onClose={() => setCodexOpen(false)}
        onSound={() => sound.play('cardFlip')}
      />

      {/* Interactive Beginner Tutorial & 1-Click Guided Practice */}
      <TutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartPractice={startGuidedPractice}
        onSound={() => sound.play('click')}
      />

      {/* In-Game Settings Modal (Play Hints Default OFF!) */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        showPlayHints={showPlayHints}
        onTogglePlayHints={(v) => {
          sound.play('click');
          setShowPlayHints(v);
        }}
        soundEnabled={sound.enabled}
        volume={sound.volume}
        bgmEnabled={sound.bgmEnabled}
        bgmVolume={sound.bgmVolume}
        onToggleSound={sound.setEnabled}
        onVolumeChange={sound.setVolume}
        onToggleBgm={sound.setBgmEnabled}
        onBgmVolumeChange={sound.setBgmVolume}
        roomSettings={socket.room?.settings}
        inGame={inGame}
        aiTakeover={
          socket.gameView?.players.find((p) => p.playerId === socket.playerId)?.aiTakeover ?? false
        }
        onToggleAiTakeover={(v) => {
          sound.play('click');
          socket.toggleAiTakeover(v);
        }}
        onLeaveGame={() => {
          sound.play('click');
          socket.leaveRoom();
        }}
      />
    </div>
  );
}
