"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type Direction = "up" | "down" | "left" | "right";
type Tile = 0 | 1;

type Position = {
  row: number;
  col: number;
};

type Ghost = {
  id: number;
  row: number;
  col: number;
  direction: Direction;
  color: string;
};

type LevelConfig = {
  label: string;
  tickMs: number;
  ghostCount: number;
  ghostDecisionRate: number;
  scoreMultiplier: number;
};

type GameState = "ready" | "playing" | "paused" | "won" | "lost";

const MAZE_TEMPLATE = [
  "1111111111111111111",
  "1000000010000000001",
  "1011111010111111101",
  "1000000000000000001",
  "1011011111111011011",
  "1001000001000001001",
  "1111011101011101011",
  "1000010000000100001",
  "1011110111110111101",
  "1000000100010000001",
  "1111010111010111011",
  "1000010000000100001",
  "1011110111110111101",
  "1000000001000000001",
  "1011011111111011011",
  "1001000000000001001",
  "1011111010111111101",
  "1000000010000000001",
  "1111111111111111111",
] as const;

const BASE_BOARD: Tile[][] = MAZE_TEMPLATE.map((line) =>
  line.split("").map((char) => (char === "1" ? 1 : 0)),
);

const PLAYER_START: Position = { row: 1, col: 1 };
const GHOST_SPAWNS: Position[] = [
  { row: 9, col: 9 },
  { row: 9, col: 8 },
  { row: 9, col: 10 },
  { row: 8, col: 9 },
  { row: 10, col: 9 },
];

const GHOST_COLORS = ["#ff595e", "#8ac926", "#1982c4", "#ffca3a", "#f15bb5"];

const LEVELS: LevelConfig[] = [
  { label: "City Start", tickMs: 240, ghostCount: 1, ghostDecisionRate: 0.3, scoreMultiplier: 1 },
  { label: "Maze Rush", tickMs: 210, ghostCount: 2, ghostDecisionRate: 0.38, scoreMultiplier: 2 },
  { label: "Neon Chase", tickMs: 180, ghostCount: 3, ghostDecisionRate: 0.46, scoreMultiplier: 3 },
  { label: "Tunnel Panic", tickMs: 155, ghostCount: 4, ghostDecisionRate: 0.54, scoreMultiplier: 4 },
  { label: "Final Frenzy", tickMs: 130, ghostCount: 5, ghostDecisionRate: 0.64, scoreMultiplier: 5 },
];

const DIRECTION_VECTORS: Record<Direction, Position> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

const DIRECTION_ORDER: Direction[] = ["up", "left", "down", "right"];

function clonePellets() {
  return BASE_BOARD.map((row) => row.map((tile) => (tile === 0 ? 1 : 0)));
}

function createGhosts(level: number): Ghost[] {
  return Array.from({ length: LEVELS[level].ghostCount }, (_, index) => {
    const spawn = GHOST_SPAWNS[index];
    return {
      id: index,
      row: spawn.row,
      col: spawn.col,
      direction: DIRECTION_ORDER[index % DIRECTION_ORDER.length],
      color: GHOST_COLORS[index % GHOST_COLORS.length],
    };
  });
}

function isWall(row: number, col: number) {
  return BASE_BOARD[row]?.[col] === 1;
}

function canMove(position: Position, direction: Direction) {
  const delta = DIRECTION_VECTORS[direction];
  const nextRow = position.row + delta.row;
  const nextCol = position.col + delta.col;
  return !isWall(nextRow, nextCol);
}

function move(position: Position, direction: Direction): Position {
  const delta = DIRECTION_VECTORS[direction];
  return {
    row: position.row + delta.row,
    col: position.col + delta.col,
  };
}

function distance(a: Position, b: Position) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function chooseGhostDirection(ghost: Ghost, player: Position, levelConfig: LevelConfig): Direction {
  const options = DIRECTION_ORDER.filter((direction) =>
    canMove({ row: ghost.row, col: ghost.col }, direction),
  );

  if (options.length <= 1) {
    return options[0] ?? ghost.direction;
  }

  if (Math.random() >= levelConfig.ghostDecisionRate) {
    return options.includes(ghost.direction)
      ? ghost.direction
      : options[Math.floor(Math.random() * options.length)];
  }

  return options
    .slice()
    .sort((first, second) => {
      const nextFirst = move({ row: ghost.row, col: ghost.col }, first);
      const nextSecond = move({ row: ghost.row, col: ghost.col }, second);
      return distance(nextFirst, player) - distance(nextSecond, player);
    })[0];
}

