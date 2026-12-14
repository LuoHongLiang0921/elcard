import { mixColors, PRESET_COLORS } from '../core/color';
import type { EditorTool, PaletteState } from '../core/types';
import { BrushIcon, BucketIcon, EraserIcon, PlusIcon } from '../components/Icons';

interface Props {
  palette: PaletteState;
  onChange: (patch: Partial<PaletteState>) => void;
  tool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  size: number;
  onSizeChange: (size: number) => void;
  notify: (message: string) => void;
}

const SLOT_COUNT = 8;

export function Palette({
  palette,
  onChange,
  tool,
  onToolChange,
  size,
  onSizeChange,
  notify,
}: Props) {
  const mixed = mixColors(palette.mixA, palette.mixB, palette.mixRatio);
  const slots = Array.from({ length: SLOT_COUNT }, (_, index) => palette.customColors[index] ?? null);

  const pickColor = (color: string) => {
    onChange({ brushColor: color });
  };

  const saveToSlot = (color: string) => {
    if (palette.customColors.includes(color)) {
      notify('这个颜色已经在色格里了');
      return;
    }
    if (palette.customColors.length >= SLOT_COUNT) {
      notify('色格已满，先移除一个颜色');
      return;
    }
    onChange({ customColors: [...palette.customColors, color] });
  };

  const removeSlot = (index: number) => {
    onChange({ customColors: palette.customColors.filter((_, i) => i !== index) });
  };

  return (
    <aside className="palette-panel" aria-label="调色盘">
      <div className="panel-heading">
        <h2>调色盘</h2>
        <span className="panel-sub">点一下色块，画笔就蘸上了</span>
      </div>

      <div className="tool-block">
        <div className="tool-switch" role="group" aria-label="绘制工具">
          <button
            type="button"
            className={tool === 'brush' ? 'tool-button active' : 'tool-button'}
            onClick={() => onToolChange('brush')}
            aria-pressed={tool === 'brush'}
            title="画笔（B）"
          >
            <BrushIcon size={17} />
            画笔
          </button>
          <button
            type="button"
            className={tool === 'eraser' ? 'tool-button active' : 'tool-button'}
            onClick={() => onToolChange('eraser')}
            aria-pressed={tool === 'eraser'}
            title="橡皮（E）"
          >
            <EraserIcon size={17} />
            橡皮
          </button>
          <button
            type="button"
            className={tool === 'fill' ? 'tool-button active' : 'tool-button'}
            onClick={() => onToolChange('fill')}
            aria-pressed={tool === 'fill'}
            title="块涂：点一下，填满整块封闭区域（F）"
          >
            <BucketIcon size={17} />
            块涂
          </button>
        </div>

        {tool === 'fill' && (
          <p className="tool-hint">点画卡上的封闭区域，用当前颜色整块填满。</p>
        )}

        <div className="current-brush">
          <span className="current-dot" style={{ background: palette.brushColor }} />
          <div>
            <span className="current-label">当前颜色</span>
            <code>{palette.brushColor.toUpperCase()}</code>
          </div>
          <span className="current-size">{tool === 'fill' ? '整块' : `${size}px`}</span>
        </div>

        {tool !== 'fill' && (
          <label className="size-control">
            <span>笔刷大小</span>
            <input
              type="range"
              min={2}
              max={64}
              step={1}
              value={size}
              onChange={(event) => onSizeChange(Number(event.target.value))}
              aria-label="笔刷大小"
            />
          </label>
        )}
      </div>

      <section className="palette-section">
        <h3>预设色</h3>
        <div className="swatch-grid">
          {PRESET_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={
                color.toLowerCase() === palette.brushColor.toLowerCase()
                  ? 'swatch active'
                  : 'swatch'
              }
              style={{ background: color }}
              onClick={() => pickColor(color)}
              aria-label={`使用颜色 ${color}`}
              title={color}
            />
          ))}
        </div>
      </section>

      <section className="palette-section">
        <div className="section-title-row">
          <h3>调色台</h3>
          <span className="tiny-note">两色相调</span>
        </div>

        <div className="mixer">
          <label className="mix-color" style={{ background: palette.mixA }}>
            <span>A</span>
            <input
              type="color"
              value={palette.mixA}
              onChange={(event) => onChange({ mixA: event.target.value })}
              aria-label="混合颜色 A"
            />
          </label>

          <span className="mix-plus" aria-hidden="true">
            +
          </span>

          <label className="mix-color" style={{ background: palette.mixB }}>
            <span>B</span>
            <input
              type="color"
              value={palette.mixB}
              onChange={(event) => onChange({ mixB: event.target.value })}
              aria-label="混合颜色 B"
            />
          </label>

          <div className="mix-result-wrap">
            <span className="mix-result" style={{ background: mixed }} aria-hidden="true" />
            <code>{mixed.toUpperCase()}</code>
          </div>
        </div>

        <label className="ratio-control">
          <span>A</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(palette.mixRatio * 100)}
            onChange={(event) => onChange({ mixRatio: Number(event.target.value) / 100 })}
            aria-label="混合比例"
          />
          <span>B</span>
          <b>{Math.round(palette.mixRatio * 100)}%</b>
        </label>

        <div className="mix-actions">
          <button type="button" className="button soft" onClick={() => pickColor(mixed)}>
            蘸取混合色
          </button>
          <button type="button" className="button ghost" onClick={() => saveToSlot(mixed)}>
            存入色格
          </button>
        </div>
      </section>

      <section className="palette-section">
        <div className="section-title-row">
          <h3>我的颜色</h3>
          <span className="tiny-note">
            {palette.customColors.length}/{SLOT_COUNT}
          </span>
        </div>
        <div className="custom-grid">
          {slots.map((color, index) => (
            <div className="custom-slot" key={index}>
              {color ? (
                <>
                  <button
                    type="button"
                    className="custom-color"
                    style={{ background: color }}
                    onClick={() => pickColor(color)}
                    aria-label={`使用保存的颜色 ${color}`}
                    title={color}
                  />
                  <button
                    type="button"
                    className="slot-remove"
                    onClick={() => removeSlot(index)}
                    aria-label="移除这个颜色"
                  >
                    ×
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="custom-empty"
                  onClick={() => saveToSlot(palette.brushColor)}
                  aria-label="把当前颜色存入色格"
                  title="把当前颜色存入色格"
                >
                  <PlusIcon size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
        <p className="palette-hint">想留住调出来的颜色，就点空色格存起来。</p>
      </section>
    </aside>
  );
}
