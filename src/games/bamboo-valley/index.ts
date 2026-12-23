import type { GameDefinition, Player } from "../types";
import { ValleyBoard } from "./board";
import { WIN, bvEngine, publicPoints, total, type BvState, type BvMove, type Event } from "./engine";
import { meta } from "./meta";
import { RES_NAME } from "./valley-map";
import { BambooValleyThumbnail } from "./thumbnail";

const CARD_NAME = { guard: "a Guard Panda", lantern: "a Lantern", builders: "Builders", harvest: "Harvest", market: "Market Day" } as const;

function describe(e: Event, players: Player[]): string | null {
  const by = players[e.by]?.name ?? "";
  switch (e.kind) {
    case "roll": {
      const sum = e.dice[0] + e.dice[1];
      if (sum === 7) return `${by} rolled a 7: the raccoon moves.`;
      const got = e.got.map((h, i) => (total(h) ? `${players[i]?.name} +${total(h)}` : null)).filter(Boolean);
      return `${by} rolled ${sum}${got.length ? `: ${got.join(", ")}` : ", and nobody got anything"}.`;
    }
    case "build":
      return `${by} built a ${e.what}.`;
    case "card":
      return `${by} bought a fortune card.`;
    case "play":
      return e.card === "market" ? `${by} played Market Day and collected ${e.took}.` : `${by} played ${CARD_NAME[e.card]}.`;
    case "raccoon":
      return `${by} moved the raccoon.`;
    case "steal":
      return `${by} took a card from ${players[e.from]?.name}.`;
    case "discard":
      return `${by} gave back ${e.count} cards.`;
    case "bank":
      return `${by} traded ${e.rate} ${RES_NAME[e.give]} for 1 ${RES_NAME[e.get]}.`;
    case "trade":
      return `${players[e.with]?.name} ${e.accepted ? "accepted" : "turned down"} ${by}'s trade.`;
    case "end":
      return null;
  }
}

export const bambooValley: GameDefinition<BvState, BvMove> = {
  meta,
  rules: [
    "Set up: in turn, each player places a hut on a corner and a path beside it, then a second hut and path in reverse order. The second hut pays one of each resource around it.",
    "On your turn, roll two dice. Every tile with that number pays the huts (1 card) and pagodas (2 cards) on its corners, unless the raccoon sits on it.",
    "A 7: anyone holding more than 7 cards gives back half. The roller moves the raccoon and takes a random card from someone next to it.",
    "Then trade with the bank (4 for 1, or 3 or 2 for 1 at a harbour) or offer a deal to another player, and build: path (bamboo, clay), hut (bamboo, clay, tea, rice), pagoda (2 rice, 3 stone, upgrades a hut), fortune card (tea, rice, stone).",
    "Huts need a free corner with no building next to it, joined to one of your paths. Paths must join your own paths or buildings.",
    "Fortune cards: Guard Panda (move the raccoon), Lantern (1 point), Builders (2 free paths), Harvest (2 resources from the bank), Market Day (everyone gives you all of one resource). One a turn, not the turn you buy it.",
    `Points: hut 1, pagoda 2, lantern 1, Longest Path of 5+ (2), Biggest Patrol of 3+ guards (2). Reach ${WIN} on your turn to win.`,
    "With 5 or 6 players the valley is bigger, and after each turn the others may build in turn, without trading.",
  ],
  engine: bvEngine,
  Board: ValleyBoard,
  Thumbnail: BambooValleyThumbnail,
  seatDetail: (state, seat) => (state.phase === "over" ? `${publicPoints(state, seat)}+ pts` : `${publicPoints(state, seat)} pts · ${total(state.hands[seat])} ${total(state.hands[seat]) === 1 ? "card" : "cards"}`),
  turnNote: (state, players) => {
    if (state.phase === "setup") return state.needPath ? "Place a path beside your new hut." : `Place your ${state.step < players.length ? "first" : "second"} hut.`;
    if (state.phase === "discard") return "A 7: everyone with more than 7 cards gives back half.";
    if (state.phase === "respond" && state.offer) return `${players[state.offer.from]?.name} offers ${players[state.offer.to]?.name} a trade.`;
    if (state.phase === "extra") return `${players[state.extra[0]]?.name} may build before the next turn.`;
    return state.last ? describe(state.last, players) : null;
  },
};
