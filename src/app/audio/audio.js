import E from '../eventmanager.js';
import WebAudioProvider from './webaudioprovider.js';
import HtmlAudioProvider from './htmlaudioprovider.js';
import HtmlWebAudioProvider from './htmlwebaudioprovider.js';
import Engine from '../engine.js';
import Options from '../gameoptions.js';

var MUSIC_TIMEOUT = 30000;
// The music waits until a game starts: the title needs none of it, and it is most
// of what there is to download. The day's comes first, for the morning; the night's
// a little later, and the boss's last. Each plays as soon as it has come, if it is
// wanted by then (see the providers).
var MUSIC_ORDER = ['DayMusic', 'NightMusic', 'BossMusic'];
var MUSIC_GAP_MS = 4000;
var noMusic = false;
var musicLoading = false;

var toLoad = 0;
var format = null;
var provider = null;
var playingMusic = false;
var longloadTimer = false;
var playingBossMusic = false;
var CDN_PATH = "";

var sounds = {
	DayMusic: {
		file: 'theme-day',
		parts: 4,
		music: true,
		silentIf: function() {
			return Engine.isNight();
		}
	},
	NightMusic: {
		file: 'theme-night',
		music: true,
		silentIf: function() {
			return !Engine.isNight();
		}
	},
	BossMusic: {
		file: 'theme-boss',
		music: true,
		noPlay: true
	},
	Click: {
		file: 'click'
	},
	TileClick: {
		file: 'tileclick'
	},
	Match: {
		file: 'match-test'
	},
	Blunt: {
		file: 'blunt'
	},
	Slash: {
		file: 'slash'
	},
	BlockUp: {
		file: 'blockup'
	},
	BlockDown: {
		file: 'blockdown'
	},
	Die: {
		file: 'die'
	},
	Shoot: {
		file: 'shoot'
	},
	Open: {
		file: 'open'
	},
	Heal: {
		file: 'heal'
	},
	Bomb: {
		file: 'bomb'
	},
	Equip: {
		file: 'equip'
	},
	Teleport: {
		file: 'teleport'
	},
	TileExplode: {
		file: 'tilexplode'
	},
	Wing: {
		file: 'wing'
	},
	Haste: {
		file: 'haste'
	},
	RefreshBoard: {
		file: 'reset'
	},
	PhaseChange: {
		file: 'phasechange'
	},
	FreezeTime: {
		file: 'freeze'
	},
	LevelUp: {
		file: 'levelup'
	},
	DragonLand: {
		file: 'land'
	},
	DragonRoar: {
		file: 'roar'
	},
	ShootFire: {
		file: 'dshoot'
	},
	ExplodeFire: {
		file: 'fireexplode'
	},
	Charge: {
		file: 'charge'
	},
	Ice: {
		file: 'ice'
	},
	Fire: {
		file: 'fire'
	},
	SegmentExplode: {
		file: 'dexplode'
	},
	DragonExplode: {
		file: 'dannihilate'
	},
	LichSpell: {
		file: 'lichspell'
	}
};

function loadSound(sound) {
	if(format != null) {
		toLoad++;
		provider.load(sound, CDN_PATH, format, loadCallback);
	}
}

// Once a game starts, the music comes in the background; the game does not wait for it
function loadMusic() {
	if(musicLoading || noMusic || provider == null || format == null) {
		return;
	}
	musicLoading = true;
	MUSIC_ORDER.forEach(function(name, i) {
		setTimeout(function() {
			provider.load(sounds[name], CDN_PATH, format, function(file, failed) {
				if(failed) {
					console.log("Loading music " + file + " failed.");
				}
			});
		}, i * MUSIC_GAP_MS);
	});
}

// Browsers keep a page quiet until the player first does something on it: the first
// press or key lets the sound out
function unlockOnFirstGesture() {
	var events = ['pointerdown', 'touchend', 'keydown'];
	var unlock = function() {
		events.forEach(function(type) {
			document.removeEventListener(type, unlock, true);
		});
		if(provider && provider.unlock) {
			provider.unlock();
		}
	};
	events.forEach(function(type) {
		document.addEventListener(type, unlock, true);
	});
}

function loadCallback(file, failed) {
	if(failed) {
		console.log("Loading sound " + file + " failed.");
	}
	toLoad--;
}

function chooseFormat() {
	var a = new Audio();
	if (!!(a.canPlayType && a.canPlayType('audio/ogg;').replace(/no/, ''))) {
		return "ogg";
	}
	if (!!(a.canPlayType && a.canPlayType('audio/mpeg;').replace(/no/, ''))) {
		return "mp3";
	}
	// Shouldn't need more formats
	return null;
}

function getProvider() {
	var p = WebAudioProvider.getInstance();
	if(p == null) {
		p = HtmlAudioProvider.getInstance();
	}
	return p;
}

function crossFade(outSound, inSound, time) {
	provider.crossFade(sounds[outSound], sounds[inSound], time);
}

function startMusic() {
	if(!playingMusic) {
		playingMusic = true;
		GameAudio.play('DayMusic');
		GameAudio.play('NightMusic');
	}
}

function startBossMusic() {
	GameAudio.play('BossMusic');
	// If it's not night time, something is horribly wrong...
	crossFade('NightMusic', 'BossMusic', 500);
	playingBossMusic = true;
}

function changeMusic(isNight) {
	if(playingBossMusic) {
		crossFade('BossMusic', isNight ? 'NightMusic' : 'DayMusic', 500);
		GameAudio.stop('BossMusic');
		playingBossMusic = false;
	} else if(isNight) {
		crossFade('DayMusic', 'NightMusic', 700);
	} else {
		crossFade('NightMusic', 'DayMusic', 700);
	}
}

