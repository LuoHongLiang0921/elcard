import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  type BrushSettings,
  type CardTemplate,
  type EditorTool,
  type FillAction,
  type Stroke,
} from '../core/types';
import { PaintEngine } from '../core/engine';
import { GripIcon, HomeIcon, MinusIcon, MoveIcon, PlusIcon } from '../components/Icons';

interface Props {
  card: CardTemplate;
  brush: BrushSettings;
  tool: EditorTool;
  onEngineReady: (engine: PaintEngine) => void;
  onStrokeEnd: (stroke: Stroke) => void;
  onFillAction: (action: FillAction | null) => void;
  onCancelStroke: () => void;
}

interface Point {
  x: number;
  y: number;
}

interface BarDrag {
  pointerId: number;
  offsetX: number;
  offsetY: number;
}

type Interaction =
  | { kind: 'draw'; pointerId: number }
  | {
      kind: 'pan';
      pointerId: number;
      startX: number;
      startY: number;
      panX: number;
      panY: number;
    }
  | {
      kind: 'gesture';
      ids: [number, number];
      startZoom: number;
      startPan: Point;
      startDist: number;
      baseX: number;
      baseY: number;
    };

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 1.25;
const FILL_TAP_TOLERANCE = 6;
const BAR_MARGIN = 8;
const BAR_STORAGE_KEY = 'elcard.zoom-bar.v1';

