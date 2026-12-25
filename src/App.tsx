import { useEffect, useState } from 'react';
import { PixelIcon } from './ui/pixelIcons';
import { isMuted, setMuted } from './ui/audio';
import { Lobby, type LobbyLaunch } from './ui/lobby/Lobby';
import { GameHost } from './ui/game/GameHost';
import { updateEntryResult } from './state/library';

export default function App() {
  const [launch, setLaunch] = useState<LobbyLaunch | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('ola-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('ola-theme', theme);
    } catch {
      /* 本地存储不可用时仅本次会话生效 */
    }
  }, [theme]);
  const [mute, setMute] = useState(() => isMuted());
  const toggle = (
    <div className="floating-toggles">
      <button
        className="theme-toggle"
        aria-label={mute ? '打开音效' : '关闭音效'}
        onClick={() => {
          setMuted(!mute);
          setMute(!mute);
        }}
      >
        <PixelIcon name={mute ? 'lock' : 'music'} size={10} />{' '}
        <span className="tog-label">{mute ? '音效 关' : '音效 开'}</span>
      </button>
      <button
        className="theme-toggle"
        aria-label="切换深色或浅色主题"
        onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      >
        <PixelIcon name={theme === 'dark' ? 'star' : 'cndl'} size={10} />{' '}
        <span className="tog-label">{theme === 'dark' ? '浅色' : '深色'}</span>
      </button>
    </div>
  );

  if (!launch) {
    return (
      <>
        {toggle}
        <Lobby onLaunch={setLaunch} />
      </>
    );
  }

  return (
    <>
      {toggle}
      <GameHost
        launch={launch}
        onExit={() => setLaunch(null)}
        onFinish={(result, libraryId) => {
          if (libraryId) updateEntryResult(libraryId, result);
        }}
      />
    </>
  );
}
