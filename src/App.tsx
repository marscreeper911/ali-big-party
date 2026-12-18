import { AnimatePresence, motion } from 'framer-motion';
import { Home, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AudioControl } from './components/AudioControl';
import { CardCodexModal } from './components/CardCodexModal';
import { ChangelogModal } from './components/ChangelogModal';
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
  const [changelogOpen, setChangelogOpen] = useState(false);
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
          chatMessages={socket.chatMessages}
          onSendChat={socket.sendChat}
        />
      ) : socket.room ? (
        <RoomView
          room={socket.room}
          playerId={socket.playerId}
          errorMsg={socket.errorMsg}
          chatMessages={socket.chatMessages}
          onUpdateSettings={socket.updateSettings}
          onRename={socket.renamePlayer}
          onSendChat={socket.sendChat}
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
          onOpenChangelog={() => setChangelogOpen(true)}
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
        onOpenChangelog={() => setChangelogOpen(true)}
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

      {/* Version & Changelog Modal */}
      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />

      {/* Host Rematch Invite Modal (shown to non-host players when host returns to room after a match!) */}
      <AnimatePresence>
        {socket.rematchInvite && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="ali-parchment w-full max-w-sm rounded-3xl p-6 text-center text-[#3a2618]"
            >
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#cc3628] text-white shadow-md">
                <RotateCcw className="h-6 w-6" />
              </div>
              <h3 className="font-storybook text-2xl text-[#4a2612]">房主邀请再来一把！</h3>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#6e4b2c]">
                房主 <strong className="text-[#cc3628]">{socket.rematchInvite.hostName}</strong> 已回到房间{' '}
                <strong>{socket.rematchInvite.roomCode}</strong> 准备开启新一局，是否留在座位上继续一起玩？
              </p>
              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => {
                    sound.play('click');
                    socket.dismissRematchInvite();
                  }}
                  className="ali-btn-primary flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black"
                >
                  <RotateCcw className="h-4 w-4" />
                  再来一把！留在备战席
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.play('click');
                    socket.leaveRoom();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#c99542] bg-[#fffaf0] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#5a3518] hover:bg-[#f2dbb1]"
                >
                  <Home className="h-4 w-4" />
                  不来了，返回大厅
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
