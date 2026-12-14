import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Modal } from '../components/Modal';
import {
  CropIcon,
  EraserIcon,
  UndoIcon,
} from '../components/Icons';
import { getImportedCard } from '../core/db';
import { updateImportedCardLineArt } from '../core/cardLibrary';
import type { CardTemplate } from '../core/types';

const WIDTH = 1800;
const HEIGHT = 2400;
const MIN_CROP = 24;
const MAX_HISTORY = 6;

interface Props {
  open: boolean;
  card: CardTemplate | null;
  onClose: () => void;
  onSaved: (card: CardTemplate) => void;
}

type Tool = 'crop' | 'erase';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Drag =
  | { kind: 'crop'; startX: number; startY: number }
  | { kind: 'erase'; lastX: number; lastY: number };

function hasInk(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 12) return true;
  }
  return false;
}

function decodeImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('线稿加载失败'));
    image.src = source;
  });
}

export function EditCardModal({ open, card, onClose, onSaved }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<string[]>([]);
  const originalRef = useRef<string | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const loadSeq = useRef(0);

  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tool, setTool] = useState<Tool>('crop');
  const [brushSize, setBrushSize] = useState(48);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [historyCount, setHistoryCount] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !card) return;
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    setReady(false);
    setBusy(true);
    setTool('crop');
    setSelection(null);
    setHistoryCount(0);
    setDirty(false);
    setSaving(false);
    setError('');
    historyRef.current = [];
    originalRef.current = null;

    void (async () => {
      try {
        const source = card.lineArt ?? (await getImportedCard(card.id))?.lineArt;
        if (!source) throw new Error('找不到这张画卡的线稿');
        const image = await decodeImage(source);
        if (loadSeq.current !== seq) return;
        const canvas = canvasRef.current;
        if (!canvas) throw new Error('编辑器还没准备好');
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('当前浏览器不支持 Canvas');
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
        originalRef.current = source;
        setReady(true);
      } catch (reason) {
        if (loadSeq.current === seq) {
          setError(reason instanceof Error ? reason.message : '线稿加载失败');
        }
      } finally {
        if (loadSeq.current === seq) setBusy(false);
      }
    })();

    return () => {
      loadSeq.current += 1;
    };
  }, [open, card]);

  useEffect(() => {
    if (tool !== 'erase' || !ready) hideCursor();
  }, [tool, ready]);

  const hideCursor = useCallback(() => {
    if (cursorRef.current) cursorRef.current.dataset.visible = 'false';
  }, []);

  const updateCursor = useCallback(
    (clientX: number, clientY: number) => {
      const cursor = cursorRef.current;
      const canvas = canvasRef.current;
      const preview = previewRef.current;
      if (!cursor || !canvas || !preview) return;
      if (tool !== 'erase' || !ready) {
        cursor.dataset.visible = 'false';
        return;
      }
      const canvasRect = canvas.getBoundingClientRect();
      const previewRect = preview.getBoundingClientRect();
      const diameter = Math.max(8, brushSize * (canvasRect.width / WIDTH));
      cursor.style.width = `${diameter}px`;
      cursor.style.height = `${diameter}px`;
      cursor.style.left = `${clientX - previewRect.left}px`;
      cursor.style.top = `${clientY - previewRect.top}px`;
      cursor.dataset.visible = 'true';
    },
    [brushSize, ready, tool],
  );

  const toCanvasPoint = (event: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(WIDTH, ((event.clientX - rect.left) / rect.width) * WIDTH)),
      y: Math.max(0, Math.min(HEIGHT, ((event.clientY - rect.top) / rect.height) * HEIGHT)),
    };
  };

  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const snapshot = canvas.toDataURL('image/png');
      historyRef.current.push(snapshot);
      if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
      setHistoryCount(historyRef.current.length);
    } catch {
      // 忽略编码失败，不影响继续编辑
    }
  }, []);

  const restoreSnapshot = async (snapshot: string) => {
    const image = await decodeImage(snapshot);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
    ctx.restore();
  };

  const undo = async () => {
    if (busy || saving || historyRef.current.length === 0) return;
    const snapshot = historyRef.current.pop();
    if (!snapshot) return;
    setHistoryCount(historyRef.current.length);
    setBusy(true);
    setError('');
    try {
      await restoreSnapshot(snapshot);
      setSelection(null);
      setDirty(true);
    } catch {
      setError('撤销失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (busy || saving || !originalRef.current) return;
    pushHistory();
    setBusy(true);
    setError('');
    try {
      await restoreSnapshot(originalRef.current);
      setSelection(null);
      setDirty(true);
    } catch {
      setError('还原失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  const applyCrop = () => {
    if (
      busy ||
      saving ||
      !selection ||
      selection.w < MIN_CROP ||
      selection.h < MIN_CROP
    ) {
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    pushHistory();
    const temporary = document.createElement('canvas');
    temporary.width = WIDTH;
    temporary.height = HEIGHT;
    const tempCtx = temporary.getContext('2d');
    if (!tempCtx) return;

    const scale = Math.min(WIDTH / selection.w, HEIGHT / selection.h);
    const drawWidth = selection.w * scale;
    const drawHeight = selection.h * scale;
    const dx = (WIDTH - drawWidth) / 2;
    const dy = (HEIGHT - drawHeight) / 2;
    tempCtx.drawImage(
      canvas,
      selection.x,
      selection.y,
      selection.w,
      selection.h,
      dx,
      dy,
      drawWidth,
      drawHeight,
    );

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(temporary, 0, 0);
    ctx.restore();
    setSelection(null);
    setDirty(true);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!ready || busy || saving) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toCanvasPoint(event);

    if (tool === 'crop') {
      dragRef.current = { kind: 'crop', startX: point.x, startY: point.y };
      setSelection({ x: point.x, y: point.y, w: 0, h: 0 });
      hideCursor();
      return;
    }

    pushHistory();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    dragRef.current = { kind: 'erase', lastX: point.x, lastY: point.y };
    setDirty(true);
    updateCursor(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursor(event.clientX, event.clientY);
    const drag = dragRef.current;
    if (!drag) return;
    const point = toCanvasPoint(event);

    if (drag.kind === 'crop') {
      const x = Math.min(drag.startX, point.x);
      const y = Math.min(drag.startY, point.y);
      const w = Math.abs(point.x - drag.startX);
      const h = Math.abs(point.y - drag.startY);
      setSelection({ x, y, w, h });
      return;
    }

    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(drag.lastX, drag.lastY);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    ctx.restore();
    dragRef.current = { kind: 'erase', lastX: point.x, lastY: point.y };
  };

  const finishPointer = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!drag) return;
    if (drag.kind === 'crop') {
      setSelection((current) =>
        current && current.w >= MIN_CROP && current.h >= MIN_CROP ? current : null,
      );
    }
  };

  const handleSave = async () => {
    if (!card || !ready || busy || saving) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!hasInk(canvas)) {
      setError('线稿已经被全部擦掉了，先撤销或还原再保存');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const updated = await updateImportedCardLineArt(card.id, dataUrl);
      onSaved(updated);
      onClose();
    } catch {
      setError('线稿保存失败，请重试');
      setSaving(false);
    }
  };

  const close = () => {
    if (saving) return;
    if (dirty && !window.confirm('放弃未保存的线稿修改？')) return;
    onClose();
  };

  if (!card) return null;

  const selectionStyle = selection
    ? {
        left: `${(selection.x / WIDTH) * 100}%`,
        top: `${(selection.y / HEIGHT) * 100}%`,
        width: `${(selection.w / WIDTH) * 100}%`,
        height: `${(selection.h / HEIGHT) * 100}%`,
      }
    : undefined;
  const selectionValid =
    !!selection && selection.w >= MIN_CROP && selection.h >= MIN_CROP;

  return (
    <Modal
      open={open}
      title="编辑画卡"
      subtitle={`${card.title} · 修改的是线稿本身`}
      onClose={close}
      wide
      footer={
        <>
          <button type="button" className="button ghost" onClick={close} disabled={saving}>
            取消
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => void handleSave()}
            disabled={!ready || !dirty || busy || saving}
          >
            {saving ? '保存中…' : '保存线稿'}
          </button>
        </>
      }
    >
      <div className="edit-layout">
        <div className="edit-visual">
          <div
            className="edit-preview"
            ref={previewRef}
            style={{ background: card.paperColor }}
          >
            <canvas
              ref={canvasRef}
              className="edit-canvas"
              width={WIDTH}
              height={HEIGHT}
              data-tool={tool}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointer}
              onPointerCancel={finishPointer}
              onPointerLeave={hideCursor}
              onPointerEnter={(event) => updateCursor(event.clientX, event.clientY)}
              aria-label="画卡线稿编辑区域"
            />
            {selectionStyle && <div className="edit-crop-box" style={selectionStyle} />}
            <div ref={cursorRef} className="edit-cursor" aria-hidden="true" />
            {!ready && (
              <div className="edit-loading" role="status">
                <span className="spinner" aria-hidden="true" />
                {error || '正在准备线稿…'}
              </div>
            )}
          </div>
          <p className="edit-preview-note">
            预览里是当前线稿。裁切或擦线只会改动线稿，不会动已经涂上的颜色。
          </p>
        </div>

        <div className="edit-controls">
          <div className="segmented" role="group" aria-label="线稿编辑工具">
            <button
              type="button"
              className={tool === 'crop' ? 'active' : ''}
              onClick={() => {
                setTool('crop');
                hideCursor();
              }}
              aria-pressed={tool === 'crop'}
            >
              <CropIcon size={16} />
              裁切
            </button>
            <button
              type="button"
              className={tool === 'erase' ? 'active' : ''}
              onClick={() => setTool('erase')}
              aria-pressed={tool === 'erase'}
            >
              <EraserIcon size={16} />
              擦线
            </button>
          </div>

          {tool === 'crop' ? (
            <div className="edit-group">
              <p className="edit-hint">
                在画面上拖出一个矩形，只保留框里的内容。去掉外圈黑边通常用这个方式：沿边框内侧框选，再应用裁切。
              </p>
              <div className="edit-actions">
                <button
                  type="button"
                  className="button primary"
                  onClick={applyCrop}
                  disabled={!selectionValid || busy || saving}
                >
                  应用裁切
                </button>
                <button
                  type="button"
                  className="button ghost"
                  onClick={() => setSelection(null)}
                  disabled={!selection || busy || saving}
                >
                  清除选区
                </button>
              </div>
            </div>
          ) : (
            <div className="edit-group">
              <p className="edit-hint">
                按住拖动，直接擦掉线稿。适合去掉局部黑边或不需要的线条；擦完可以撤销。
              </p>
              <label className="edit-size">
                <span>擦线大小</span>
                <input
                  type="range"
                  min={8}
                  max={200}
                  step={2}
                  value={brushSize}
                  onChange={(event) => setBrushSize(Number(event.target.value))}
                  aria-label="擦线笔刷大小"
                />
                <b>{brushSize}</b>
              </label>
            </div>
          )}

          <div className="edit-history">
            <button
              type="button"
              className="button ghost"
              onClick={() => void undo()}
              disabled={historyCount === 0 || busy || saving}
            >
              <UndoIcon size={16} />
              撤销
            </button>
            <button
              type="button"
              className="button ghost"
              onClick={() => void reset()}
              disabled={!originalRef.current || busy || saving}
            >
              还原原稿
            </button>
          </div>

          <p className="form-hint">
            保存后会更新画卡线稿与填色边界。已有涂色会保留，并叠加在新线稿下；旧版本的缩略图不会自动重绘。
          </p>

          {error && <p className="import-error">{error}</p>}
        </div>
      </div>
    </Modal>
  );
}
