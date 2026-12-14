import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getArtwork,
  getDraft,
  listVersions,
  putArtwork,
  putDraft,
  putVersion,
  requestPersistentStorage,
} from '../core/db';
import { DEFAULT_PALETTE, clamp } from '../core/color';
import { PaintEngine } from '../core/engine';
import {
  exportArtwork,
  renderThumbnail,
  safeFilename,
  stamp,
} from '../core/render';
import type {
  Artwork,
  BrushSettings,
  CardTemplate,
  Draft,
  EditorTool,
  FillAction,
  PaintAction,
  PaletteState,
  Stroke,
  Version,
} from '../core/types';
import { CanvasStage } from './CanvasStage';
import { Palette } from './Palette';
import { VersionPanel } from './VersionPanel';
import { Modal } from '../components/Modal';
import {
  ArrowLeftIcon,
  DownloadIcon,
  EraserIcon,
  LayersIcon,
  PencilIcon,
  RedoIcon,
  SaveIcon,
  TrashIcon,
  UndoIcon,
} from '../components/Icons';

interface Props {
  card: CardTemplate;
  onBack: () => void;
  onRequestEdit: (cardId: string) => void;
  notify: (message: string) => void;
}

const MAX_HISTORY = 50;
const SLOT_LIMIT = 8;

