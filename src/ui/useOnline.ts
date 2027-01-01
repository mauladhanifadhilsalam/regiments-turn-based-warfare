import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { MATCH_SERVER } from '../net/address';
import { Online, View, newKey, openMatch } from '../net/client';
import { Army, linkTo, readCode } from '../net/protocol';
import { forgetSeat, keepSeat, keyTo } from '../net/seats';

const NEVER = () => () => {}, NOTHING = () => null;

/** The code of the battle a link has led here for. */
const invited = () => (MATCH_SERVER ? readCode(location.hash) : null);
const showLink = (code: string | null) => history.replaceState(null, '', code ? linkTo(code, location.href) : location.href.split('#')[0]);

interface Listeners extends Pick<Parameters<typeof openMatch>[0], 'heard' | 'refused'> {
  /** What the player brings to a battle that is new to them. */
  army: () => Army;
}

/**
 * The battle against a friend that is open on this page, if any. It keeps the key to the player's seat and
 * the battle's link in the address bar, so that reloading the page or opening the link again leads back.
 */
export function useOnline({ army, heard, refused }: Listeners) {
  const [held, setHeld] = useState<{ line: Online; key: string; code?: string } | null>(null);
  const [invite, setInvite] = useState(invited);
  const view: View | null = useSyncExternalStore(held?.line.watch ?? NEVER, held?.line.view ?? NOTHING);

  /** Takes a seat in the battle with this code, or goes back to one's own there. Without a code it makes a new battle. */
  const open = (code?: string) => {
    const key = (code && keyTo(code)) || newKey();
    const line = openMatch({ server: MATCH_SERVER!, code, key, army: army(), heard, refused });
    setHeld({ line, key, code });
    return line;
  };

  /** Goes away. The seat stays the player's until the battle is over. */
  const leave = () => {
    held?.line.close();
    setHeld(null);
    setInvite(null);
    showLink(null);
  };

  // Whoever holds a seat in the battle this page was opened for is back in it at once, as after a reload.
  // Anyone else is asked first: a link is also opened by programs that look at it for a preview.
  useLayoutEffect(() => {
    if (!invite || !keyTo(invite)) return;
    const line = open(invite);
    return () => line.close();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Another link opened on this page. A battle online is safe with the server, so the page can start afresh with the new one.
  useEffect(() => {
    const look = () => { if (held && invited()) location.reload(); else setInvite(invited()); };
    window.addEventListener('hashchange', look);
    return () => window.removeEventListener('hashchange', look);
  }, [held]);

  // A phone coming out of a pocket or back into reach finds out at once whether its line still stands.
  useEffect(() => {
    if (!held) return;
    const wake = () => { if (!document.hidden) held.line.wake(); };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [held]);

  const code = view?.match?.code ?? held?.code, over = !!view?.match?.battle?.winner;
  const closed = view?.why === 'missing' || view?.why === 'full' || view?.why === 'void';
  const against = view?.match?.sides[view.seat === 1 ? 2 : 1]?.army.commander;
  useEffect(() => {
    if (!held || !code) return;
    if (over || closed) forgetSeat(code); else keepSeat({ code, key: held.key, against });
    showLink(over ? null : code);
  }, [held, code, over, closed, against]);

  return { view, line: held?.line ?? null, invite, open, leave };
}

export type OnlinePlay = ReturnType<typeof useOnline>;