export function CanvasStage({
  card,
  brush,
  tool,
  onEngineReady,
  onStrokeEnd,
  onFillAction,
  onCancelStroke,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const paintRef = useRef<HTMLCanvasElement>(null);
  const lineartRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<PaintEngine | null>(null);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [handMode, setHandMode] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [barPos, setBarPos] = useState<Point | null>(null);
  const [barDragging, setBarDragging] = useState(false);

  const zoomRef = useRef(1);
  const panRef = useRef<Point>({ x: 0, y: 0 });
  const brushRef = useRef(brush);
  const toolRef = useRef(tool);
  const panModeRef = useRef(false);
  const pointersRef = useRef(new Map<number, Point>());
  const interactionRef = useRef<Interaction | null>(null);
  const fillStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
  } | null>(null);
  const zoomBarRef = useRef<HTMLDivElement>(null);
  const barPosRef = useRef<Point | null>(null);
  const barDragRef = useRef<BarDrag | null>(null);
  const restoredBarRef = useRef(false);

  const panMode = handMode || spaceHeld;
  panModeRef.current = panMode;
  brushRef.current = brush;
  toolRef.current = tool;

  const hideCursor = useCallback(() => {
    if (cursorRef.current) cursorRef.current.dataset.visible = 'false';
  }, []);

  const clampBarPosition = useCallback((x: number, y: number): Point => {
    const stage = stageRef.current;
    const bar = zoomBarRef.current;
    if (!stage || !bar) return { x, y };
    const maxX = Math.max(BAR_MARGIN, stage.clientWidth - bar.offsetWidth - BAR_MARGIN);
    const maxY = Math.max(BAR_MARGIN, stage.clientHeight - bar.offsetHeight - BAR_MARGIN);
    return {
      x: Math.min(maxX, Math.max(BAR_MARGIN, x)),
      y: Math.min(maxY, Math.max(BAR_MARGIN, y)),
    };
  }, []);

  const applyBarPosition = useCallback((position: Point) => {
    barPosRef.current = position;
    setBarPos(position);
  }, []);

  const getCurrentBarPosition = useCallback((): Point => {
    if (barPosRef.current) return barPosRef.current;
    const stage = stageRef.current;
    const bar = zoomBarRef.current;
    if (!stage || !bar) return { x: BAR_MARGIN, y: BAR_MARGIN };
    const stageRect = stage.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    return clampBarPosition(barRect.left - stageRect.left, barRect.top - stageRect.top);
  }, [clampBarPosition]);

  const persistBarPosition = useCallback((position: Point) => {
    const stage = stageRef.current;
    const bar = zoomBarRef.current;
    if (!stage || !bar) return;
    const usableX = Math.max(1, stage.clientWidth - bar.offsetWidth - BAR_MARGIN * 2);
    const usableY = Math.max(1, stage.clientHeight - bar.offsetHeight - BAR_MARGIN * 2);
    const rx = Math.min(1, Math.max(0, (position.x - BAR_MARGIN) / usableX));
    const ry = Math.min(1, Math.max(0, (position.y - BAR_MARGIN) / usableY));
    try {
      localStorage.setItem(BAR_STORAGE_KEY, JSON.stringify({ rx, ry }));
    } catch {
      // 存不了位置也不影响拖动
    }
  }, []);

  const resetBarPosition = useCallback(() => {
    barDragRef.current = null;
    barPosRef.current = null;
    setBarPos(null);
    setBarDragging(false);
    try {
      localStorage.removeItem(BAR_STORAGE_KEY);
    } catch {
      // 忽略
    }
  }, []);

  const handleBarPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const stage = stageRef.current;
    const bar = zoomBarRef.current;
    if (!stage || !bar) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    const stageRect = stage.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const current = clampBarPosition(barRect.left - stageRect.left, barRect.top - stageRect.top);
    applyBarPosition(current);
    barDragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - (stageRect.left + current.x),
      offsetY: event.clientY - (stageRect.top + current.y),
    };
    setBarDragging(true);
    hideCursor();
  };

  const handleBarPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = barDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const stage = stageRef.current;
    if (!stage) return;
    event.preventDefault();
    const stageRect = stage.getBoundingClientRect();
    const next = clampBarPosition(
      event.clientX - stageRect.left - drag.offsetX,
      event.clientY - stageRect.top - drag.offsetY,
    );
    applyBarPosition(next);
  };

  const handleBarPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = barDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    barDragRef.current = null;
    setBarDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (barPosRef.current) persistBarPosition(barPosRef.current);
  };

  const handleGripKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 32 : 12;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;
    event.preventDefault();
    const current = getCurrentBarPosition();
    const next = clampBarPosition(current.x + dx, current.y + dy);
    applyBarPosition(next);
    persistBarPosition(next);
  };

  useEffect(() => {
    if (restoredBarRef.current) return;
    const stage = stageRef.current;
    const bar = zoomBarRef.current;
    if (!stage || !bar || stage.clientWidth === 0) return;
    restoredBarRef.current = true;
    try {
      const raw = localStorage.getItem(BAR_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { rx?: number; ry?: number };
      if (typeof parsed.rx !== 'number' || typeof parsed.ry !== 'number') return;
      const usableX = Math.max(0, stage.clientWidth - bar.offsetWidth - BAR_MARGIN * 2);
      const usableY = Math.max(0, stage.clientHeight - bar.offsetHeight - BAR_MARGIN * 2);
      const x = BAR_MARGIN + Math.min(1, Math.max(0, parsed.rx)) * usableX;
      const y = BAR_MARGIN + Math.min(1, Math.max(0, parsed.ry)) * usableY;
      applyBarPosition(clampBarPosition(x, y));
    } catch {
      // 位置数据损坏时忽略
    }
  }, [size.width, size.height, applyBarPosition, clampBarPosition]);

  useEffect(() => {
    const current = barPosRef.current;
    if (!current) return;
    const next = clampBarPosition(current.x, current.y);
    if (next.x !== current.x || next.y !== current.y) {
      applyBarPosition(next);
    }
  }, [size.width, size.height, applyBarPosition, clampBarPosition]);

  const clampPan = useCallback((nextZoom: number, nextPan: Point): Point => {
    const stage = stageRef.current;
    const paper = paperRef.current;
    if (!stage || !paper) return nextPan;
    const maxX = Math.max(0, (paper.offsetWidth * nextZoom - stage.clientWidth) / 2);
    const maxY = Math.max(0, (paper.offsetHeight * nextZoom - stage.clientHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextPan.x)),
      y: Math.max(-maxY, Math.min(maxY, nextPan.y)),
    };
  }, []);

  const applyView = useCallback(
    (nextZoom: number, nextPan: Point) => {
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
      const p = z <= 1 ? { x: 0, y: 0 } : clampPan(z, nextPan);
      zoomRef.current = z;
      panRef.current = p;
      setZoom(z);
      setPan(p);
      hideCursor();
    },
    [clampPan, hideCursor],
  );

  const zoomAt = useCallback(
    (targetZoom: number, clientX: number, clientY: number) => {
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
      if (Math.abs(z - zoomRef.current) < 0.001) return;
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const mx = clientX - centerX;
      const my = clientY - centerY;
      const dx = (mx - panRef.current.x) / zoomRef.current;
      const dy = (my - panRef.current.y) / zoomRef.current;
      const nextPan = z <= 1 ? { x: 0, y: 0 } : { x: mx - dx * z, y: my - dy * z };
      applyView(z, nextPan);
    },
    [applyView],
  );

  const resetView = useCallback(() => {
    applyView(1, { x: 0, y: 0 });
  }, [applyView]);

  const zoomBy = useCallback(
    (factor: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      zoomAt(zoomRef.current * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [zoomAt],
  );

  const updateCursor = useCallback(
    (clientX: number, clientY: number) => {
      const cursor = cursorRef.current;
      const stage = stageRef.current;
      const paper = paperRef.current;
      if (!cursor || !stage || !paper) return;
      if (
        panModeRef.current ||
        toolRef.current === 'fill' ||
        interactionRef.current?.kind === 'gesture'
      ) {
        cursor.dataset.visible = 'false';
        return;
      }
      const stageRect = stage.getBoundingClientRect();
      const paperRect = paper.getBoundingClientRect();
      const diameter = Math.max(
        8,
        brushRef.current.size * (paperRect.width / CARD_WIDTH),
      );
      cursor.style.width = `${diameter}px`;
      cursor.style.height = `${diameter}px`;
      cursor.style.left = `${clientX - stageRect.left}px`;
      cursor.style.top = `${clientY - stageRect.top}px`;
      cursor.dataset.eraser = brushRef.current.tool === 'eraser' ? 'true' : 'false';
      cursor.dataset.visible = 'true';
    },
    [],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const rect = stage.getBoundingClientRect();
      const padding = window.innerWidth < 720 ? 14 : 28;
      const availableWidth = Math.max(140, rect.width - padding * 2);
      const availableHeight = Math.max(180, rect.height - padding * 2);
      const width = Math.min(availableWidth, availableHeight * 0.75);
      setSize({ width, height: width / 0.75 });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener('orientationchange', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', measure);
    };
  }, []);

  useEffect(() => {
    const paint = paintRef.current;
    const lineart = lineartRef.current;
    if (!paint || !lineart) return;

    const engine = new PaintEngine(paint, lineart, card);
    engineRef.current = engine;
    engine.setBrush(brushRef.current);
    onEngineReady(engine);

    return () => {
      engineRef.current = null;
    };
    // 引擎只在画卡变化时重建
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card]);

  useEffect(() => {
    engineRef.current?.setBrush(brush);
    const cursor = cursorRef.current;
    const paper = paperRef.current;
    if (!cursor || !paper) return;
    const diameter = Math.max(8, brush.size * (paper.getBoundingClientRect().width / CARD_WIDTH));
    cursor.style.width = `${diameter}px`;
    cursor.style.height = `${diameter}px`;
    cursor.dataset.eraser = brush.tool === 'eraser' ? 'true' : 'false';
  }, [brush, zoom, size.width]);

  useEffect(() => {
    if (tool === 'fill' || panMode) hideCursor();
  }, [tool, panMode, hideCursor]);

  useEffect(() => {
    if (size.width === 0) return;
    if (zoomRef.current <= 1) {
      applyView(1, { x: 0, y: 0 });
    } else {
      applyView(zoomRef.current, panRef.current);
    }
  }, [size.width, size.height, applyView]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (interactionRef.current?.kind === 'draw') return;
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015));
      zoomAt(zoomRef.current * factor, event.clientX, event.clientY);
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      return (
        !!element &&
        (element.tagName === 'INPUT' ||
          element.tagName === 'TEXTAREA' ||
          element.tagName === 'SELECT' ||
          element.isContentEditable)
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditable(event.target)) return;
      if (document.querySelector('.modal-backdrop')) return;
      if (event.code === 'Space') {
        // 只有指针停留在画布区域时才进入“空格拖动”，
        // 这样不会影响按钮/色块的正常空格激活。
        if (!stageRef.current?.matches(':hover')) return;
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      if (!event.metaKey && !event.ctrlKey && event.key.toLowerCase() === 'h') {
        setHandMode((value) => !value);
      }
      if (event.key === '0') {
        resetView();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [resetView]);

  const toLocal = useCallback((event: { clientX: number; clientY: number }) => {
    const canvas = paintRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CARD_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CARD_HEIGHT,
    };
  }, []);

  const beginGesture = useCallback(() => {
    const entries = [...pointersRef.current.entries()];
    if (entries.length < 2) return;
    const [idA, a] = entries[0];
    const [idB, b] = entries[1];
    const stage = stageRef.current;
    if (!stage) return;

    const rect = stage.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

    interactionRef.current = {
      kind: 'gesture',
      ids: [idA, idB],
      startZoom: zoomRef.current,
      startPan: { ...panRef.current },
      startDist: distance,
      baseX: (midX - centerX - panRef.current.x) / zoomRef.current,
      baseY: (midY - centerY - panRef.current.y) / zoomRef.current,
    };
    setIsPanning(false);
    hideCursor();
  }, [hideCursor]);

  const updateGesture = useCallback(() => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.kind !== 'gesture') return;
    const a = pointersRef.current.get(interaction.ids[0]);
    const b = pointersRef.current.get(interaction.ids[1]);
    const stage = stageRef.current;
    if (!a || !b || !stage) return;

    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const rect = stage.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const z = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, interaction.startZoom * (distance / interaction.startDist)),
    );

    if (z <= 1) {
      applyView(z, { x: 0, y: 0 });
      return;
    }

    applyView(z, {
      x: midX - centerX - interaction.baseX * z,
      y: midY - centerY - interaction.baseY * z,
    });
  }, [applyView]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    const engine = engineRef.current;
    if (!engine) return;
    event.preventDefault();

    const isTouch = event.pointerType === 'touch';
    if (isTouch && pointersRef.current.size >= 2) {
      return;
    }

    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);

    if (isTouch && pointersRef.current.size >= 2) {
      if (interactionRef.current?.kind === 'draw') {
        engine.cancel();
        onCancelStroke();
      }
      interactionRef.current = null;
      fillStartRef.current = null;
      setIsPanning(false);
      beginGesture();
      return;
    }

    if (!isTouch) updateCursor(event.clientX, event.clientY);

    const usePan =
      panModeRef.current || (event.pointerType === 'mouse' && event.button === 1);
    if (usePan) {
      interactionRef.current = {
        kind: 'pan',
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        panX: panRef.current.x,
        panY: panRef.current.y,
      };
      setIsPanning(true);
      hideCursor();
      return;
    }

    if (toolRef.current === 'fill') {
      fillStartRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
      };
      return;
    }

    const local = toLocal(event);
    engine.begin(local.x, local.y, event.pressure);
    interactionRef.current = { kind: 'draw', pointerId: event.pointerId };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    const interaction = interactionRef.current;
    if (interaction?.kind === 'gesture') {
      updateGesture();
      return;
    }

    if (interaction?.kind === 'draw' && interaction.pointerId === event.pointerId) {
      const engine = engineRef.current;
      if (!engine) return;
      const native = event.nativeEvent;
      const events =
        typeof native.getCoalescedEvents === 'function'
          ? native.getCoalescedEvents()
          : [native];
      for (const rawEvent of events) {
        const point = toLocal(rawEvent);
        engine.extend(point.x, point.y, rawEvent.pressure);
      }
      if (event.pointerType !== 'touch') updateCursor(event.clientX, event.clientY);
      return;
    }

    if (interaction?.kind === 'pan' && interaction.pointerId === event.pointerId) {
      applyView(zoomRef.current, {
        x: interaction.panX + (event.clientX - interaction.startX),
        y: interaction.panY + (event.clientY - interaction.startY),
      });
      return;
    }

    const fillStart = fillStartRef.current;
    if (fillStart && fillStart.pointerId === event.pointerId) {
      if (
        Math.hypot(event.clientX - fillStart.startX, event.clientY - fillStart.startY) >
        FILL_TAP_TOLERANCE
      ) {
        fillStartRef.current = null;
      }
      return;
    }

    if (event.pointerType !== 'touch') updateCursor(event.clientX, event.clientY);
  };

  const finishPointer = (
    event: ReactPointerEvent<HTMLCanvasElement>,
    cancelled: boolean,
  ) => {
    const id = event.pointerId;
    const engine = engineRef.current;
    const interaction = interactionRef.current;
    const fillStart = fillStartRef.current;

    pointersRef.current.delete(id);

    if (fillStart && fillStart.pointerId === id) {
      fillStartRef.current = null;
      if (!cancelled && engine) {
        const local = toLocal(event);
        const action = engine.fill(local.x, local.y, brushRef.current.color);
        onFillAction(action);
      }
      hideCursor();
      return;
    }

    if (interaction?.kind === 'draw' && interaction.pointerId === id) {
      interactionRef.current = null;
      if (cancelled) {
        engine?.cancel();
        onCancelStroke();
      } else {
        const stroke = engine?.end() ?? null;
        if (stroke) onStrokeEnd(stroke);
      }
      hideCursor();
      return;
    }

    if (interaction?.kind === 'pan' && interaction.pointerId === id) {
      interactionRef.current = null;
      setIsPanning(false);
      return;
    }

    if (
      interaction?.kind === 'gesture' &&
      (interaction.ids[0] === id || interaction.ids[1] === id)
    ) {
      interactionRef.current = null;
      setIsPanning(false);
      return;
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    finishPointer(event, false);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    finishPointer(event, true);
  };

  const handleLostCapture = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (
      interactionRef.current?.kind === 'draw' &&
      interactionRef.current.pointerId === event.pointerId
    ) {
      finishPointer(event, true);
    }
  };

  const handlePointerLeave = () => {
    hideCursor();
  };

  return (
    <div className="stage" ref={stageRef}>
      <div
        className="paper"
        ref={paperRef}
        style={{
          width: size.width || undefined,
          height: size.height || undefined,
          background: card.paperColor,
          visibility: size.width ? 'visible' : 'hidden',
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        <canvas
          ref={paintRef}
          className="layer paint-layer"
          data-tool={tool}
          data-pan={panMode ? 'true' : 'false'}
          data-panning={isPanning ? 'true' : 'false'}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handleLostCapture}
          onPointerLeave={handlePointerLeave}
          onPointerEnter={(event) => {
            if (event.pointerType !== 'touch') updateCursor(event.clientX, event.clientY);
          }}
          aria-label={`${card.title} 画卡绘制区域`}
        />
        <canvas ref={lineartRef} className="layer lineart-layer" aria-hidden="true" />
      </div>

      <div ref={cursorRef} className="brush-cursor" aria-hidden="true" />

      <div
        className="zoom-bar"
        ref={zoomBarRef}
        role="group"
        aria-label="画布缩放与移动"
        data-dragging={barDragging ? 'true' : 'false'}
        style={
          barPos
            ? { left: barPos.x, top: barPos.y, right: 'auto', bottom: 'auto' }
            : undefined
        }
      >
        <button
          type="button"
          className="zoom-grip"
          onPointerDown={handleBarPointerDown}
          onPointerMove={handleBarPointerMove}
          onPointerUp={handleBarPointerUp}
          onPointerCancel={handleBarPointerUp}
          onLostPointerCapture={handleBarPointerUp}
          onDoubleClick={resetBarPosition}
          onKeyDown={handleGripKeyDown}
          aria-label="拖动缩放工具条"
          title="按住拖动；方向键移动；双击复位"
        >
          <GripIcon size={16} />
        </button>
        <span className="zoom-divider" />
        <button
          type="button"
          className="zoom-button"
          onClick={() => zoomBy(1 / ZOOM_STEP)}
          aria-label="缩小画卡"
          title="缩小"
        >
          <MinusIcon size={16} />
        </button>
        <button
          type="button"
          className="zoom-value"
          onClick={resetView}
          title="恢复 100%"
          aria-label={`当前缩放 ${Math.round(zoom * 100)}%，点击恢复 100%`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="zoom-button"
          onClick={() => zoomBy(ZOOM_STEP)}
          aria-label="放大画卡"
          title="放大"
        >
          <PlusIcon size={16} />
        </button>
        <span className="zoom-divider" />
        <button
          type="button"
          className={handMode ? 'zoom-button active' : 'zoom-button'}
          onClick={() => setHandMode((value) => !value)}
          aria-pressed={handMode}
          aria-label="拖动画布"
          title="拖动画布（H，或按住空格）"
        >
          <MoveIcon size={16} />
        </button>
        <span className="zoom-divider" />
        <button
          type="button"
          className="zoom-button"
          onClick={resetBarPosition}
          disabled={barPos === null}
          aria-label="复位工具条位置"
          title="把工具条放回右下角"
        >
          <HomeIcon size={16} />
        </button>
      </div>
    </div>
  );
}
