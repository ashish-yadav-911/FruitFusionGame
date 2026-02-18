
import React, { useState, useEffect, useCallback } from 'react';
import GameCanvas from './components/GameCanvas';
import { GameStatus, GameState, PowerUpType } from './types';
import { FRUITS, MAX_DROPPABLE_INDEX } from './constants';
import { getMotivationalMessage } from './services/geminiService';
import { audio } from './utils/audio';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>({
    score: 0,
    status: GameStatus.PLAYING,
    nextFruitIndex: Math.floor(Math.random() * (MAX_DROPPABLE_INDEX + 1)),
    level9Count: 0,
    activePowerUp: PowerUpType.NONE,
    powerUpCharges: {
      [PowerUpType.BOMB]: 3,
      [PowerUpType.LIGHTNING]: 2
    }
  });
  const [message, setMessage] = useState<string>("Merge fruits to grow them!");
  const [highScore, setHighScore] = useState<number>(0);

  useEffect(() => {
    const saved = localStorage.getItem('fruity-fusion-highscore');
    if (saved) setHighScore(parseInt(saved));
  }, []);

  useEffect(() => {
    if (gameState.score > highScore) {
      setHighScore(gameState.score);
      localStorage.setItem('fruity-fusion-highscore', gameState.score.toString());
    }
  }, [gameState.score, highScore]);

  const handleScoreUpdate = useCallback((points: number) => {
    setGameState(prev => ({ ...prev, score: prev.score + points }));
  }, []);

  const handleLevel9Merge = useCallback(() => {
    setGameState(prev => {
      const newCount = prev.level9Count + 1;
      if (newCount >= 2) return { ...prev, level9Count: newCount, status: GameStatus.WON };
      return { ...prev, level9Count: newCount };
    });
    triggerAiMessage('win');
  }, [gameState.score]);

  const handleGameOver = useCallback(() => {
    setGameState(prev => ({ ...prev, status: GameStatus.GAMEOVER }));
    triggerAiMessage('gameover');
  }, [gameState.score]);

  const handleNextFruitRequested = useCallback(() => {
    setGameState(prev => ({
      ...prev,
      nextFruitIndex: Math.floor(Math.random() * (MAX_DROPPABLE_INDEX + 1))
    }));
  }, []);

  const handlePowerUpExecuted = useCallback((type: PowerUpType) => {
    setGameState(prev => ({
      ...prev,
      activePowerUp: PowerUpType.NONE,
      powerUpCharges: {
        ...prev.powerUpCharges,
        [type]: Math.max(0, (prev.powerUpCharges[type] || 0) - 1)
      }
    }));
  }, []);

  const triggerAiMessage = async (type: 'merge' | 'gameover' | 'win') => {
    const msg = await getMotivationalMessage(gameState.score, type);
    setMessage(msg);
  };

  const restartGame = () => {
    setGameState({
      score: 0,
      status: GameStatus.PLAYING,
      nextFruitIndex: Math.floor(Math.random() * (MAX_DROPPABLE_INDEX + 1)),
      level9Count: 0,
      activePowerUp: PowerUpType.NONE,
      powerUpCharges: { [PowerUpType.BOMB]: 3, [PowerUpType.LIGHTNING]: 2 }
    });
    setMessage("Good luck! Try to keep them low.");
  };

  const togglePowerUp = (type: PowerUpType) => {
    if (gameState.status !== GameStatus.PLAYING) return;
    if ((gameState.powerUpCharges[type] || 0) === 0) return;
    
    setGameState(prev => ({
      ...prev,
      activePowerUp: prev.activePowerUp === type ? PowerUpType.NONE : type
    }));
    audio.playPowerUp();
  };

  const isGameOver = gameState.status === GameStatus.GAMEOVER || gameState.status === GameStatus.WON;

  return (
    <div className="relative w-full h-[100svh] flex flex-col items-center bg-[#f7f1e3] overflow-hidden select-none">
      <div className="w-full max-w-md px-6 pt-6 flex justify-between items-center z-20">
        <div className="flex flex-col">
          <span className="text-[10px] font-black text-amber-900/40 uppercase tracking-[0.2em]">Current Score</span>
          <span className="text-4xl font-black text-amber-900 leading-none">{gameState.score}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-black text-amber-900/40 uppercase tracking-[0.2em]">High Score</span>
          <span className="text-2xl font-black text-amber-900/60 leading-none">{highScore}</span>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center w-full relative">
        <div className={isGameOver ? 'blur-sm grayscale-[0.2] transition-all duration-500' : ''}>
          <GameCanvas 
            status={gameState.status}
            nextFruitIndex={gameState.nextFruitIndex}
            activePowerUp={gameState.activePowerUp}
            onScoreUpdate={handleScoreUpdate}
            onLevel9Merge={handleLevel9Merge}
            onGameOver={handleGameOver}
            onNextFruitRequested={handleNextFruitRequested}
            onPowerUpExecuted={handlePowerUpExecuted}
          />
        </div>

        {isGameOver && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-8 bg-black/10 backdrop-blur-[2px] animate-in fade-in duration-300">
            <div className="bg-white p-10 rounded-[4rem] shadow-[0_20px_50px_rgba(0,0,0,0.15)] text-center border-[10px] border-[#fef3c7] max-w-[320px] w-full transform scale-110">
              <h2 className="text-5xl font-black text-[#5d4037] mb-2 tracking-tight uppercase">
                {gameState.status === GameStatus.WON ? 'WON' : 'LOST'}
              </h2>
              <p className="text-[#a1887f] font-bold text-sm mb-8 px-4 leading-tight italic">
                "{message}"
              </p>
              <button 
                onClick={restartGame}
                className="w-full bg-[#d87d0e] hover:bg-[#e68a1a] text-white py-4 rounded-2xl font-black text-xl shadow-[0_6px_0_#b36200] active:shadow-none active:translate-y-1 transition-all uppercase tracking-wide"
              >
                PLAY AGAIN
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="w-full max-w-md px-8 pb-10 flex flex-col items-center gap-4 z-20">
         <div className="flex items-center gap-3 w-full">
           <div className="flex-1 flex items-center gap-3 bg-white/60 px-4 py-2 rounded-full border-2 border-white shadow-sm overflow-hidden">
             <div className="flex flex-col min-w-[40px]">
               <span className="text-[9px] font-black text-amber-900/30 uppercase tracking-widest">Next</span>
               <span className="font-bold text-amber-900/80 text-[10px] leading-tight truncate">{FRUITS[gameState.nextFruitIndex].name}</span>
             </div>
             <div className="text-2xl drop-shadow-sm">{FRUITS[gameState.nextFruitIndex].emoji}</div>
           </div>

           <button 
             onClick={() => togglePowerUp(PowerUpType.BOMB)}
             disabled={gameState.powerUpCharges[PowerUpType.BOMB] === 0 || gameState.status !== GameStatus.PLAYING}
             className={`px-4 py-2 rounded-full border-2 transition-all flex items-center gap-1.5 ${
               gameState.activePowerUp === PowerUpType.BOMB 
               ? 'bg-orange-500 border-orange-200 text-white scale-110 shadow-lg' 
               : 'bg-white/60 border-white text-orange-600 hover:bg-white shadow-sm disabled:opacity-30 disabled:grayscale'
             }`}
           >
             <span className="text-xl">💣</span>
             <span className="text-xs font-black leading-none">x{gameState.powerUpCharges[PowerUpType.BOMB]}</span>
           </button>

           <button 
             onClick={() => togglePowerUp(PowerUpType.LIGHTNING)}
             disabled={gameState.powerUpCharges[PowerUpType.LIGHTNING] === 0 || gameState.status !== GameStatus.PLAYING}
             className={`px-4 py-2 rounded-full border-2 transition-all flex items-center gap-1.5 ${
               gameState.activePowerUp === PowerUpType.LIGHTNING 
               ? 'bg-blue-500 border-blue-200 text-white scale-110 shadow-lg' 
               : 'bg-white/60 border-white text-blue-600 hover:bg-white shadow-sm disabled:opacity-30 disabled:grayscale'
             }`}
           >
             <span className="text-xl">⚡</span>
             <span className="text-xs font-black leading-none">x{gameState.powerUpCharges[PowerUpType.LIGHTNING]}</span>
           </button>
         </div>
         
         <p className="text-[10px] font-black text-amber-900/30 uppercase tracking-[0.3em] text-center max-w-[200px]">
           {gameState.activePowerUp === PowerUpType.BOMB ? "Tap to explode area!" : gameState.activePowerUp === PowerUpType.LIGHTNING ? "Tap two matching fruits!" : "Keep them low!"}
         </p>
      </div>
    </div>
  );
};

export default App;
