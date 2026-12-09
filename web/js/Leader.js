// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Leader.js
//  Description : Which car leads, for a camera: it does not change at each
//                overtaking, only when another car has been clearly ahead
//                for a while, and not too soon after the last change
//  License     : GNU General Public License 3
//
// **********************************************************************

/** Another car must be this far ahead (progress, in gates) for this long (s), and the leader stays at least this long (s) */
export const LEADER_MARGIN = 0.25;
export const LEADER_DELAY = 1.5;
export const LEADER_HOLD = 4;

export class LeaderTracker {

	constructor() {
		this.leader = null;
		this._since = 0;
		this._challenger = null;
		this._challenger_since = 0;
	}

	/** Forget the leader: the next update takes the car which is ahead at once */
	reset() {
		this.leader = null;
		this._challenger = null;
	}

	/** progress: the progress of each car (a number each); now: the time, in seconds. Gives the index of the leader. */
	update(progress, now) {
		let best = 0;
		progress.forEach((value, i) => { if (value > progress[best]) best = i; });
		if (this.leader === null || this.leader >= progress.length) {
			this.leader = best;
			this._since = now;
			return best;
		}
		const ahead = best !== this.leader && progress[best] >= progress[this.leader] + LEADER_MARGIN;
		if (!ahead) {
			this._challenger = null;
			return this.leader;
		}
		if (this._challenger !== best) {
			this._challenger = best;
			this._challenger_since = now;
		}
		if (now - this._challenger_since >= LEADER_DELAY && now - this._since >= LEADER_HOLD) {
			this.leader = best;
			this._since = now;
			this._challenger = null;
		}
		return this.leader;
	}
}