function getLootSound(loot) {
	switch(loot) {
	case 'healthPotion':
		return 'Heal';
	case 'bomb':
		return 'Bomb';
	case 'equipment':
		return 'Equip';
	}
}

function playLootSound(loot) {
	GameAudio.play(getLootSound(loot));
}

function toggleMute(mute) {
	GameAudio.setMusicVolume( mute ? 0 : Options.get('musicVolume'), true);
	GameAudio.setEffectsVolume( mute ? 0 : Options.get('effectsVolume'), true);
}

var GameAudio = {
	init: function(options) {
		options = options || {};
		if(!provider) {
			try {
				provider = getProvider();
				format = chooseFormat();
				noMusic = !!options.nomusic;
				if(provider != null && format != null) {
					toLoad = 0;
					// Only the sound effects, which are small, before the game can start
					for(var s in sounds) {
						if(!sounds[s].music) {
							loadSound(sounds[s]);
						}
					}
					unlockOnFirstGesture();
				}
			} catch(e) {
				console.error('Failed to init audio. Your browser sucks.');
				return;
			}
		} else {
			crossFade(playingBossMusic ? 'BossMusic' : 'NightMusic', 'DayMusic', 700);
		}
		playingBossMusic = false;

		E.bind('gameLoaded', loadMusic);
		E.bind('dayBreak', startMusic);
		E.bind('pause', function() { toggleMute(true); });
		E.bind('unpause', function() { toggleMute(false); });

		E.bind('tileDrop', GameAudio.play.bind(this, 'TileClick'));
		E.bind('slotChosen', GameAudio.play.bind(this, 'Click'));
		E.bind('setMusicVolume', GameAudio.setMusicVolume);
		E.bind('setEffectsVolume', GameAudio.setEffectsVolume);
		E.bind('phaseChange', changeMusic);
		E.bind('tilesCleared', GameAudio.play.bind(this, 'Match'));
		E.bind('bluntHit', GameAudio.play.bind(this, 'Blunt'));
		E.bind('sharpHit', GameAudio.play.bind(this, 'Slash'));
		E.bind('blockDown', GameAudio.play.bind(this, 'BlockDown'));
		E.bind('blockUp', GameAudio.play.bind(this, 'BlockUp'));
		E.bind('death', GameAudio.play.bind(this, 'Die'));
		E.bind('shoot', GameAudio.play.bind(this, 'Shoot'));
		E.bind('pickupLoot', GameAudio.play.bind(this, 'Open'));
		E.bind('prioritize', GameAudio.play.bind(this, 'BlockUp'));
		E.bind('deprioritize', GameAudio.play.bind(this, 'BlockDown'));
		E.bind('teleport', GameAudio.play.bind(this, 'Teleport'));
		E.bind('lootUsed', playLootSound);
		E.bind('tileExplode', GameAudio.play.bind(this, 'TileExplode'));
		E.bind('flap', GameAudio.play.bind(this, 'Wing'));
		E.bind('haste', GameAudio.play.bind(this, 'Haste'));
		E.bind('refreshBoardSpell', GameAudio.play.bind(this, 'RefreshBoard'));
		E.bind('phaseChangeSpell', GameAudio.play.bind(this, 'PhaseChange'));
		E.bind('freezeTime', GameAudio.play.bind(this, 'FreezeTime'));
		E.bind('levelUp', GameAudio.play.bind(this, 'LevelUp'));
		E.bind('landDragon', GameAudio.play.bind(this, 'DragonLand'));
		E.bind('roar', GameAudio.play.bind(this, 'DragonRoar'));
		E.bind('shootFire', GameAudio.play.bind(this, 'ShootFire'));
		E.bind('explodeFire', GameAudio.play.bind(this, 'ExplodeFire'));
		E.bind('charge', GameAudio.play.bind(this, 'Charge'));
		E.bind('ice', GameAudio.play.bind(this, 'Ice'));
		E.bind('burn', GameAudio.play.bind(this, 'Fire'));
		E.bind('segmentExplode', GameAudio.play.bind(this, 'SegmentExplode'));
		E.bind('dragonExplode', GameAudio.play.bind(this, 'DragonExplode'));
		E.bind('callDragon', startBossMusic.bind(this));
		E.bind('lichSpell', GameAudio.play.bind(this, 'LichSpell'));
		E.bind('shadowSpell', GameAudio.play.bind(this, 'LichSpell'));

		GameAudio.setMusicVolume(Options.get('musicVolume'));
		GameAudio.setEffectsVolume(Options.get('effectsVolume'));

		longloadTimer = setTimeout(function() {
			E.trigger('longLoad');
		}, MUSIC_TIMEOUT);
	},

	isReady: function() {
		if(toLoad <= 0) {
			clearTimeout(longloadTimer);
			return true;
		}
		return false;
	},

	setMusicVolume: function(volume, noSave) {
		!noSave && Options.set('musicVolume', volume);
		provider.setMusicVolume(volume);
	},

	setEffectsVolume: function(volume, noSave) {
		!noSave && Options.set('effectsVolume', volume);
		provider.setEffectsVolume(volume);
	},

	play: function(sound, silent) {
		var s = sounds[sound];
		if(s && provider) {
			provider.play(s, silent);
		}
	},

	stop: function(sound) {
		var s = sounds[sound];
		if(s && provider) {
			provider.stop(sounds[sound]);
		}
	}
};

export default GameAudio;
