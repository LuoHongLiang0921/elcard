import type { Version } from '../core/types';
import { DownloadIcon } from '../components/Icons';

interface Props {
  versions: Version[];
  currentVersionId: string | null;
  onRestore: (version: Version) => void;
  onExport: (version: Version) => void;
  compact?: boolean;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

export function VersionPanel({
  versions,
  currentVersionId,
  onRestore,
  onExport,
  compact,
}: Props) {
  return (
    <div className={compact ? 'version-panel compact' : 'version-panel'}>
      {!compact && (
        <div className="panel-heading">
          <h2>版本</h2>
          <span className="version-count">{versions.length}</span>
        </div>
      )}

      {versions.length === 0 ? (
        <div className="version-empty">
          <span className="empty-mark">v</span>
          <p>还没有保存过版本</p>
          <span>画到满意时，点「保存版本」留一个快照。</span>
        </div>
      ) : (
        <ul className="version-list">
          {versions.map((version) => {
            const parent = version.parentId
              ? versions.find((item) => item.id === version.parentId)
              : null;
            const isCurrent = version.id === currentVersionId;

            return (
              <li key={version.id} className={isCurrent ? 'version-item current' : 'version-item'}>
                <div className="version-thumb">
                  <img src={version.thumbnail} alt={`${version.name} 缩略图`} />
                  {isCurrent && <span className="current-pin">当前</span>}
                </div>
                <div className="version-meta">
                  <div className="version-name-row">
                    <strong>{version.name}</strong>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => onExport(version)}
                      aria-label={`导出 ${version.name}`}
                      title="导出这个版本"
                    >
                      <DownloadIcon size={15} />
                    </button>
                  </div>
                  <span className="version-time">{formatTime(version.createdAt)}</span>
                  <span className="version-parent">
                    {parent ? `基于 ${parent.name}` : '从空白开始'}
                  </span>
                  <button
                    type="button"
                    className="version-restore"
                    onClick={() => onRestore(version)}
                  >
                    继续创作
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="version-hint">每次保存都会留下一个节点，旧版本不会被覆盖。</p>
    </div>
  );
}