function makeArtwork(card: CardTemplate): Artwork {
  const now = Date.now();
  return {
    id: card.id,
    cardId: card.id,
    title: card.title,
    createdAt: now,
    updatedAt: now,
    currentVersionId: null,
    nextSeq: 1,
  };
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizePalette(input: PaletteState | null | undefined): PaletteState {
  if (!input) {
    return { ...DEFAULT_PALETTE, customColors: [] };
  }
  return {
    brushColor: input.brushColor || DEFAULT_PALETTE.brushColor,
    customColors: Array.isArray(input.customColors)
      ? input.customColors.filter((color) => typeof color === 'string').slice(0, SLOT_LIMIT)
      : [],
    mixA: input.mixA || DEFAULT_PALETTE.mixA,
    mixB: input.mixB || DEFAULT_PALETTE.mixB,
    mixRatio:
      typeof input.mixRatio === 'number' && Number.isFinite(input.mixRatio)
        ? clamp(input.mixRatio, 0, 1)
        : DEFAULT_PALETTE.mixRatio,
  };
}

function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(
    2,
    '0',
  )}`;
}

export function Studio({ card, onBack, onRequestEdit, notify }: Props) {
  const [loading, setLoading] = useState(true);
  const [engineReady, setEngineReady] = useState(false);
  const [strokes, setStrokesState] = useState<PaintAction[]>([]);
  const [palette, setPaletteState] = useState<PaletteState>(() => ({
    ...DEFAULT_PALETTE,
    customColors: [],
  }));
  const [tool, setTool] = useState<EditorTool>('brush');
  const [size, setSize] = useState(22);
  const [versions, setVersions] = useState<Version[]>([]);
  const [currentVersionId, setCurrentVersionId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [historyInfo, setHistoryInfo] = useState({ undo: 0, redo: 0 });
  const [storageOk, setStorageOk] = useState(true);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<Version | null>(null);

  const engineRef = useRef<PaintEngine | null>(null);
  const strokesRef = useRef<PaintAction[]>([]);
  const paletteRef = useRef<PaletteState>(palette);
  const artworkRef = useRef<Artwork>(makeArtwork(card));
  const currentVersionRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const undoRef = useRef<PaintAction[][]>([]);
  const redoRef = useRef<PaintAction[][]>([]);
  const loadingRef = useRef(true);
  const storageOkRef = useRef(true);
  const storageWarnedRef = useRef(false);

  const brush = useMemo<BrushSettings>(
    () => ({
      tool: tool === 'eraser' ? 'eraser' : 'brush',
      color: palette.brushColor,
      size,
      opacity: 1,
    }),
    [tool, palette.brushColor, size],
  );
  const brushRef = useRef(brush);
  brushRef.current = brush;

  const markStorageFailure = useCallback(() => {
    if (!storageOkRef.current) return;
    storageOkRef.current = false;
    setStorageOk(false);
    if (!storageWarnedRef.current) {
      storageWarnedRef.current = true;
      notify('本地存储写入失败，本次改动可能无法保留');
    }
  }, [notify]);

  const draftQueueRef = useRef<Promise<void>>(Promise.resolve());

  const persistDraft = useCallback(() => {
    if (!storageOkRef.current || loadingRef.current) return Promise.resolve();
    const draft: Draft = {
      artworkId: card.id,
      baseVersionId: currentVersionRef.current,
      strokes: strokesRef.current,
      palette: paletteRef.current,
      updatedAt: Date.now(),
    };
    const task = draftQueueRef.current.then(async () => {
      try {
        await putDraft(draft);
        setDraftSavedAt(draft.updatedAt);
      } catch {
        markStorageFailure();
      }
    });
    draftQueueRef.current = task;
    return task;
  }, [card.id, markStorageFailure]);

  const updatePalette = useCallback((patch: Partial<PaletteState>) => {
    setPaletteState((previous) => {
      const next = { ...previous, ...patch };
      paletteRef.current = next;
      return next;
    });
  }, []);

  const applyPalette = useCallback((next: PaletteState) => {
    paletteRef.current = next;
    setPaletteState(next);
  }, []);

  const commitStrokes = useCallback((next: PaintAction[], render: boolean) => {
    strokesRef.current = next;
    setStrokesState(next);
    if (render) {
      engineRef.current?.renderAll(next);
    }
  }, []);

  const setDirtySafe = useCallback((value: boolean) => {
    dirtyRef.current = value;
    setDirty(value);
  }, []);

  const pushUndo = useCallback((previous: PaintAction[]) => {
    undoRef.current.push(previous);
    if (undoRef.current.length > MAX_HISTORY) {
      undoRef.current.shift();
    }
    redoRef.current = [];
    setHistoryInfo({ undo: undoRef.current.length, redo: 0 });
  }, []);

  const handleEngineReady = useCallback((engine: PaintEngine) => {
    engineRef.current = engine;
    engine.setBrush(brushRef.current);
    engine.renderAll(strokesRef.current);
    setEngineReady(true);
  }, []);

  const handleStrokeEnd = useCallback(
    (stroke: Stroke) => {
      const previous = strokesRef.current;
      pushUndo(previous);
      const next = [...previous, stroke];
      commitStrokes(next, false);
      setDirtySafe(true);
      void persistDraft();
    },
    [commitStrokes, persistDraft, pushUndo, setDirtySafe],
  );

  const handleFillAction = useCallback(
    (action: FillAction | null) => {
      if (!action) {
        notify('这块区域不太好填，换一处试试');
        return;
      }
      const previous = strokesRef.current;
      pushUndo(previous);
      const next = [...previous, action];
      commitStrokes(next, false);
      setDirtySafe(true);
      void persistDraft();
    },
    [commitStrokes, notify, persistDraft, pushUndo, setDirtySafe],
  );

  const handleCancelStroke = useCallback(() => {
    engineRef.current?.renderAll(strokesRef.current);
  }, []);

  const undo = useCallback(() => {
    if (engineRef.current?.isDrawing) return;
    const previous = undoRef.current.pop();
    if (!previous) return;
    redoRef.current.push(strokesRef.current);
    commitStrokes(previous, true);
    setHistoryInfo({ undo: undoRef.current.length, redo: redoRef.current.length });
    setDirtySafe(true);
    void persistDraft();
  }, [commitStrokes, persistDraft, setDirtySafe]);

  const redo = useCallback(() => {
    if (engineRef.current?.isDrawing) return;
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(strokesRef.current);
    commitStrokes(next, true);
    setHistoryInfo({ undo: undoRef.current.length, redo: redoRef.current.length });
    setDirtySafe(true);
    void persistDraft();
  }, [commitStrokes, persistDraft, setDirtySafe]);

  const clearCanvas = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    pushUndo(strokesRef.current);
    commitStrokes([], true);
    setDirtySafe(true);
    setClearOpen(false);
    void persistDraft();
    notify('画布已清空，可以用撤销找回');
  }, [commitStrokes, notify, persistDraft, pushUndo, setDirtySafe]);

  const openSave = useCallback(() => {
    if (!dirtyRef.current) {
      notify('当前没有新的改动');
      return;
    }
    setSaveName(`v${artworkRef.current.nextSeq}`);
    setSaveOpen(true);
  }, [notify]);

  const saveVersion = useCallback(
    async (rawName: string): Promise<boolean> => {
      if (savingRef.current) return false;
      if (!dirtyRef.current) {
        notify('当前没有新的改动');
        return false;
      }
      const name = rawName.trim();
      if (!name) {
        notify('给这个版本起个名字吧');
        return false;
      }
      if (versions.some((version) => version.name === name)) {
        notify('这个版本名已经用过了');
        return false;
      }

      savingRef.current = true;
      setSaving(true);
      const now = Date.now();
      const art = artworkRef.current;
      const version: Version = {
        id: newId(),
        artworkId: card.id,
        parentId: currentVersionRef.current,
        name,
        seq: art.nextSeq,
        createdAt: now,
        strokes: strokesRef.current,
        palette: {
          ...paletteRef.current,
          customColors: [...paletteRef.current.customColors],
        },
        thumbnail: renderThumbnail(card, strokesRef.current),
      };

      const nextArtwork: Artwork = {
        ...art,
        currentVersionId: version.id,
        nextSeq: art.nextSeq + 1,
        updatedAt: now,
      };

      try {
        if (storageOkRef.current) {
          await putVersion(version);
          await putArtwork(nextArtwork);
        }
        artworkRef.current = nextArtwork;
        currentVersionRef.current = version.id;
        setCurrentVersionId(version.id);
        setVersions((previous) => [version, ...previous]);
        setDirtySafe(false);
        setSaveOpen(false);
        await persistDraft();
        notify(`已保存 ${name}`);
        return true;
      } catch {
        markStorageFailure();
        // 存储失败时仍保留在本次会话里，避免直接丢掉这一稿
        artworkRef.current = nextArtwork;
        currentVersionRef.current = version.id;
        setCurrentVersionId(version.id);
        setVersions((previous) => [version, ...previous]);
        setDirtySafe(false);
        setSaveOpen(false);
        notify('版本保存到本地失败，但本次会话中仍可继续使用');
        return true;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [card, markStorageFailure, notify, persistDraft, setDirtySafe, versions],
  );

  const applyRestore = useCallback(
    (version: Version) => {
      commitStrokes(version.strokes, true);
      applyPalette(normalizePalette(version.palette));
      currentVersionRef.current = version.id;
      setCurrentVersionId(version.id);
      undoRef.current = [];
      redoRef.current = [];
      setHistoryInfo({ undo: 0, redo: 0 });
      setDirtySafe(false);
      setPendingRestore(null);
      setVersionsOpen(false);
      void persistDraft();
      notify(`已回到 ${version.name}，从这里开始新的创作分支`);
    },
    [applyPalette, commitStrokes, notify, persistDraft, setDirtySafe],
  );

  const requestRestore = useCallback(
    (version: Version) => {
      if (dirtyRef.current) {
        setPendingRestore(version);
        return;
      }
      applyRestore(version);
    },
    [applyRestore],
  );

  const saveAndRestore = useCallback(async () => {
    const target = pendingRestore;
    if (!target) return;
    const ok = await saveVersion(`v${artworkRef.current.nextSeq}`);
    if (ok) {
      applyRestore(target);
    }
  }, [applyRestore, pendingRestore, saveVersion]);

  const handleExportCurrent = useCallback(() => {
    if (strokesRef.current.length === 0) {
      notify('先画几笔，再导出吧');
      return;
    }
    exportArtwork(
      card,
      strokesRef.current,
      `elcard-${safeFilename(card.title)}-${stamp()}.png`,
    );
    notify('正在导出 PNG');
  }, [card, notify]);

  const handleExportVersion = useCallback(
    (version: Version) => {
      exportArtwork(
        card,
        version.strokes,
        `elcard-${safeFilename(card.title)}-${safeFilename(version.name)}-${stamp()}.png`,
      );
      notify(`正在导出 ${version.name}`);
    },
    [card, notify],
  );

  // 载入本地数据
  useEffect(() => {
    let cancelled = false;
    loadingRef.current = true;
    setLoading(true);

    void (async () => {
      try {
        await requestPersistentStorage();
        let art = await getArtwork(card.id);
        if (!art) {
          art = makeArtwork(card);
          await putArtwork(art);
        }
        const [storedVersions, draft] = await Promise.all([
          listVersions(card.id),
          getDraft(card.id),
        ]);
        if (cancelled) return;

        const sorted = [...storedVersions].sort((a, b) => b.createdAt - a.createdAt);
        const nextSeq = Math.max(
          art.nextSeq || 1,
          ...sorted.map((version) => (version.seq || 0) + 1),
        );
        art = { ...art, nextSeq };

        let initialStrokes: PaintAction[] = [];
        let initialPalette = normalizePalette(null);
        let initialVersion: string | null = null;
        let message = '';

        if (draft) {
          initialStrokes = Array.isArray(draft.strokes) ? draft.strokes : [];
          initialPalette = normalizePalette(draft.palette);
          initialVersion = draft.baseVersionId ?? null;
          if (initialStrokes.length > 0) {
            message = '已恢复上次未保存的草稿';
          }
        } else if (sorted.length > 0) {
          const latest =
            sorted.find((version) => version.id === art?.currentVersionId) ?? sorted[0];
          initialStrokes = latest.strokes;
          initialPalette = normalizePalette(latest.palette);
          initialVersion = latest.id;
          art = { ...art, currentVersionId: latest.id };
          message = `已载入 ${latest.name}`;
        }

        artworkRef.current = art;
        currentVersionRef.current = initialVersion;
        strokesRef.current = initialStrokes;
        paletteRef.current = initialPalette;
        undoRef.current = [];
        redoRef.current = [];
        engineRef.current?.renderAll(initialStrokes);

        setVersions(sorted);
        setCurrentVersionId(initialVersion);
        setStrokesState(initialStrokes);
        setPaletteState(initialPalette);
        setHistoryInfo({ undo: 0, redo: 0 });
        setDirtySafe(false);
        storageOkRef.current = true;
        setStorageOk(true);

        if (message) notify(message);
      } catch {
        artworkRef.current = makeArtwork(card);
        currentVersionRef.current = null;
        strokesRef.current = [];
        paletteRef.current = { ...DEFAULT_PALETTE, customColors: [] };
        setVersions([]);
        setCurrentVersionId(null);
        setStrokesState([]);
        setPaletteState({ ...DEFAULT_PALETTE, customColors: [] });
        setHistoryInfo({ undo: 0, redo: 0 });
        setDirtySafe(false);
        storageOkRef.current = false;
        setStorageOk(false);
        notify('本地存储不可用，本次创作不会自动保留');
      } finally {
        if (!cancelled) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [card, notify, setDirtySafe]);

  // 数据载入 / 引擎就绪后重放画面
  useEffect(() => {
    if (loading || !engineReady) return;
    engineRef.current?.renderAll(strokesRef.current);
  }, [loading, engineReady]);

  // 笔刷同步
  useEffect(() => {
    brushRef.current = brush;
    engineRef.current?.setBrush(brush);
  }, [brush]);

  // 草稿自动保存
  useEffect(() => {
    if (loading || !storageOk) return;
    const timer = window.setTimeout(() => {
      void persistDraft();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [loading, storageOk, strokes, palette, currentVersionId, persistDraft]);

  // 离开页面前落盘
  useEffect(() => {
    const flush = () => {
      void persistDraft();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [persistDraft]);

  const modalOpen = saveOpen || versionsOpen || clearOpen || pendingRestore !== null;

  // 快捷键
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (modalOpen) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        openSave();
        return;
      }
      if (!mod && event.key.toLowerCase() === 'b') setTool('brush');
      if (!mod && event.key.toLowerCase() === 'e') setTool('eraser');
      if (!mod && event.key.toLowerCase() === 'f') setTool('fill');
      if (event.key === '[') {
        event.preventDefault();
        setSize((value) => Math.max(2, value - 2));
      }
      if (event.key === ']') {
        event.preventDefault();
        setSize((value) => Math.min(64, value + 2));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, openSave, redo, undo]);

  return (
    <div className="studio">
      <header className="studio-topbar">
        <button type="button" className="back-button" onClick={onBack} aria-label="返回画卡库">
          <ArrowLeftIcon size={18} />
          <span>画卡</span>
        </button>

        <div className="studio-title">
          <span className="eyebrow">创作中 · {card.tagline}</span>
          <h1>{card.title}</h1>
        </div>

        <div className="topbar-actions">
          <div className="history-group" role="group" aria-label="历史操作">
            <button
              type="button"
              className="icon-button"
              onClick={undo}
              disabled={historyInfo.undo === 0}
              aria-label="撤销"
              title="撤销 (Ctrl/Cmd+Z)"
            >
              <UndoIcon />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={redo}
              disabled={historyInfo.redo === 0}
              aria-label="重做"
              title="重做 (Ctrl/Cmd+Shift+Z)"
            >
              <RedoIcon />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setClearOpen(true)}
              disabled={strokes.length === 0}
              aria-label="清空画布"
              title="清空画布"
            >
              <TrashIcon />
            </button>
          </div>

          {card.source === 'imported' && (
            <button
              type="button"
              className="button ghost"
              onClick={() => onRequestEdit(card.id)}
              aria-label="编辑画卡线稿"
              title="编辑画卡线稿：裁切或擦线"
            >
              <PencilIcon size={16} />
              <span className="button-label">编辑线稿</span>
            </button>
          )}

          <button
            type="button"
            className="button ghost mobile-only"
            onClick={() => setVersionsOpen(true)}
            aria-label="查看版本"
          >
            <LayersIcon size={17} />
            <span className="button-label">版本</span>
          </button>

          <button
            type="button"
            className={dirty ? 'button ghost save-button dirty' : 'button ghost save-button'}
            onClick={openSave}
            disabled={saving || loading}
            aria-label="保存版本"
          >
            <SaveIcon size={17} />
            <span className="button-label">保存版本</span>
          </button>

          <button
            type="button"
            className="button primary"
            onClick={handleExportCurrent}
            disabled={loading}
            aria-label="导出 PNG"
          >
            <DownloadIcon size={17} />
            <span className="button-label">导出</span>
          </button>
        </div>
      </header>

      <div className="studio-body">
        <aside className="versions-sidebar">
          <VersionPanel
            versions={versions}
            currentVersionId={currentVersionId}
            onRestore={requestRestore}
            onExport={handleExportVersion}
          />
        </aside>

        <main className="canvas-column">
          {!storageOk && (
            <div className="storage-warning" role="status">
              本地存储不可用：本次改动仅在当前页面保留，请及时导出。
            </div>
          )}

          <CanvasStage
            card={card}
            brush={brush}
            tool={tool}
            onEngineReady={handleEngineReady}
            onStrokeEnd={handleStrokeEnd}
            onFillAction={handleFillAction}
            onCancelStroke={handleCancelStroke}
          />

          <div className="canvas-caption">
            <span className="caption-hint">
              <EraserIcon size={14} />
              自由上色，画纸边缘会自动裁切
            </span>
            <span className="caption-status">
              {draftSavedAt ? `草稿已自动保存 ${formatClock(draftSavedAt)}` : '草稿会自动保存在本机'}
            </span>
          </div>

          {loading && (
            <div className="loading-veil" role="status">
              <span className="spinner" aria-hidden="true" />
              正在铺开画纸…
            </div>
          )}
        </main>

        <Palette
          palette={palette}
          onChange={updatePalette}
          tool={tool}
          onToolChange={setTool}
          size={size}
          onSizeChange={setSize}
          notify={notify}
        />
      </div>

      <Modal
        open={versionsOpen}
        title="版本"
        subtitle={`${versions.length} 个快照，选一个继续创作`}
        onClose={() => setVersionsOpen(false)}
        wide
      >
        <VersionPanel
          versions={versions}
          currentVersionId={currentVersionId}
          onRestore={requestRestore}
          onExport={handleExportVersion}
          compact
        />
      </Modal>

      <Modal
        open={saveOpen}
        title="保存版本"
        subtitle="把这一稿留成一个可以回来的节点"
        onClose={() => setSaveOpen(false)}
        footer={
          <>
            <button type="button" className="button ghost" onClick={() => setSaveOpen(false)}>
              取消
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => void saveVersion(saveName)}
              disabled={saving}
            >
              {saving ? '保存中…' : '保存'}
            </button>
          </>
        }
      >
        <label className="field">
          <span>版本名称</span>
          <input
            value={saveName}
            onChange={(event) => setSaveName(event.target.value)}
            maxLength={24}
            autoFocus
            placeholder={`v${artworkRef.current.nextSeq}`}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void saveVersion(saveName);
              }
            }}
          />
        </label>
        <p className="form-hint">
          会同时保存画面、调色盘和缩略图。之后从版本列表点「继续创作」，就会从这一稿开新分支。
        </p>
      </Modal>

      <Modal
        open={clearOpen}
        title="清空画布？"
        onClose={() => setClearOpen(false)}
        footer={
          <>
            <button type="button" className="button ghost" onClick={() => setClearOpen(false)}>
              取消
            </button>
            <button type="button" className="button danger" onClick={clearCanvas}>
              清空
            </button>
          </>
        }
      >
        <p className="dialog-copy">
          画纸上的颜色会被移除，线稿保留。清空后仍然可以用撤销找回。
        </p>
      </Modal>

      <Modal
        open={pendingRestore !== null}
        title="回到这个版本？"
        subtitle={pendingRestore ? `${pendingRestore.name} · 从这里继续` : undefined}
        onClose={() => setPendingRestore(null)}
        footer={
          <>
            <button
              type="button"
              className="button ghost"
              onClick={() => setPendingRestore(null)}
            >
              取消
            </button>
            <button
              type="button"
              className="button ghost"
              onClick={() => {
                if (pendingRestore) applyRestore(pendingRestore);
              }}
            >
              放弃当前改动
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => void saveAndRestore()}
              disabled={saving}
            >
              先保存并恢复
            </button>
          </>
        }
      >
        <p className="dialog-copy">
          当前还有未保存成版本的笔画。直接恢复会丢掉这些改动；也可以先把当前画面保存成一个版本，再回到目标版本。
        </p>
      </Modal>
    </div>
  );
}
