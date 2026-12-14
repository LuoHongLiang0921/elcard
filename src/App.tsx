import { useCallback, useEffect, useState } from 'react';
import { Gallery } from './gallery/Gallery';
import { Studio } from './studio/Studio';
import { loadAllCards } from './core/cardLibrary';
import { CARDS } from './core/cards';
import type { CardTemplate } from './core/types';

type Route = { view: 'gallery' } | { view: 'studio'; cardId: string; key: number };

function readRoute(): Route {
  const match = /^#\/card\/([\w-]+)/.exec(window.location.hash);
  if (match) {
    return { view: 'studio', cardId: match[1], key: Date.now() };
  }
  return { view: 'gallery' };
}

interface ToastState {
  id: number;
  message: string;
}

export function App() {
  const [route, setRoute] = useState<Route>(readRoute);
  const [cards, setCards] = useState<CardTemplate[]>(CARDS);
  const [cardsReady, setCardsReady] = useState(false);
  const [pendingEditCardId, setPendingEditCardId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadAllCards()
      .then((loaded) => {
        if (cancelled) return;
        setCards((previous) => {
          const merged = new Map(loaded.map((card) => [card.id, card]));
          for (const card of previous) {
            if (card.source === 'imported' && !merged.has(card.id)) {
              merged.set(card.id, card);
            }
          }
          return [...merged.values()];
        });
        setCardsReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setCardsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now() + Math.random(), message });
  }, []);

  const openCard = useCallback((cardId: string) => {
    window.location.hash = `#/card/${cardId}`;
  }, []);

  const goHome = useCallback(() => {
    window.location.hash = '';
  }, []);

  const handleImported = useCallback(
    (card: CardTemplate) => {
      setCards((previous) => {
        if (previous.some((item) => item.id === card.id)) {
          return previous.map((item) => (item.id === card.id ? card : item));
        }
        return [...previous, card];
      });
      setCardsReady(true);
      notify('画卡已导入');
      openCard(card.id);
    },
    [notify, openCard],
  );

  const handleDeleted = useCallback(
    (cardId: string) => {
      setCards((previous) => previous.filter((card) => card.id !== cardId));
      notify('画卡已移除');
    },
    [notify],
  );

  const handleCardUpdated = useCallback(
    (card: CardTemplate) => {
      setCards((previous) => previous.map((item) => (item.id === card.id ? card : item)));
      notify('画卡线稿已更新');
    },
    [notify],
  );

  const requestEditCard = useCallback((cardId: string) => {
    setPendingEditCardId(cardId);
    window.location.hash = '';
  }, []);

  const activeCard =
    route.view === 'studio' ? cards.find((card) => card.id === route.cardId) : null;

  return (
    <div className="app">
      {route.view === 'studio' ? (
        activeCard ? (
          <Studio
            key={`${route.cardId}-${route.key}`}
            card={activeCard}
            onBack={goHome}
            onRequestEdit={requestEditCard}
            notify={notify}
          />
        ) : cardsReady ? (
          <Gallery
            cards={cards}
            onSelect={openCard}
            onImported={handleImported}
            onDeleted={handleDeleted}
            onCardUpdated={handleCardUpdated}
            editRequestId={pendingEditCardId}
            onEditRequestHandled={() => setPendingEditCardId(null)}
          />
        ) : (
          <div className="app-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            正在整理画卡…
          </div>
        )
      ) : (
        <Gallery
          cards={cards}
          onSelect={openCard}
          onImported={handleImported}
          onDeleted={handleDeleted}
          onCardUpdated={handleCardUpdated}
          editRequestId={pendingEditCardId}
          onEditRequestHandled={() => setPendingEditCardId(null)}
        />
      )}

      {toast && (
        <div className="toast" role="status" key={toast.id}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
