var context = null;
var musicVolume = null;
var effectsVolume = null;

function createSoundSource(sound, partNum) {
	var source = context.createBufferSource();
	if(sound.partsBuffer) {
		sound.playingPart = partNum;
		source.buffer = sound.partsBuffer[sound.playingPart];
		if(partNum < sound.parts - 1) {
			// Play the next part
			source.onended = function() {
				WebAudioProvider.play(sound, partNum + 1);
			};
		} else {
			if(sound.music) {
				// Loop
				source.onended = function() {
					WebAudioProvider.play(sound, 0);
				};
			}
		}
	} else {
		source.buffer = sound.buffer;
	}
	if(sound.music) {
		if(!sound.partsBuffer) {
			source.loop = true;
		}
		sound.volume = context.createGain();
		sound.volume.gain.value = 1;
		sound.volume.connect(musicVolume);
		source.connect(sound.volume);
	} else {
		source.connect(effectsVolume);
	}
	return source;
}

function isSoundReady(sound) {
	return (sound.parts && sound.partsBuffer && sound.partsBuffer[sound.playingPart || 0]) || sound.buffer;
}

// A sound, or one part of a long piece of music, is ready. Music comes in its own
// time, so it may have been asked to play already: it starts now if it was waiting
// on this part, and only then (the day's music comes in four parts, and must not
// start over as each of the others comes).
function soundLoaded(sound, callback, partNum) {
	if(sound.music && sound.playRequested && (sound.playingPart || 0) == (partNum || 0)) {
		sound.playRequested = false;
		WebAudioProvider.play(sound, partNum);
	}
	callback(sound.file);
}

function loadSound(sound, basePath, format, callback, partNum) {
	basePath = basePath || "";
	var request = new XMLHttpRequest();
	var isPart = partNum != null;
	if(isPart) {
		sound.partsBuffer = sound.partsBuffer || [];
	}
	request.open("GET", basePath + "audio/" + sound.file + (isPart ? "-" + partNum : "") + "." + format, true);
	request.responseType = "arraybuffer";
	// A sound that cannot come (offline, and never kept) is given up at once, so that
	// the game does not wait for it
	var failed = function() {
		callback(sound.file, true);
	};
	request.onload = function() {
		if(request.status >= 400) {
			failed();
			return;
		}
		context.decodeAudioData(request.response, function(buffer) {
			if(isPart) {
				sound.partsBuffer[partNum] = buffer;
			} else {
				sound.buffer = buffer;
			}
			soundLoaded(sound, callback, isPart ? partNum : null);
		}, failed);
	};
	request.onerror = failed;
	request.send();
}

var WebAudioProvider = {
	getInstance: function() {
		if(typeof AudioContext !== 'undefined') {
			context = new AudioContext();
		} else if(typeof webkitAudioContext !== 'undefined') {
			context = new webkitAudioContext();
		} else {
			return null;
		}
		
		musicVolume = context.createGain();
		musicVolume.connect(context.destination);
		effectsVolume = context.createGain();
		effectsVolume.connect(context.destination);
		return WebAudioProvider;
	},
	
	load: function(sound, basePath, format, callback) {
		
		if(sound.parts != null) {
			for(var i = 0; i < sound.parts; i++) {
				(function(partNum) {
					setTimeout(function() {
//							console.log('loading part ' + partNum);
						loadSound(sound, basePath, format, callback, partNum);
					}, i * 3000);
				})(i);
			}
		} else {
			loadSound(sound, basePath, format, callback);
		}
	},
	
	play: function(sound, partNum) {
		sound.playingPart = partNum || 0;
		if(isSoundReady(sound)) {
			var source = sound.currentSource = createSoundSource(sound, sound.playingPart);
			if(sound.silentIf && sound.silentIf() && sound.volume != null) {
				sound.volume.gain.value = 0;
			}
			source.start(0);
		} else {
//				console.log('play requested for ' + sound.file + ' part ' + partNum);
			sound.playRequested = true;
		}
	},
	
	// Music asked to stop before it came does not start when it comes
	stop: function(sound) {
		sound.playRequested = false;
		if(sound.currentSource) {
			sound.currentSource.stop(0);
		}
	},

	// The page may start out quiet until the player does something on it
	unlock: function() {
		if(context && context.state == 'suspended') {
			context.resume();
		}
	},
	
	setMusicVolume: function(v) {
		if(musicVolume) {
			musicVolume.gain.value = v;
		}
	},
	
	setEffectsVolume: function(v) {
		if(effectsVolume) {
			effectsVolume.gain.value = v;
		}
	},
	
	// One piece of music fades out as another fades in. Music comes in its own time,
	// so either may not be playing yet: the one that is fades all the same, and the
	// other starts as loud as the time of day has it (see silentIf).
	crossFade: function(outSound, inSound, time) {
		var fadesOut = isSoundReady(outSound) && outSound.volume != null;
		var fadesIn = isSoundReady(inSound) && inSound.volume != null;
		(function fade() {
			var more = false;
			if(fadesOut) {
				outSound.volume.gain.value = Math.max(0, outSound.volume.gain.value - 0.1);
				more = outSound.volume.gain.value > 0;
			}
			if(fadesIn) {
				inSound.volume.gain.value = Math.min(1, inSound.volume.gain.value + 0.1);
				more = more || inSound.volume.gain.value < 1;
			}
			if(more) {
				setTimeout(fade, time / 10);
			}
		})();
	}
};
export default WebAudioProvider;
