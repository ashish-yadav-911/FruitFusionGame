
import { FruitDefinition } from './types';

export const FRUITS: FruitDefinition[] = [
  { id: 0, name: 'Cherry', radius: 18, color: '#FF4D4D', emoji: '🍒', points: 2 },
  { id: 1, name: 'Strawberry', radius: 26, color: '#FF2E2E', emoji: '🍓', points: 4 },
  { id: 2, name: 'Grape', radius: 34, color: '#9B59B6', emoji: '🍇', points: 8 },
  { id: 3, name: 'Dekopon', radius: 44, color: '#F39C12', emoji: '🍊', points: 16 },
  { id: 4, name: 'Persimmon', radius: 55, color: '#E67E22', emoji: '🍎', points: 32 },
  { id: 5, name: 'Apple', radius: 68, color: '#C0392B', emoji: '🍎', points: 64 },
  { id: 6, name: 'Pear', radius: 82, color: '#F1C40F', emoji: '🍐', points: 128 },
  { id: 7, name: 'Peach', radius: 98, color: '#FF7979', emoji: '🍑', points: 256 },
  { id: 8, name: 'Pineapple', radius: 118, color: '#FDCB6E', emoji: '🍍', points: 512 }
];

export const MAX_DROPPABLE_INDEX = 3;
export const CONTAINER_WIDTH = 340; 
export const CONTAINER_HEIGHT = 540; 
export const GAME_OVER_LINE_Y = 100;

export const PHYSICS_CONFIG = {
  friction: 0.1,        
  restitution: 0.25,     
  density: 0.001,       
  frictionAir: 0.015,   
  slop: 0.02           
};
