import { useState, type ReactNode } from 'react';
import { useView } from '../view';
import { BOARD, boardImage } from './data';
import { Hud, MenuPop, PortraitCtx, PortraitHud, hudScale } from './Scene';
import { Sheet } from './TownPlan';
import { ScaleCtx } from './Pix';
import { useMenuVars, usePortraitPhone, useStageScale, useViewport } from './hooks';
import { NATIVE_H, NATIVE_W } from './scale';
import { useMode } from '../ui';

const RECTS = {
  s: { x: 92, y: 32, w: 200, h: 152 },
  m: { x: 50, y: 14, w: 284, h: 198 },
  l: { x: 10, y: 14, w: 364, h: 198 },
  /** Phone on its side: every pixel under the HUD strip. */
  phone: { x: 2, y: 12, w: 380, h: 203 },
};

/**
 * The pre-game and between-week screens (setup, pass-the-device, goal draft, scoreboard, game over, online lobby) on the town board:
 * plum backdrop, the board art dimmed behind, and the existing screen inside a window sheet. Text mode shows the screen bare.
 */
export function Framed({ title, size = 'l', onBack, children }: { title: string; size?: 's' | 'm' | 'l'; onBack?: () => void; children: ReactNode }) {
  const view = useView();
  const mild = useMode() === 'mild';
  const s = useStageScale(view.fill);
  const [menu, setMenu] = useState(false);
  const portrait = usePortraitPhone();
  const vp = useViewport();
  const vars = useMenuVars();
  const back = onBack ? { onClose: onBack, closeRef: 'button:back', closeLabel: 'Back' } : {};
  if (view.text) return <>{children}</>;
  const hud = [{ text: 'HUSTLE TOWN' }];
  if (portrait) {
    // phone held upright: the HUD strip, then the sheet filling the rest of the screen; its content scrolls inside
    return (
      <PortraitCtx.Provider value>
        <div className="boardscreen px framed" data-ref="screen:framed" style={vars}>
          <div className="backdrop pmode" style={{ ['--s' as string]: s, ['--phud-h' as string]: `${BOARD.hud.h * hudScale(hud, vp.w)}px` }}>
            <PortraitHud hud={hud} width={vp.w} onMenu={() => setMenu((m) => !m)} />
            <ScaleCtx.Provider value={s}>
              <Sheet title={title} {...back}>{children}</Sheet>
            </ScaleCtx.Provider>
            {menu && <MenuPop onClose={() => setMenu(false)} items={[]} />}
          </div>
        </div>
      </PortraitCtx.Provider>
    );
  }
  return (
    <ScaleCtx.Provider value={s}>
      <div className="boardscreen px framed" data-ref="screen:framed" style={vars}>
        <div className="backdrop" style={{ ['--s' as string]: s }}>
          <div className="stage dim" data-ref="board:backdrop-art" data-scale={s} style={{ width: NATIVE_W * s, height: NATIVE_H * s, cursor: 'default' }}>
            <img className="art" alt="" draggable={false} src={boardImage(BOARD, mild)} />
            <Hud hud={hud} onMenu={() => setMenu((m) => !m)} />
            <Sheet title={title} rect={s < 2.5 ? RECTS.phone : RECTS[size]} {...back}>{children}</Sheet>
          </div>
          {menu && <MenuPop onClose={() => setMenu(false)} items={[]} />}
        </div>
      </div>
    </ScaleCtx.Provider>
  );
}
