import Graphics from './graphics.js';
import EventManager from '../eventmanager.js';
import { copyText, showDailyResult } from '../../ui/daily.ts';
import { DAILY } from '../../content/daily.ts';
import { VOWS } from '../../content/vows.ts';
import { dayVow } from '../../core/daily.ts';
import { deviceStorage } from '../../platform/achievements.ts';
import { readBests } from '../../platform/daily.ts';

// Today's challenge on screen: its entry on the title, under the slots, and its
// result once it is over (src/ui/daily.ts), with the text to share.

function G() {
	return Graphics;
}

// 2026-12-09, as it is written: 2026/12/9
function dateText(day) {
	return day.split('-').map(Number).join('/');
}

function vowName(vow) {
	return G().getText('VOW_NAMES')[vow] || vow;
}

// The result, as it is shared: the day, the vow, how it went and the score, and where to play
function shareText(day, vow, result, outcome) {
	return [
		G().getText('DAILY_SHARE_TITLE', dateText(day)),
		G().getText('DAILY_VOW', vowName(vow)),
		outcome,
		G().getText('DAILY_SHARE_TALLY', result.felled, result.gathered, result.health),
		G().getText('DAILY_SCORE', result.total),
		location.origin + location.pathname
	].join('\n');
}

export default {
	// The challenge of the day as the title shows it: its day, its vow, and the best
	// score of the day on this device, or what it asks
	entry: function(day) {
		var best = readBests(deviceStorage())[day];
		return {
			name: G().getText('DAILY_TITLE'),
			lines: [
				G().getText('DAILY_ENTRY', dateText(day), vowName(dayVow(Object.keys(VOWS), day))),
				best ? G().getText('DAILY_BEST', best.total) : G().getText('DAILY_GOAL', DAILY.nights)
			]
		};
	},

	// The challenge is over: { day, vow, result, nights lasted, best, isBest }
	showResult: function(over) {
		var result = over.result;
		var outcome = result.lasted ? G().getText('DAILY_LASTED', DAILY.nights) :
			G().getText('DAILY_FELL', over.nights, DAILY.nights);
		showDailyResult(Graphics.layer(), {
			heading: G().getText('DAILY_HEADING', dateText(over.day)),
			outcome: outcome,
			vow: G().getText('DAILY_VOW', vowName(over.vow)),
			rows: [
				{ label: G().getText('KILLED'), count: result.felled, points: result.felled * DAILY.points.felled },
				{ label: G().getText('GATHERED'), count: result.gathered, points: result.gathered * DAILY.points.gathered },
				{ label: G().getText('HEALTH_LEFT'), count: result.health, points: result.health * DAILY.points.health }
			],
			total: G().getText('DAILY_SCORE', result.total),
			best: over.isBest ? G().getText('DAILY_NEW_BEST') : G().getText('DAILY_BEST', over.best.total),
			share: shareText(over.day, over.vow, result, outcome),
			copy: G().getText('DAILY_COPY'),
			copied: G().getText('DAILY_COPIED'),
			copyFailed: G().getText('DAILY_COPY_FAILED'),
			again: G().getText('DAILY_AGAIN'),
			toTitle: G().getText('DAILY_TO_TITLE')
		}, {
			copy: copyText,
			again: function() {
				EventManager.trigger('dailyAgain');
			},
			// The title is where the page starts
			toTitle: function() {
				window.location.reload();
			}
		});
	}
};
