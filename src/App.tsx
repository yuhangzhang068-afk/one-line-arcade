import { useState } from 'react';
import { Lobby, type LobbyLaunch } from './ui/lobby/Lobby';
import { GameHost } from './ui/game/GameHost';
import { updateEntryResult } from './state/library';

export default function App() {
  const [launch, setLaunch] = useState<LobbyLaunch | null>(null);

  if (!launch) {
    return <Lobby onLaunch={setLaunch} />;
  }

  return (
    <GameHost
      launch={launch}
      onExit={() => setLaunch(null)}
      onFinish={(result, libraryId) => {
        if (libraryId) updateEntryResult(libraryId, result);
      }}
    />
  );
}
