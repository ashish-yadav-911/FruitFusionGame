
export interface FruitDefinition {
  id: number;
  name: string;
  radius: number;
  color: string;
  emoji: string;
  points: number;
}

export enum GameStatus {
  IDLE = 'IDLE',
  PLAYING = 'PLAYING',
  GAMEOVER = 'GAMEOVER',
  WON = 'WON'
}

export enum PowerUpType {
  NONE = 'NONE',
  BOMB = 'BOMB',
  LIGHTNING = 'LIGHTNING'
}

export interface GameState {
  score: number;
  status: GameStatus;
  nextFruitIndex: number;
  level9Count: number;
  activePowerUp: PowerUpType;
  powerUpCharges: {
    [key in PowerUpType]?: number;
  };
}
