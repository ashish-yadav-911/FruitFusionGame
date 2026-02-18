
import React, { useEffect, useRef, useState } from 'react';
import Matter from 'matter-js';
import { FRUITS, CONTAINER_WIDTH, CONTAINER_HEIGHT, GAME_OVER_LINE_Y, PHYSICS_CONFIG } from '../constants';
import { GameStatus, PowerUpType } from '../types';
import { audio } from '../utils/audio';

interface GameCanvasProps {
  status: GameStatus;
  nextFruitIndex: number;
  activePowerUp: PowerUpType;
  onScoreUpdate: (points: number) => void;
  onLevel9Merge: () => void;
  onGameOver: () => void;
  onNextFruitRequested: () => void;
  onPowerUpExecuted: (type: PowerUpType) => void;
}

interface VisualEffect {
  id: string;
  type: 'merge' | 'bomb' | 'lightning';
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  startTime: number;
  duration: number;
  radius: number;
}

const GameCanvas: React.FC<GameCanvasProps> = ({
  status,
  nextFruitIndex,
  activePowerUp,
  onScoreUpdate,
  onLevel9Merge,
  onGameOver,
  onNextFruitRequested,
  onPowerUpExecuted
}) => {
  const sceneRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Matter.Engine | null>(null);
  const runnerRef = useRef<Matter.Runner | null>(null);
  const renderRef = useRef<Matter.Render | null>(null);
  
  const [currentX, setCurrentX] = useState(CONTAINER_WIDTH / 2);
  const effectsRef = useRef<VisualEffect[]>([]);
  const [selectedFruitId, setSelectedFruitId] = useState<number | null>(null);
  
  const canDropRef = useRef(true);
  const statusRef = useRef(status);
  const activePowerUpRef = useRef(activePowerUp);
  const currentYRef = useRef(CONTAINER_HEIGHT / 2);

  const BASE_HEIGHT = 50; 
  const BOMB_RADIUS = 100;

  useEffect(() => {
    statusRef.current = status;
    if (status === GameStatus.PLAYING && engineRef.current) {
        Matter.Composite.clear(engineRef.current.world, false);
        createBoundaries(engineRef.current.world);
        
        // Initial fruit setup - Increased to 5 and up to Level 3
        const count = 5;
        for (let i = 0; i < count; i++) {
          const level = Math.floor(Math.random() * 4); // Varieties up to level 3 (Cherry to Orange)
          const fruitDef = FRUITS[level];
          // Use predictable spacing to avoid immediate merges on spawn
          const spacing = CONTAINER_WIDTH / count;
          const x = (i + 0.5) * spacing;
          // Stagger Y slightly to prevent physics overlap if fruits are large
          const yOffset = (i % 2 === 0 ? 40 : 10);
          const y = CONTAINER_HEIGHT - BASE_HEIGHT - fruitDef.radius - yOffset;
          const fruit = createFruitBody(x, y, fruitDef, level);
          (fruit as any).settled = true;
          Matter.Composite.add(engineRef.current.world, fruit);
        }
    }
  }, [status]);

  useEffect(() => {
    activePowerUpRef.current = activePowerUp;
  }, [activePowerUp]);

  const createBoundaries = (world: Matter.World) => {
    const wallThickness = 100;
    const ground = Matter.Bodies.rectangle(
      CONTAINER_WIDTH / 2, 
      CONTAINER_HEIGHT - BASE_HEIGHT / 2, 
      CONTAINER_WIDTH, 
      BASE_HEIGHT, 
      { isStatic: true, friction: 0.9, render: { visible: false }, label: 'ground' }
    );
    const leftWall = Matter.Bodies.rectangle(
      -wallThickness / 2, 
      CONTAINER_HEIGHT / 2, 
      wallThickness, 
      CONTAINER_HEIGHT * 2, 
      { isStatic: true, friction: 0.5, render: { visible: false } }
    );
    const rightWall = Matter.Bodies.rectangle(
      CONTAINER_WIDTH + wallThickness / 2, 
      CONTAINER_HEIGHT / 2, 
      wallThickness, 
      CONTAINER_HEIGHT * 2, 
      { isStatic: true, friction: 0.5, render: { visible: false } }
    );
    Matter.Composite.add(world, [ground, leftWall, rightWall]);
  };

  useEffect(() => {
    if (!sceneRef.current) return;

    const engine = Matter.Engine.create({
      positionIterations: 10,
      velocityIterations: 10,
      gravity: { y: 2.2 }
    });
    engineRef.current = engine;

    const render = Matter.Render.create({
      element: sceneRef.current,
      engine: engine,
      options: {
        width: CONTAINER_WIDTH,
        height: CONTAINER_HEIGHT,
        wireframes: false,
        background: 'transparent',
        pixelRatio: window.devicePixelRatio || 1
      }
    });
    renderRef.current = render;

    const runner = Matter.Runner.create();
    runnerRef.current = runner;

    createBoundaries(engine.world);

    Matter.Events.on(engine, 'collisionStart', (event) => {
      if (statusRef.current !== GameStatus.PLAYING) return;

      event.pairs.forEach((pair) => {
        const bodyA = pair.bodyA as any;
        const bodyB = pair.bodyB as any;

        if (bodyA.isFruit) bodyA.visualScale = 1.1;
        if (bodyB.isFruit) bodyB.visualScale = 1.1;

        if (bodyA.isFruit && bodyB.isFruit && bodyA.fruitLevel === bodyB.fruitLevel) {
          const level = bodyA.fruitLevel;
          if (level === FRUITS.length - 1) {
             onLevel9Merge();
             audio.playMerge(10);
             Matter.Composite.remove(engine.world, [bodyA, bodyB]);
             return;
          }

          audio.playMerge(level);
          onScoreUpdate(FRUITS[level].points);

          const midX = (bodyA.position.x + bodyB.position.x) / 2;
          const midY = (bodyA.position.y + bodyB.position.y) / 2;

          effectsRef.current.push({
            id: Math.random().toString(),
            type: 'merge',
            x: midX,
            y: midY,
            radius: FRUITS[level].radius,
            startTime: Date.now(),
            duration: 300
          });

          Matter.Composite.remove(engine.world, [bodyA, bodyB]);
          const nextBody = createFruitBody(midX, midY, FRUITS[level + 1], level + 1);
          (nextBody as any).settled = true; 
          (nextBody as any).visualScale = 0.5;
          (nextBody as any).mergeBirthTime = Date.now();
          Matter.Composite.add(engine.world, nextBody);
        }
      });
    });

    Matter.Events.on(engine, 'afterUpdate', () => {
      if (statusRef.current !== GameStatus.PLAYING) return;
      const bodies = Matter.Composite.allBodies(engine.world);
      for (const body of bodies) {
        const b = body as any;
        if (b.isFruit) {
          if (b.visualScale !== 1.0) {
            b.visualScale += (1.0 - b.visualScale) * 0.15;
            if (Math.abs(1.0 - b.visualScale) < 0.01) b.visualScale = 1.0;
          }
          if (b.settled && b.position.y < GAME_OVER_LINE_Y) {
            onGameOver();
            break;
          }
        }
      }
    });

    Matter.Render.run(render);
    Matter.Runner.run(runner, engine);

    return () => {
      Matter.Render.stop(render);
      Matter.Runner.stop(runner);
      Matter.Engine.clear(engine);
      if (render.canvas) render.canvas.remove();
    };
  }, []);

  const createFruitBody = (x: number, y: number, fruitDef: typeof FRUITS[0], level: number) => {
    const body = Matter.Bodies.circle(x, y, fruitDef.radius, {
      ...PHYSICS_CONFIG,
      render: { visible: false }
    });
    (body as any).isFruit = true;
    (body as any).fruitLevel = level;
    (body as any).settled = false;
    (body as any).visualScale = 0.2;
    (body as any).fruitId = Math.random();
    (body as any).mergeBirthTime = 0;
    return body;
  };

  const drawHighlight = (ctx: CanvasRenderingContext2D, radius: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-radius * 0.3, -radius * 0.3, radius * 0.35, radius * 0.2, Math.PI / 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fill();
    ctx.restore();
  };

  const drawFruitShape = (ctx: CanvasRenderingContext2D, body: Matter.Body) => {
    const b = body as any;
    const level = b.fruitLevel;
    const radius = FRUITS[level].radius;
    const def = FRUITS[level];
    const now = Date.now();
    
    // Subtle breathing animation for all fruits
    const breath = Math.sin(now / 400 + b.fruitId * 10) * 0.03;
    
    ctx.save();
    ctx.scale(1 + breath, 1 - breath);
    ctx.fillStyle = def.color;
    ctx.strokeStyle = '#3a2020';
    ctx.lineWidth = Math.max(2.5, radius * 0.1); 
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawBasicFruit = (r: number = radius) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawHighlight(ctx, r);
    };

    switch (level) {
      case 0: // Cherry
        [[-0.45, 0.2], [0.45, 0.3]].forEach(([ox, oy]) => {
          ctx.save();
          ctx.translate(ox * radius, oy * radius);
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          drawHighlight(ctx, radius * 0.65);
          ctx.restore();
        });
        ctx.strokeStyle = '#2d4c2d';
        ctx.lineWidth = radius * 0.15;
        ctx.beginPath();
        ctx.moveTo(-radius * 0.45, -radius * 0.1);
        ctx.quadraticCurveTo(0, -radius * 1.5, 0, -radius * 1.1);
        ctx.moveTo(radius * 0.45, -radius * 0.1);
        ctx.quadraticCurveTo(0, -radius * 1.5, 0, -radius * 1.1);
        ctx.stroke();
        break;

      case 1: // Strawberry
        ctx.beginPath();
        ctx.moveTo(0, radius);
        ctx.bezierCurveTo(radius * 1.4, radius * 0.8, radius * 1.2, -radius * 1.1, 0, -radius);
        ctx.bezierCurveTo(-radius * 1.2, -radius * 1.1, -radius * 1.4, radius * 0.8, 0, radius);
        ctx.fill();
        ctx.stroke();
        drawHighlight(ctx, radius);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        for(let i=0; i<12; i++) {
          const a = (i/12) * Math.PI * 2;
          const d = radius * 0.5;
          ctx.beginPath();
          ctx.arc(Math.cos(a)*d, Math.sin(a)*d, 1.5, 0, Math.PI*2);
          ctx.fill();
        }
        ctx.fillStyle = '#27ae60';
        ctx.beginPath();
        ctx.moveTo(-radius * 0.7, -radius * 0.7);
        ctx.lineTo(0, -radius * 1.3);
        ctx.lineTo(radius * 0.7, -radius * 0.7);
        ctx.fill();
        ctx.stroke();
        break;

      case 2: // Grape - Enhanced Bunch with NO internal outlines
        const grapePoints = [
          [0, -0.2], [-0.5, -0.4], [0.5, -0.4], 
          [-0.4, 0.2], [0.4, 0.2], [0, 0.4],
          [0, 0.8]
        ];
        
        const gRadius = radius * 0.5;
        const gSpacing = radius * 0.6;
        const outlineWidth = ctx.lineWidth;

        // 1. Draw the silhouette (Combined Stroke)
        ctx.save();
        ctx.fillStyle = '#3a2020';
        grapePoints.forEach(([ox, oy]) => {
          ctx.beginPath();
          ctx.arc(ox * gSpacing, oy * gSpacing, gRadius + outlineWidth/2, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();

        // 2. Draw the bunch fills
        grapePoints.forEach(([ox, oy]) => {
          ctx.save();
          ctx.translate(ox * gSpacing, oy * gSpacing);
          ctx.beginPath();
          ctx.arc(0, 0, gRadius, 0, Math.PI * 2);
          ctx.fill();
          // No stroke() here removes the internal lines
          drawHighlight(ctx, gRadius);
          ctx.restore();
        });

        // 3. Draw the stem
        ctx.strokeStyle = '#4a2c2c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.4);
        ctx.lineTo(0, -radius * 1.1);
        ctx.stroke();
        break;

      case 3: // Orange / Dekopon
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.98, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -radius * 0.9, radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawHighlight(ctx, radius);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        for(let i=0; i<15; i++) {
          ctx.beginPath();
          ctx.arc((Math.random()-0.5)*radius*1.5, (Math.random()-0.5)*radius*1.5, 1, 0, Math.PI*2);
          ctx.fill();
        }
        break;

      case 4: // Persimmon
        ctx.beginPath();
        ctx.ellipse(0, radius * 0.05, radius * 1.1, radius * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawHighlight(ctx, radius);
        ctx.fillStyle = '#2d5a27';
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          ctx.lineTo(Math.cos(a) * radius * 0.55, Math.sin(a) * radius * 0.3 - radius * 0.85);
          const ma = a + Math.PI / 4;
          ctx.lineTo(Math.cos(ma) * radius * 0.2, Math.sin(ma) * radius * 0.1 - radius * 0.85);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;

      case 5: // Apple
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.4);
        ctx.bezierCurveTo(radius * 1.2, -radius * 1.4, radius * 1.5, radius * 0.8, 0, radius * 1.0);
        ctx.bezierCurveTo(-radius * 1.5, radius * 0.8, -radius * 1.2, -radius * 1.4, 0, -radius * 0.4);
        ctx.fill();
        ctx.stroke();
        drawHighlight(ctx, radius);
        ctx.strokeStyle = '#4a2c2c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.6);
        ctx.quadraticCurveTo(radius * 0.3, -radius * 1.1, radius * 0.2, -radius * 1.4);
        ctx.stroke();
        ctx.fillStyle = '#27ae60';
        ctx.beginPath();
        ctx.ellipse(radius * 0.4, -radius * 1.1, radius * 0.3, radius * 0.15, -Math.PI/6, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();
        break;

      case 6: // Pear
        ctx.beginPath();
        ctx.moveTo(0, radius);
        ctx.bezierCurveTo(radius * 1.5, radius, radius * 1.2, -radius * 0.2, radius * 0.4, -radius * 0.6);
        ctx.bezierCurveTo(radius * 0.2, -radius * 1.1, -radius * 0.2, -radius * 1.1, -radius * 0.4, -radius * 0.6);
        ctx.bezierCurveTo(-radius * 1.2, -radius * 0.2, -radius * 1.5, radius, 0, radius);
        ctx.fill();
        ctx.stroke();
        drawHighlight(ctx, radius);
        break;

      case 7: // Peach
        ctx.beginPath();
        ctx.moveTo(0, radius * 0.95);
        ctx.bezierCurveTo(radius * 1.6, radius * 0.5, radius * 1.3, -radius * 1.3, 0, -radius * 0.9);
        ctx.bezierCurveTo(-radius * 1.3, -radius * 1.3, -radius * 1.6, radius * 0.5, 0, radius * 0.95);
        ctx.fill();
        ctx.stroke();
        drawHighlight(ctx, radius);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.5);
        ctx.lineTo(0, radius * 0.8);
        ctx.stroke();
        break;

      case 8: // Pineapple
        ctx.beginPath();
        ctx.ellipse(0, radius * 0.1, radius * 0.85, radius * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
        ctx.lineWidth = 2;
        for (let i = -5; i <= 5; i++) {
          ctx.beginPath(); ctx.moveTo(-radius * 2, i * radius * 0.4); ctx.lineTo(radius * 2, i * radius * 0.4 + radius); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(radius * 2, i * radius * 0.4); ctx.lineTo(-radius * 2, i * radius * 0.4 + radius); ctx.stroke();
        }
        ctx.restore();
        drawHighlight(ctx, radius);
        ctx.fillStyle = '#2ecc71';
        for (let i = -2; i <= 2; i++) {
          ctx.save();
          ctx.rotate(i * 0.28);
          ctx.beginPath();
          ctx.moveTo(0, -radius * 0.9);
          ctx.quadraticCurveTo(radius * 0.3, -radius * 1.8, radius * 0.1, -radius * 2.2);
          ctx.quadraticCurveTo(-radius * 0.3, -radius * 1.8, 0, -radius * 0.9);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;

      default:
        drawBasicFruit();
    }

    // --- Dynamic & Animated Face System ---
    const isWorried = (b.position.y < GAME_OVER_LINE_Y + 70) && (statusRef.current === GameStatus.PLAYING);
    const isHappy = (now - b.mergeBirthTime < 1800);
    const isWinning = statusRef.current === GameStatus.WON;
    const isBlinking = !isWorried && !isWinning && (Math.sin(now / 150) > 0.98);
    
    // Idle pupil movement
    const pupilX = Math.cos(now / 1000 + b.fruitId) * 1.5;
    const pupilY = Math.sin(now / 1000 + b.fruitId) * 1.5;
    
    // Worry shaking
    const shakeX = isWorried ? (Math.random() - 0.5) * 2.5 : 0;
    const shakeY = isWorried ? (Math.random() - 0.5) * 2.5 : 0;

    const eyeSize = Math.max(3.5, radius * 0.11);
    const eyeOffset = radius * 0.32;
    const mouthY = radius * 0.28 + shakeY;
    
    ctx.restore(); // Exit scale for face so face doesn't distort too much with breathing
    ctx.save();
    
    // --- Blush ---
    if (isHappy || isWinning) {
      ctx.fillStyle = `rgba(255, 120, 160, ${isWinning ? 0.45 : 0.35})`;
      ctx.beginPath();
      ctx.ellipse(-eyeOffset * 1.4 + shakeX, 8 + shakeY, eyeSize * 2, eyeSize * 1.2, 0, 0, Math.PI * 2);
      ctx.ellipse(eyeOffset * 1.4 + shakeX, 8 + shakeY, eyeSize * 2, eyeSize * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#2c3e50';
    ctx.strokeStyle = '#2c3e50';
    ctx.lineCap = 'round';

    // --- Eyebrows ---
    ctx.lineWidth = Math.max(2, radius * 0.06);
    const browOffset = isWorried ? 2 : 0;
    const browTilt = isWorried ? Math.PI / 8 : isHappy ? -Math.PI / 10 : 0;
    
    [[-1, 1], [1, -1]].forEach(([side, tiltSide]) => {
        ctx.save();
        ctx.translate(side * eyeOffset + shakeX, -eyeSize * 1.8 - browOffset + shakeY);
        ctx.rotate(tiltSide * browTilt);
        ctx.beginPath();
        ctx.moveTo(-eyeSize * 0.8, 0);
        ctx.lineTo(eyeSize * 0.8, 0);
        ctx.stroke();
        ctx.restore();
    });

    // --- Eyes ---
    if (isWinning) {
        // Star eyes for win
        const drawStar = (x: number, y: number, r: number) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.beginPath();
          for(let i=0; i<5; i++) {
            const a = (i/5) * Math.PI * 2 - Math.PI/2;
            ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);
            const a2 = a + Math.PI/5;
            ctx.lineTo(Math.cos(a2)*(r*0.4), Math.sin(a2)*(r*0.4));
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };
        drawStar(-eyeOffset + shakeX, shakeY, eyeSize * 2.2);
        drawStar(eyeOffset + shakeX, shakeY, eyeSize * 2.2);
    } else if (isBlinking) {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-eyeOffset - eyeSize, shakeY); ctx.lineTo(-eyeOffset + eyeSize, shakeY);
        ctx.moveTo(eyeOffset - eyeSize, shakeY); ctx.lineTo(eyeOffset + eyeSize, shakeY);
        ctx.stroke();
    } else {
        const currentEyeSize = isHappy ? eyeSize * 1.25 : isWorried ? eyeSize * 0.8 : eyeSize;
        // White part (optional for extra quality, but keeping solid dark eyes is iconic)
        // Draw Eyes with Pupils
        [[-1], [1]].forEach(([side]) => {
           ctx.beginPath();
           ctx.arc(side * eyeOffset + shakeX, shakeY, currentEyeSize, 0, Math.PI * 2);
           ctx.fill();
           // Small white highlight
           ctx.fillStyle = 'white';
           ctx.beginPath();
           ctx.arc(side * eyeOffset + shakeX + pupilX, shakeY + pupilY - 1, currentEyeSize * 0.4, 0, Math.PI * 2);
           ctx.fill();
           ctx.fillStyle = '#2c3e50';
        });
    }
    
    // --- Mouth ---
    ctx.lineWidth = Math.max(2.5, radius * 0.08);
    if (isWinning) {
      // Large ecstatic open mouth
      ctx.beginPath();
      ctx.ellipse(0 + shakeX, mouthY + 5, radius * 0.25, radius * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff7675';
      ctx.beginPath();
      ctx.ellipse(0 + shakeX, mouthY + 10, radius * 0.15, radius * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (isWorried) {
      // Shaky wavy thin line
      ctx.beginPath();
      const mw = radius * 0.4;
      ctx.moveTo(-mw/2 + shakeX, mouthY);
      for(let i=0; i<4; i++) {
          ctx.quadraticCurveTo(
              -mw/2 + (mw/4)*(i+0.5) + shakeX, mouthY + (i % 2 === 0 ? 3 : -3) + shakeY,
              -mw/2 + (mw/4)*(i+1) + shakeX, mouthY
          );
      }
      ctx.stroke();
    } else if (isHappy) {
      // Deep joyful smile
      ctx.beginPath();
      ctx.arc(0 + shakeX, mouthY - 5, radius * 0.3, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      // Neutral calm smile
      ctx.beginPath();
      ctx.arc(0 + shakeX, mouthY, radius * 0.2, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  };

  useEffect(() => {
    if (!renderRef.current) return;
    const render = renderRef.current;
    
    Matter.Events.on(render, 'afterRender', () => {
      const context = render.context;
      const bodies = Matter.Composite.allBodies(engineRef.current!.world)
        .filter(b => (b as any).isFruit)
        .sort((a, b) => (a as any).fruitId - (b as any).fruitId);
      
      const now = Date.now();
      effectsRef.current = effectsRef.current.filter(eff => now - eff.startTime < eff.duration);

      // Ground render
      context.fillStyle = '#5d4037'; 
      context.fillRect(0, CONTAINER_HEIGHT - BASE_HEIGHT, CONTAINER_WIDTH, BASE_HEIGHT);
      context.fillStyle = '#4e342e'; 
      context.fillRect(0, CONTAINER_HEIGHT - BASE_HEIGHT, CONTAINER_WIDTH, 6);

      bodies.forEach(body => {
        const b = body as any;
        const vScale = b.visualScale || 1.0;
        
        context.save();
        context.translate(body.position.x, body.position.y);
        context.rotate(body.angle);
        context.scale(vScale, vScale);

        if (selectedFruitId === b.fruitId) {
          context.beginPath();
          context.arc(0, 0, FRUITS[b.fruitLevel].radius + 10, 0, Math.PI * 2);
          context.strokeStyle = `rgba(52, 152, 219, ${0.5 + Math.sin(now / 150) * 0.3})`;
          context.lineWidth = 4;
          context.setLineDash([8, 6]);
          context.stroke();
        }

        drawFruitShape(context, body);
        context.restore();
      });

      // Effects rendering
      effectsRef.current.forEach(eff => {
        const progress = (now - eff.startTime) / eff.duration;
        const opacity = 1 - progress;
        
        context.save();
        if (eff.type === 'bomb') {
          context.beginPath();
          const radialRadius = eff.radius * (0.3 + progress * 1.2);
          const gradient = context.createRadialGradient(eff.x, eff.y, 0, eff.x, eff.y, radialRadius);
          gradient.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
          gradient.addColorStop(0.3, `rgba(255, 220, 0, ${opacity})`);
          gradient.addColorStop(0.7, `rgba(255, 80, 0, ${opacity * 0.8})`);
          gradient.addColorStop(1, `rgba(0, 0, 0, 0)`);
          context.fillStyle = gradient;
          context.arc(eff.x, eff.y, radialRadius, 0, Math.PI * 2);
          context.fill();
        } else if (eff.type === 'lightning') {
          context.beginPath();
          context.moveTo(eff.x, eff.y);
          const dx = eff.targetX! - eff.x;
          const dy = eff.targetY! - eff.y;
          const steps = 8;
          for (let i = 1; i <= steps; i++) {
            const tx = eff.x + (dx * i / steps) + (Math.random() - 0.5) * 50;
            const ty = eff.y + (dy * i / steps) + (Math.random() - 0.5) * 50;
            if (i === steps) context.lineTo(eff.targetX!, eff.targetY!);
            else context.lineTo(tx, ty);
          }
          context.strokeStyle = `rgba(80, 200, 255, ${opacity})`;
          context.lineWidth = 10 * opacity;
          context.stroke();
          context.strokeStyle = `rgba(255, 255, 255, ${opacity})`;
          context.lineWidth = 4 * opacity;
          context.stroke();
        } else {
          const pCount = 10;
          const seed = parseFloat(eff.id);
          for (let i = 0; i < pCount; i++) {
            const a = (i / pCount) * Math.PI * 2 + seed;
            const d = eff.radius * (0.2 + progress * 2.5);
            context.fillStyle = `rgba(255, 255, 255, ${opacity})`;
            context.beginPath();
            const px = eff.x + Math.cos(a) * d;
            const py = eff.y + Math.sin(a) * d;
            context.arc(px, py, 4 * (1 - progress), 0, Math.PI * 2);
            context.fill();
          }
        }
        context.restore();
      });

      if (statusRef.current === GameStatus.PLAYING) {
        context.beginPath();
        context.moveTo(10, GAME_OVER_LINE_Y);
        context.lineTo(CONTAINER_WIDTH - 10, GAME_OVER_LINE_Y);
        context.strokeStyle = 'rgba(231, 76, 60, 0.4)';
        context.lineWidth = 3;
        context.setLineDash([12, 10]);
        context.stroke();
      }

      if (activePowerUpRef.current === PowerUpType.BOMB && statusRef.current === GameStatus.PLAYING) {
        context.save();
        context.beginPath();
        context.arc(currentX, currentYRef.current, BOMB_RADIUS, 0, Math.PI * 2);
        context.strokeStyle = 'rgba(255, 80, 0, 0.5)';
        context.setLineDash([6, 6]);
        context.lineWidth = 3;
        context.stroke();
        context.fillStyle = 'rgba(255, 80, 0, 0.08)';
        context.fill();
        context.restore();
      }
    });
  }, [selectedFruitId]);

  const handleInteraction = (e: React.PointerEvent) => {
    if (status !== GameStatus.PLAYING) return;
    const rect = sceneRef.current?.parentElement?.getBoundingClientRect();
    if (!rect) return;
    
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    currentYRef.current = y;

    const currentFruitRadius = FRUITS[nextFruitIndex].radius;
    setCurrentX(Math.max(currentFruitRadius + 10, Math.min(x, CONTAINER_WIDTH - currentFruitRadius - 10)));
    
    if (e.type === 'pointerup') {
      if (activePowerUp === PowerUpType.BOMB) {
        executeBomb(x, y);
      } else if (activePowerUp === PowerUpType.LIGHTNING) {
        executeLightning(x, y);
      } else {
        dropFruit();
      }
    }
  };

  const executeLightning = (x: number, y: number) => {
    if (!engineRef.current) return;
    const bodies = Matter.Composite.allBodies(engineRef.current.world).filter(b => (b as any).isFruit);
    const clickedBody = bodies.find(b => {
      const dx = b.position.x - x;
      const dy = b.position.y - y;
      const radius = FRUITS[(b as any).fruitLevel].radius;
      return Math.sqrt(dx * dx + dy * dy) < radius + 15;
    }) as any;

    if (!clickedBody) {
      setSelectedFruitId(null);
      return;
    }

    if (selectedFruitId === null) {
      setSelectedFruitId(clickedBody.fruitId);
      audio.playPop(600, 0.05);
    } else {
      const firstBody = bodies.find(b => (b as any).fruitId === selectedFruitId) as any;
      if (firstBody && firstBody !== clickedBody && firstBody.fruitLevel === clickedBody.fruitLevel) {
        const level = firstBody.fruitLevel;
        const midX = (firstBody.position.x + clickedBody.position.x) / 2;
        const midY = (firstBody.position.y + clickedBody.position.y) / 2;
        
        audio.playLightningStrike();
        
        effectsRef.current.push({
          id: Math.random().toString(),
          type: 'lightning',
          x: firstBody.position.x,
          y: firstBody.position.y,
          targetX: clickedBody.position.x,
          targetY: clickedBody.position.y,
          radius: 0,
          startTime: Date.now(),
          duration: 400
        });
        
        setSelectedFruitId(null);
        onPowerUpExecuted(PowerUpType.LIGHTNING);

        setTimeout(() => {
          if (!engineRef.current) return;
          Matter.Composite.remove(engineRef.current.world, [firstBody, clickedBody]);
          if (level < FRUITS.length - 1) {
            const nextBody = createFruitBody(midX, midY, FRUITS[level + 1], level + 1);
            (nextBody as any).settled = true;
            (nextBody as any).mergeBirthTime = Date.now();
            Matter.Composite.add(engineRef.current.world, nextBody);
            onScoreUpdate(FRUITS[level].points * 2);
          } else {
            onLevel9Merge();
          }
        }, 300);
      } else {
        setSelectedFruitId(clickedBody.fruitId);
        audio.playPop(600, 0.05);
      }
    }
  };

  const executeBomb = (x: number, y: number) => {
    if (!engineRef.current) return;
    audio.playExplosion();
    const bodies = Matter.Composite.allBodies(engineRef.current.world).filter(b => (b as any).isFruit);
    const toRemove: Matter.Body[] = [];
    bodies.forEach(body => {
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < BOMB_RADIUS) toRemove.push(body);
    });
    
    if (toRemove.length > 0) {
      Matter.Composite.remove(engineRef.current.world, toRemove);
      onScoreUpdate(toRemove.length * 10);
    }

    effectsRef.current.push({
      id: Math.random().toString(),
      type: 'bomb',
      x,
      y,
      radius: BOMB_RADIUS,
      startTime: Date.now(),
      duration: 600
    });
    
    onPowerUpExecuted(PowerUpType.BOMB);
  };

  const dropFruit = () => {
    if (status !== GameStatus.PLAYING || !canDropRef.current || activePowerUpRef.current !== PowerUpType.NONE) return;
    canDropRef.current = false;
    audio.playDrop();
    const fruitDef = FRUITS[nextFruitIndex];
    const newFruit = createFruitBody(currentX, 40, fruitDef, nextFruitIndex);
    Matter.Composite.add(engineRef.current!.world, newFruit);
    setTimeout(() => { (newFruit as any).settled = true; }, 1200);
    onNextFruitRequested();
    setTimeout(() => { canDropRef.current = true; }, 500);
  };

  return (
    <div 
      className={`relative bg-[#fff9eb]/80 rounded-[3rem] shadow-[0_25px_60px_rgba(0,0,0,0.1)] border-x-[6px] border-white/60 overflow-hidden touch-none transition-all ${activePowerUp !== PowerUpType.NONE ? 'ring-8 ring-amber-400/50 scale-[1.02]' : ''}`}
      onPointerMove={handleInteraction}
      onPointerUp={handleInteraction}
      style={{ width: CONTAINER_WIDTH, height: CONTAINER_HEIGHT }}
    >
      <div ref={sceneRef} className="w-full h-full pointer-events-none" />
      
      {status === GameStatus.PLAYING && activePowerUp === PowerUpType.NONE && (
        <div className="absolute top-0 pointer-events-none flex flex-col items-center" style={{ left: currentX, transform: 'translateX(-50%)', top: 5 }}>
          <div className="w-[2px] h-[500px] bg-amber-900/10" />
          <div className="absolute top-0 flex items-center justify-center" style={{ width: FRUITS[nextFruitIndex].radius * 2, height: FRUITS[nextFruitIndex].radius * 2 }}>
             <canvas 
               width={FRUITS[nextFruitIndex].radius * 2.8} 
               height={FRUITS[nextFruitIndex].radius * 2.8} 
               style={{ width: '100%', height: '100%', opacity: 0.9 }}
               ref={(el) => {
                 if (el) {
                   const ctx = el.getContext('2d');
                   if (ctx) {
                     ctx.clearRect(0, 0, el.width, el.height);
                     ctx.save();
                     ctx.translate(el.width/2, el.height/2);
                     const tempBody = { isFruit: true, fruitLevel: nextFruitIndex, position: { y: 1000 }, visualScale: 1.0, mergeBirthTime: 0, fruitId: 999 };
                     drawFruitShape(ctx, tempBody as any);
                     ctx.restore();
                   }
                 }
               }}
             />
          </div>
        </div>
      )}
      
      {activePowerUp !== PowerUpType.NONE && (
        <div className="absolute top-12 left-0 right-0 text-center pointer-events-none animate-bounce">
          <span className={`${activePowerUp === PowerUpType.BOMB ? 'bg-gradient-to-r from-orange-600 to-red-600' : 'bg-gradient-to-r from-blue-600 to-cyan-600'} text-white px-6 py-2.5 rounded-full text-xs font-black uppercase tracking-[0.2em] shadow-2xl border-2 border-white/40`}>
            {activePowerUp === PowerUpType.BOMB ? 'BOMB ACTIVE' : 'LIGHTNING ACTIVE'}
          </span>
        </div>
      )}
    </div>
  );
};

export default GameCanvas;
