import { useEffect, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { UploadIcon } from '../components/Icons';
import { hydrateImportedCard } from '../core/cardLibrary';
import { putImportedCard } from '../core/db';
import { processCardFile, type ImportFit } from '../core/importCard';
import type { CardTemplate, ImportedCardRecord } from '../core/types';

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: (card: CardTemplate) => void;
}

const PAPERS = [
  { name: '米白', value: '#fbf6ea' },
  { name: '纯白', value: '#ffffff' },
  { name: '浅灰', value: '#f0eee7' },
];

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `imported-${crypto.randomUUID()}`;
  }
  return `imported-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function defaultTitle(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  return (base || '我的画卡').slice(0, 28);
}

export function ImportCardModal({ open, onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [paperColor, setPaperColor] = useState(PAPERS[0].value);
  const [fit, setFit] = useState<ImportFit>('contain');
  const [trim, setTrim] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const processSeq = useRef(0);

  useEffect(() => {
    if (!open) return;
    processSeq.current += 1;
    setFile(null);
    setTitle('');
    setPaperColor(PAPERS[0].value);
    setFit('contain');
    setTrim(true);
    setPreview(null);
    setProcessing(false);
    setSaving(false);
    setError('');
    setDragOver(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [open]);

  useEffect(() => {
    if (!open || !file) {
      processSeq.current += 1;
      setPreview(null);
      return;
    }
    const seq = processSeq.current + 1;
    processSeq.current = seq;
    setProcessing(true);
    setError('');

    const timer = window.setTimeout(() => {
      void processCardFile(file, { fit, trim })
        .then((dataUrl) => {
          if (processSeq.current !== seq) return;
          setPreview(dataUrl);
        })
        .catch((reason: unknown) => {
          if (processSeq.current !== seq) return;
          setPreview(null);
          setError(reason instanceof Error ? reason.message : '图片处理失败');
        })
        .finally(() => {
          if (processSeq.current === seq) setProcessing(false);
        });
    }, 40);

    return () => window.clearTimeout(timer);
  }, [open, file, fit, trim]);

  const chooseFile = (nextFile: File | null | undefined) => {
    if (!nextFile) return;
    if (
      !/^image\/(png|jpeg|webp)$/.test(nextFile.type) &&
      !/\.(png|jpe?g|webp)$/i.test(nextFile.name)
    ) {
      setError('支持 PNG / JPG / WebP 图片');
      return;
    }
    setFile(nextFile);
    setTitle(defaultTitle(nextFile.name));
    setPreview(null);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImport = async () => {
    if (!file || !preview || processing || saving) return;
    setSaving(true);
    setError('');
    const record: ImportedCardRecord = {
      id: newId(),
      title: title.trim() || '我的画卡',
      paperColor,
      lineArt: preview,
      sourceName: file.name,
      createdAt: Date.now(),
    };
    try {
      await putImportedCard(record);
      const card = await hydrateImportedCard(record);
      onImported(card);
      onClose();
    } catch {
      setError('画卡保存失败，请重试');
      setSaving(false);
    }
  };

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <Modal
      open={open}
      title="导入画卡"
      subtitle="上传一张白底线稿，自动去掉白底后就能上色"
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
            onClick={() => void handleImport()}
            disabled={!preview || processing || saving}
          >
            {saving ? '导入中…' : '导入并开始创作'}
          </button>
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="visually-hidden"
        onChange={(event) => chooseFile(event.target.files?.[0])}
      />

      {!file ? (
        <button
          type="button"
          className={dragOver ? 'import-drop over' : 'import-drop'}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            chooseFile(event.dataTransfer.files?.[0]);
          }}
        >
          <span className="import-drop-icon">
            <UploadIcon size={26} />
          </span>
          <strong>把线稿图片拖到这里</strong>
          <span>或点击选择 PNG / JPG / WebP，最大 20MB</span>
          <em>白底会自动变透明，深色线条保留</em>
        </button>
      ) : (
        <div className="import-layout">
          <div className="import-visual">
            <div
              className="import-preview-card"
              style={{ background: paperColor }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                chooseFile(event.dataTransfer.files?.[0]);
              }}
            >
              {preview ? (
                <img src={preview} alt="导入线稿预览" />
              ) : (
                <div className="import-preview-placeholder">
                  {processing ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      正在处理线稿…
                    </>
                  ) : (
                    <span>暂时没有可用的预览</span>
                  )}
                </div>
              )}
              {processing && preview && (
                <div className="import-processing">
                  <span className="spinner" aria-hidden="true" />
                  正在重新处理…
                </div>
              )}
            </div>

            <div className="import-file-row">
              <span className="import-file-name" title={file.name}>
                {file.name}
              </span>
              <button
                type="button"
                className="button ghost"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
              >
                重新选择
              </button>
            </div>
          </div>

          <div className="import-settings">
            <label className="field">
              <span>画卡名称</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={28}
                placeholder="我的画卡"
              />
            </label>

            <div className="import-group">
              <span className="import-label">纸张颜色</span>
              <div className="paper-swatches" role="group" aria-label="纸张颜色">
                {PAPERS.map((paper) => (
                  <button
                    key={paper.value}
                    type="button"
                    className={
                      paperColor === paper.value ? 'paper-swatch active' : 'paper-swatch'
                    }
                    style={{ background: paper.value }}
                    onClick={() => setPaperColor(paper.value)}
                    aria-pressed={paperColor === paper.value}
                    aria-label={paper.name}
                    title={paper.name}
                  />
                ))}
                <span className="paper-name">
                  {PAPERS.find((paper) => paper.value === paperColor)?.name}
                </span>
              </div>
            </div>

            <div className="import-group">
              <span className="import-label">显示方式</span>
              <div className="segmented" role="group" aria-label="显示方式">
                <button
                  type="button"
                  className={fit === 'contain' ? 'active' : ''}
                  onClick={() => setFit('contain')}
                  aria-pressed={fit === 'contain'}
                >
                  完整显示
                </button>
                <button
                  type="button"
                  className={fit === 'cover' ? 'active' : ''}
                  onClick={() => setFit('cover')}
                  aria-pressed={fit === 'cover'}
                >
                  裁切填满
                </button>
              </div>
            </div>

            <label className="import-check">
              <input
                type="checkbox"
                checked={trim}
                onChange={(event) => setTrim(event.target.checked)}
              />
              自动裁掉多余白边
            </label>

            <p className="form-hint">
              会自动把白色背景处理为透明，保留深色线条；导入后可以继续用画笔、块涂、版本和导出。
            </p>

            {error && <p className="import-error">{error}</p>}
          </div>
        </div>
      )}

      {!file && error && <p className="import-error">{error}</p>}
    </Modal>
  );
}
