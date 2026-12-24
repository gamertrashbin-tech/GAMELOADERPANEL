// Stock-request tickets — a user picks the product (and plan) they need
// restocked and sends a request.
//
// Order of operations matters: the ticket is written to Firebase FIRST, so it
// always shows up in the admin Tickets tab even if the bot notification fails
// or the ticket bot was never configured. The Telegram call afterwards is
// best-effort and completely silent — no bot identity, no Telegram wording,
// nothing that could leak which bot is used back to the user.

import { setData, subscribeToPath } from './firebase';
import { StockTicket } from '../types';

/** Six digits, same shape as ORD-xxxxxx — easy to read out in chat. */
export const makeTicketId = (): string =>
  `TKT-${Math.floor(100000 + Math.random() * 900000)}`;

/** Saves the ticket under tickets/{id}. RTDB keys must avoid . $ # [ ] / —
    the TKT-123456 id is safe by construction. */
export async function saveStockRequest(ticket: StockTicket): Promise<void> {
  await setData(`tickets/${ticket.id}`, ticket);
}

/** Fire-and-forget delivery to the admin's ticket bot. Never throws and
    never reports bot details to the caller. */
export function notifyTicketBot(ticket: StockTicket): void {
  fetch('/api/ticket-bot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'send', ticket }),
  }).catch(() => {
    /* the ticket is already saved — the admin sees it in the panel regardless */
  });
}

/** Live list of one user's tickets, newest first. */
export function subscribeToUserTickets(
  userKey: string,
  callback: (tickets: StockTicket[]) => void
): () => void {
  return subscribeToPath<Record<string, Omit<StockTicket, 'id'>>>('tickets', (data) => {
    const list = data
      ? Object.entries(data).map(([id, value]) => ({ ...value, id } as StockTicket))
      : [];
    callback(
      list
        .filter((ticket) => ticket.userKey === userKey)
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    );
  });
}
