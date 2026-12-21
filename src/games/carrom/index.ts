import type { GameDefinition } from "../types";
import { CarromBoard } from "./board";
import { carromBot } from "./bot";
import { TARGET, carromEngine, colourOf, lastShotMs, menLeft, teamOf, type CarromMove, type CarromState, type Team } from "./engine";
import { meta } from "./meta";
import { CarromThumbnail } from "./thumbnail";

export const carrom: GameDefinition<CarromState, CarromMove> = {
  meta,
  rules: [
    "Two play one against one; four play in teams, with partners sitting opposite. Whoever breaks has the white men.",
    "Slide the striker along your line, then press anywhere, pull back and let go to flick it forwards.",
    "Pocket one of your own men and you shoot again. Pocket a rival's man and it stays in, but your turn ends.",
    "Once you have a man in, you can take the red queen. Cover her by pocketing one of your own in the same shot or the next, or she goes back to the centre.",
    "Pocketing the striker is a foul: your men from that shot come back, plus one more, and your turn ends.",
    "One Board: clear all your men to win. The queen must be covered first, or your last man comes back.",
    `Points to ${TARGET}: the board's winner scores a point for each rival man left, plus 3 for the queen while they have fewer than 22. First to ${TARGET} wins.`,
  ],
  engine: carromEngine,
  Board: CarromBoard,
  bot: carromBot,
  Thumbnail: CarromThumbnail,
  settle: (state) => (state.last ? { key: state.shots, ms: lastShotMs(state) + 200 } : null),
  settleText: "Men sliding…",
  seatDetail: (state, seat) => {
    const team = teamOf(seat);
    const colour = colourOf(state, team);
    const left = `${colour === "white" ? "White" : "Black"} · ${menLeft(state.discs, colour)} left`;
    return state.variant === "points" ? `${left} · ${state.points[team]} pts` : left;
  },
  turnNote: (state, players) => {
    const last = state.last;
    const now = players[state.turn]?.name ?? "";
    const names = (team: Team) => players.filter((_, i) => teamOf(i) === team).map((p) => p.name).join(" & ");
    if (!last) return `${now} breaks with the white men.`;
    const by = players[last.by]?.name ?? "";
    if (last.board) return `${names(last.board.team)} won board ${state.boardNo - 1} for ${last.board.points} ${last.board.points === 1 ? "point" : "points"}. ${now} breaks board ${state.boardNo}.`;
    if (last.foul) return `Foul: ${by} pocketed the striker${last.returned.length ? `, so ${last.returned.length === 1 ? "one goes" : `${last.returned.length} go`} back` : ""}.`;
    if (last.queen === "pocketed") return `${by} took the queen and must cover her now.`;
    if (last.queen === "covered") return `${by} covered the queen${last.again ? " and goes again" : ""}.`;
    if (last.queen === "returned") return "The queen wasn't covered, so she's back in the centre.";
    if (last.returned.length) return "The queen must be covered first, so the last man is back.";
    if (last.again) return `${by} pocketed ${last.pocketed.length === 1 ? "one" : last.pocketed.length} and goes again.`;
    if (last.pocketed.length) return `${by} pocketed a rival's man.`;
    return null;
  },
};
