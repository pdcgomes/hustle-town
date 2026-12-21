import { RotateHint } from './RotateHint';
import { useState, type ReactNode } from 'react';
import { useView } from '../view';
import { BOARD, boardImage } from './data';
import { Hud, MenuPop } from './Scene';
import { Sheet } from './TownPlan';
import { ScaleCtx } from './Pix';
import { useStageScale } from './hooks';
import { NATIVE_H, NATIVE_W } from './scale';
import { useMode } from '../ui';

const RECTS = {
  m: { x: 66, y: 24, w: 252, h: 172 },
  l: { x: 10, y: 16, w: 364, h: 190 },
};

/**
 * The pre-game and between-week screens (setup, pass-the-device, goal draft, scoreboard, game over, online lobby) on the town board:
 * plum backdrop, the board art dimmed behind, and the existing screen inside a window sheet. Text mode shows the screen bare.
 */
export function Framed({ title, size = 'l', children }: { title: string; size?: 'm' | 'l'; children: ReactNode }) {
  const view = useView();
  const mild = useMode() === 'mild';
  const s = useStageScale(view.fill);
  const [menu, setMenu] = useState(false);
  if (view.text) return <>{children}</>;
  return (
    <ScaleCtx.Provider value={s}>
      <div className="boardscreen framed" data-ref="screen:framed">
        <div className="backdrop" style={{ ['--s' as string]: s }}>
          <div className="stage dim" data-ref="board:backdrop-art" data-scale={s} style={{ width: NATIVE_W * s, height: NATIVE_H * s, cursor: 'default' }}>
            <img className="art" alt="" draggable={false} src={boardImage(BOARD, mild)} />
            <Hud hud={title === 'HUSTLE TOWN' ? [] : [{ text: 'HUSTLE TOWN' }]} onMenu={() => setMenu((m) => !m)} />
            <Sheet title={title} rect={s < 2.5 ? RECTS.l : RECTS[size]}>{children}</Sheet>
          </div>
          {menu && <MenuPop onClose={() => setMenu(false)} items={[]} />}
          <RotateHint />
        </div>
      </div>
    </ScaleCtx.Provider>
  );
}
