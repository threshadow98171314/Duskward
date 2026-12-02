var musicElements = [];
var effectsElements = [];
var musicVolume = 1;
var timeout = 30000;

var HtmlAudioProvider = {
		getInstance: function() {
			return HtmlAudioProvider;
		},
		
		load: function(sound, basePath, format, callback) {
			basePath = basePath || "";
			sound.data = new Audio(basePath + "audio/" + sound.file + "." + format);
                if(sound.music) {
                	// Music comes once a game has started, as loud as the player has it by then
                	sound.data.loop = true;
                	sound.data.volume = musicVolume;
                	musicElements.push(sound);
                } else {
                	effectsElements.push(sound);
                }
                var failed = setTimeout(function() {
                	sound.data = null;
                	callback(sound.file, true);
                }, timeout);
                sound.data.addEventListener('canplaythrough', function() {
                	clearTimeout(failed);
                	callback(sound.file);
                	// Music asked to play before it came starts now
                	if(sound.playRequested) {
                		sound.playRequested = false;
                		HtmlAudioProvider.play(sound);
                	}
                });
		},

		play: function(sound) {
			if(sound.music && !sound.data) {
				sound.playRequested = true;
			}
			if(sound.data) {
				if(sound.silentIf && sound.silentIf()) {
					sound.data.fadedOut = true;
					sound.data.volume = 0;
				}
				
				if(sound.music) {
					sound.data.play();
				} else {
					var s = sound.data.cloneNode();
					s.volume = sound.data.volume;
					s.fadedOut = sound.data.fadedOut;
					s.play();
				}
			}
		},
		
		stop: function(sound) {
			sound.playRequested = false;
			if(sound.data) {
				sound.data.pause();
			}
		},

		// A sound that never came has nothing to turn up or down
		setMusicVolume: function(v) {
			musicVolume = v;
			musicElements.forEach(function(a) {
				if(!a.data) {
					return;
				}
				if(a.data.fadedOut) {
					a.data.volume = 0;
				} else {
					a.data.volume = v;
				}
			});
		},

		setEffectsVolume: function(v) {
			effectsElements.forEach(function(a) {
				if(a.data) {
					a.data.volume = v;
				}
			});
		},
		
		// Music comes in its own time: one not loaded yet has nothing to fade, and one
		// to fade in from nothing simply comes in at the volume set
		crossFade: function(outSound, inSound, time) {
			if(!outSound.data || !inSound.data) {
				if(inSound.data) {
					inSound.data.fadedOut = false;
					inSound.data.volume = musicVolume;
				}
				if(outSound.data) {
					outSound.data.fadedOut = true;
					outSound.data.volume = 0;
				}
				return;
			}
			outSound.data.fadedOut = true;
			inSound.data.fadedOut = false;
			var step = musicVolume / 10;
			(function fade() {
				var outVal = outSound.data.volume - step;
				outVal = outVal < 0 ? 0 : outVal;
				outSound.data.volume = outVal;
				var inVal = inSound.data.volume + step;
				inVal = inVal > 1 ? 1 : inVal;
				inSound.data.volume  = inVal;
				
				if(outVal > 0) {
					setTimeout(fade, time / 10);
				}
			})();
		}
};
export default HtmlAudioProvider;
