import { useEffect, useState } from 'react';
import { deleteCardData, listArtworks } from '../core/db';
import { clearCardMask } from '../core/render';
import { forgetImportedCard } from '../core/cardLibrary';
import { CardPreview } from '../components/CardPreview';
import { PencilIcon, SparkIcon, TrashIcon, UploadIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import type { CardTemplate } from '../core/types';
import { ImportCardModal } from './ImportCardModal';
import { EditCardModal } from './EditCardModal';

interface Props {
  cards: CardTemplate[];
  onSelect: (cardId: string) => void;
  onImported: (card: CardTemplate) => void;
  onDeleted: (cardId: string) => void;
  onCardUpdated: (card: CardTemplate) => void;
  editRequestId?: string | null;
  onEditRequestHandled?: () => void;
}

export function Gallery({
  cards,
  onSelect,
  onImported,
  onDeleted,
  onCardUpdated,
  editRequestId,
  onEditRequestHandled,
}: Props) {
  const [workedCards, setWorkedCards] = useState<Set<string>>(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CardTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [editTarget, setEditTarget] = useState<CardTemplate | null>(null);

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteCardData(deleteTarget.id);
      forgetImportedCard(deleteTarget.id);
      clearCardMask(deleteTarget.id);
      onDeleted(deleteTarget.id);
      setDeleteTarget(null);
    } catch {
      setDeleteError('移除失败，请稍后再试');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!editRequestId) return;
    const card = cards.find((item) => item.id === editRequestId);
    if (card) {
      setEditTarget(card);
    }
    onEditRequestHandled?.();
  }, [editRequestId, cards, onEditRequestHandled]);

  useEffect(() => {
    let cancelled = false;
    void listArtworks()
      .then((artworks) => {
        if (cancelled) return;
        setWorkedCards(new Set(artworks.map((artwork) => artwork.cardId)));
      })
      .catch(() => {
        // 本地库不可用时仍可进入创作
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="gallery">
      <header className="gallery-hero">
        <div className="brand-line">
          <span className="brand-mark">EL</span>
          <span className="brand-word">ELCard</span>
          <span className="brand-divider" />
          <span className="brand-sub">电子画卡</span>
        </div>

        <div className="hero-grid">
          <div>
            <h1 className="hero-title">
              挑一张画卡，
              <br />
              <em>慢慢上色。</em>
            </h1>
            <p className="hero-copy">
              系统给出素色线稿，你在旁边的调色盘里调出想要的颜色，用电子画笔一点点涂满。
              画错了可以擦、可以撤销，也可以存下版本，随时回到某一稿继续。
            </p>
            <div className="hero-points">
              <span>
                <SparkIcon size={15} /> 自由调色
              </span>
              <span>版本回溯</span>
              <span>本地画卡导入</span>
            </div>
          </div>

          <div className="hero-swatches" aria-hidden="true">
            <span style={{ background: '#c95f3f' }} />
            <span style={{ background: '#e0a33c' }} />
            <span style={{ background: '#7f9d68' }} />
            <span style={{ background: '#4d7fd0' }} />
            <span style={{ background: '#8c6bb1' }} />
          </div>
        </div>
      </header>

      <section className="gallery-section" aria-labelledby="cards-heading">
        <div className="section-heading">
          <h2 id="cards-heading">选择画卡</h2>
          <div className="section-tools">
            <span className="section-note">{cards.length} 张</span>
            <button
              type="button"
              className="button ghost import-button"
              onClick={() => setImportOpen(true)}
            >
              <UploadIcon size={16} />
              导入画卡
            </button>
          </div>
        </div>

        <div className="card-grid">
          {cards.map((card, index) => {
            const hasWork = workedCards.has(card.id);
            return (
              <div className="card-cell" key={card.id}>
                <button
                  type="button"
                  className="card-tile"
                  onClick={() => onSelect(card.id)}
                  style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
                >
                  <div className="card-thumb">
                    <CardPreview card={card} className="card-preview-canvas" />
                    {card.source === 'imported' && (
                      <span className="card-import-badge">导入</span>
                    )}
                    {hasWork && <span className="card-badge">已有作品</span>}
                    <span className="card-index">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <div className="card-info">
                    <span className="card-tag">{card.tagline}</span>
                    <h3>{card.title}</h3>
                    <p>{card.description}</p>
                    <span className="card-cta">
                      {hasWork ? '继续创作' : '开始创作'}
                      <span aria-hidden="true">→</span>
                    </span>
                  </div>
                </button>
                {card.source === 'imported' && (
                  <div className="card-actions">
                    <button
                      type="button"
                      className="card-action"
                      onClick={() => setEditTarget(card)}
                      aria-label={`编辑画卡 ${card.title}`}
                      title="编辑线稿：裁切或擦线"
                    >
                      <PencilIcon size={15} />
                    </button>
                    <button
                      type="button"
                      className="card-action danger"
                      onClick={() => {
                        setDeleteTarget(card);
                        setDeleteError('');
                      }}
                      aria-label={`移除画卡 ${card.title}`}
                      title="移除这张导入画卡"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <ImportCardModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={onImported}
      />

      <EditCardModal
        open={editTarget !== null}
        card={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={onCardUpdated}
      />

      <Modal
        open={deleteTarget !== null}
        title="移除这张画卡？"
        subtitle={deleteTarget ? `「${deleteTarget.title}」及它的所有版本` : undefined}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        footer={
          <>
            <button
              type="button"
              className="button ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              取消
            </button>
            <button
              type="button"
              className="button danger"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting ? '移除中…' : '移除画卡'}
            </button>
          </>
        }
      >
        <p className="dialog-copy">
          这张导入画卡、它的草稿、保存过的版本和缩略图都会从本机删除，且无法恢复。
        </p>
        {deleteError && <p className="import-error">{deleteError}</p>}
      </Modal>

      <footer className="gallery-footer">
        <span>画作只保存在这台设备的浏览器里</span>
        <span className="dot" />
        <span>无需登录</span>
        <span className="dot" />
        <span>可导出 PNG</span>
      </footer>
    </div>
  );
}