function getMessage(gameState: GameState, level: number) {
  if (gameState === "ready") {
    return "Press Start or use an arrow key to begin.";
  }

  if (gameState === "paused") {
    return "Game paused. Tap resume when you are ready.";
  }

  if (gameState === "won") {
    return level === LEVELS.length - 1
      ? "You cleared all 5 levels. The maze is yours."
      : `Level ${level + 1} clear. Get ready for ${LEVELS[level + 2]?.label}.`;
  }

  if (gameState === "lost") {
    return "The ghosts caught you. Restart to try again.";
  }

  return `Clear every pellet to unlock Level ${level + 2}.`;
}

export function PacmanGame() {
  const [level, setLevel] = useState(0);
  const [gameState, setGameState] = useState<GameState>("ready");
  const [player, setPlayer] = useState<Position>(PLAYER_START);
  const [playerDirection, setPlayerDirection] = useState<Direction>("right");
  const [ghosts, setGhosts] = useState<Ghost[]>(() => createGhosts(0));
  const [pellets, setPellets] = useState<number[][]>(() => clonePellets());
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);

  const directionRef = useRef<Direction>("right");
  const queuedRef = useRef<Direction>("right");
  const levelRef = useRef(0);

  const activeLevel = LEVELS[level];
  const pelletCount = pellets.reduce(
    (total, row) => total + row.reduce((rowTotal, tile) => rowTotal + tile, 0),
    0,
  );

  const resetActors = useEffectEvent((targetLevel: number, keepPlaying: boolean) => {
    directionRef.current = "right";
    queuedRef.current = "right";
    setPlayer(PLAYER_START);
    setPlayerDirection("right");
    setGhosts(createGhosts(targetLevel));
    setGameState(keepPlaying ? "playing" : "ready");
  });

  const startLevel = useEffectEvent((targetLevel: number) => {
    levelRef.current = targetLevel;
    setLevel(targetLevel);
    setPellets(clonePellets());
    resetActors(targetLevel, true);
  });

  const resetGame = useEffectEvent(() => {
    setScore(0);
    setLives(3);
    levelRef.current = 0;
    setLevel(0);
    setPellets(clonePellets());
    resetActors(0, false);
  });

  const submitDirection = useEffectEvent((direction: Direction) => {
    queuedRef.current = direction;
    if (gameState === "ready") {
      setGameState("playing");
    }
  });

  const advanceTick = useEffectEvent(() => {
    const currentLevel = levelRef.current;
    const levelConfig = LEVELS[currentLevel];

    let nextDirection = directionRef.current;
    const desiredDirection = queuedRef.current;

    if (canMove(player, desiredDirection)) {
      nextDirection = desiredDirection;
    }

    const nextPlayer = canMove(player, nextDirection) ? move(player, nextDirection) : player;

    directionRef.current = nextDirection;
    setPlayerDirection(nextDirection);
    setPlayer(nextPlayer);

    const atePellet = pellets[nextPlayer.row][nextPlayer.col] === 1;
    const nextPellets = pellets.map((row) => [...row]);
    if (atePellet) {
      nextPellets[nextPlayer.row][nextPlayer.col] = 0;
      setPellets(nextPellets);
      setScore((currentScore) => currentScore + 10 * levelConfig.scoreMultiplier);
    }

    const pelletsRemaining = nextPellets.some((row) => row.some((tile) => tile === 1));
    if (!pelletsRemaining) {
      setScore((currentScore) => currentScore + 200 * levelConfig.scoreMultiplier);
      if (currentLevel === LEVELS.length - 1) {
        setGameState("won");
        return;
      }

      setGameState("won");
      window.setTimeout(() => startLevel(currentLevel + 1), 1200);
      return;
    }

    let collided = false;
    const nextGhosts = ghosts.map((ghost) => {
      const direction = chooseGhostDirection(ghost, nextPlayer, levelConfig);
      const movedGhost = canMove({ row: ghost.row, col: ghost.col }, direction)
        ? move({ row: ghost.row, col: ghost.col }, direction)
        : { row: ghost.row, col: ghost.col };

      if (movedGhost.row === nextPlayer.row && movedGhost.col === nextPlayer.col) {
        collided = true;
      }

      return {
        ...ghost,
        row: movedGhost.row,
        col: movedGhost.col,
        direction,
      };
    });

    setGhosts(nextGhosts);

    if (collided) {
      setGameState("paused");
      setLives((currentLives) => {
        const nextLives = currentLives - 1;
        if (nextLives <= 0) {
          setGameState("lost");
          return 0;
        }

        window.setTimeout(() => resetActors(currentLevel, true), 700);
        return nextLives;
      });
    }
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const directionMap: Record<string, Direction | undefined> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
        w: "up",
        a: "left",
        s: "down",
        d: "right",
      };

      const direction = directionMap[event.key];
      if (direction) {
        event.preventDefault();
        submitDirection(direction);
      }

      if (event.key === " ") {
        event.preventDefault();
        setGameState((currentState) =>
          currentState === "playing" ? "paused" : currentState === "paused" ? "playing" : currentState,
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitDirection]);

  useEffect(() => {
    if (gameState !== "playing") {
      return;
    }

    const timer = window.setInterval(() => {
      advanceTick();
    }, activeLevel.tickMs);

    return () => window.clearInterval(timer);
  }, [activeLevel.tickMs, advanceTick, gameState]);

  const primaryAction =
    gameState === "playing"
      ? { label: "Pause", onClick: () => setGameState("paused") }
      : gameState === "paused"
        ? { label: "Resume", onClick: () => setGameState("playing") }
        : gameState === "won" && level < LEVELS.length - 1
          ? { label: "Next Level", onClick: () => startLevel(level + 1) }
          : { label: "Start Game", onClick: () => startLevel(level) };

  return (
    <main className="shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Next.js 16 + React 19</p>
          <h1>Pac-Man Challenge</h1>
          <p className="lede">
            Play with arrow keys on laptop or the touch pad on mobile. Survive 5 levels,
            collect every pellet, and outrun smarter ghosts each round.
          </p>
        </div>

        <div className="stat-grid">
          <article className="stat-card">
            <span>Level</span>
            <strong>{level + 1} / 5</strong>
            <small>{activeLevel.label}</small>
          </article>
          <article className="stat-card">
            <span>Score</span>
            <strong>{score}</strong>
            <small>{pelletCount} pellets left</small>
          </article>
          <article className="stat-card">
            <span>Lives</span>
            <strong>{lives}</strong>
            <small>{gameState.toUpperCase()}</small>
          </article>
        </div>
      </section>

      <section className="game-layout">
        <div className="board-wrap">
          <div className="board" style={{ gridTemplateColumns: `repeat(${BASE_BOARD[0].length}, 1fr)` }}>
            {BASE_BOARD.flatMap((row, rowIndex) =>
              row.map((tile, colIndex) => {
                const playerHere = player.row === rowIndex && player.col === colIndex;
                const ghostHere = ghosts.find((ghost) => ghost.row === rowIndex && ghost.col === colIndex);
                const pelletHere = pellets[rowIndex][colIndex] === 1;

                return (
                  <div
                    key={`${rowIndex}-${colIndex}`}
                    className={["cell", tile === 1 ? "wall" : "path", pelletHere ? "has-pellet" : ""]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {pelletHere && <span className="pellet" />}
                    {playerHere && <span className={`pacman facing-${playerDirection}`} />}
                    {ghostHere && <span className="ghost" style={{ ["--ghost-color" as string]: ghostHere.color }} />}
                  </div>
                );
              }),
            )}
          </div>
        </div>

        <aside className="control-panel">
          <p className="message">{getMessage(gameState, level)}</p>

          <div className="actions">
            <button className="primary" onClick={primaryAction.onClick} type="button">
              {primaryAction.label}
            </button>
            <button className="secondary" onClick={resetGame} type="button">
              Restart
            </button>
          </div>

          <div className="level-list">
            {LEVELS.map((levelItem, index) => (
              <div
                key={levelItem.label}
                className={`level-chip ${index === level ? "active" : ""} ${index < level ? "done" : ""}`}
              >
                <strong>L{index + 1}</strong>
                <span>{levelItem.label}</span>
              </div>
            ))}
          </div>

          <div className="controls">
            <button className="pad up" type="button" aria-label="Move up" onClick={() => submitDirection("up")}>
              U
            </button>
            <button className="pad left" type="button" aria-label="Move left" onClick={() => submitDirection("left")}>
              L
            </button>
            <button className="pad down" type="button" aria-label="Move down" onClick={() => submitDirection("down")}>
              D
            </button>
            <button className="pad right" type="button" aria-label="Move right" onClick={() => submitDirection("right")}>
              R
            </button>
          </div>

          <p className="hint">Laptop: arrow keys or WASD. Mobile: use the touch pad above.</p>
        </aside>
      </section>
    </main>
  );
}
