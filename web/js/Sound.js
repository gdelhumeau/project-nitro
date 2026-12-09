// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Sound.js
//  Description : The sounds of the game, made on the spot with the Web Audio
//                API : there is no sound file.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

let context = null;

/** The audio context, made at the first sound: browsers only allow it after a key or a click */
function audio() {
	try {
		context ??= new AudioContext();
		if (context.state === "suspended") context.resume();
		return context;
	} catch {
		return null;
	}
}

/** Boing: a pitch which jumps up and wobbles down, like a spring */
export function play_boing() {
	const ac = audio();
	if (!ac) return;
	const now = ac.currentTime;
	const oscillator = ac.createOscillator();
	oscillator.type = "triangle";
	oscillator.frequency.setValueAtTime(140, now);
	oscillator.frequency.exponentialRampToValueAtTime(700, now + 0.06);
	oscillator.frequency.exponentialRampToValueAtTime(180, now + 0.5);
	const vibrato = ac.createOscillator();
	vibrato.frequency.value = 22;
	const depth = ac.createGain();
	depth.gain.value = 40;
	vibrato.connect(depth).connect(oscillator.frequency);
	const volume = ac.createGain();
	volume.gain.setValueAtTime(0.35, now);
	volume.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
	oscillator.connect(volume).connect(ac.destination);
	for (const node of [oscillator, vibrato]) { node.start(now); node.stop(now + 0.6); }
}

/**
* Woof: a short rough bark, a pitch which drops, through a mouth (a band filter). kind "yelp" is higher and shorter (a dog which was hit).
* volume: 0 to 1, from how near the dog is.
*/
export function play_bark(volume = 1, kind = "bark") {
	const ac = audio();
	if (!ac || volume <= 0.02) return;
	const now = ac.currentTime;
	const [from, to, length] = kind === "yelp" ? [900, 500, 0.22] : [320, 170, 0.16];
	const barks = kind === "yelp" ? 1 : 2;
	for (let i = 0; i < barks; ++i) {
		const start = now + i * 0.22;
		const oscillator = ac.createOscillator();
		oscillator.type = "sawtooth";
		oscillator.frequency.setValueAtTime(from * (1 + 0.1 * i), start);
		oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
		const mouth = ac.createBiquadFilter();
		mouth.type = "bandpass";
		mouth.frequency.setValueAtTime(900, start);
		mouth.frequency.exponentialRampToValueAtTime(500, start + length);
		mouth.Q.value = 2;
		const gain = ac.createGain();
		gain.gain.setValueAtTime(0.0001, start);
		gain.gain.exponentialRampToValueAtTime(0.5 * volume, start + 0.015);
		gain.gain.exponentialRampToValueAtTime(0.001, start + length);
		oscillator.connect(mouth).connect(gain).connect(ac.destination);
		oscillator.start(start);
		oscillator.stop(start + length + 0.05);
	}
}

/** Mooo: a low long note which rises a little then sags, with a slow wobble, through a mouth. volume: 0 to 1 */
export function play_moo(volume = 1) {
	const ac = audio();
	if (!ac || volume <= 0.02) return;
	const now = ac.currentTime;
	const oscillator = ac.createOscillator();
	oscillator.type = "sawtooth";
	oscillator.frequency.setValueAtTime(95, now);
	oscillator.frequency.linearRampToValueAtTime(125, now + 0.35);
	oscillator.frequency.linearRampToValueAtTime(80, now + 1.3);
	const wobble = ac.createOscillator();
	wobble.frequency.value = 6;
	const depth = ac.createGain();
	depth.gain.value = 5;
	wobble.connect(depth).connect(oscillator.frequency);
	const mouth = ac.createBiquadFilter();
	mouth.type = "bandpass";
	mouth.Q.value = 3;
	mouth.frequency.setValueAtTime(350, now);
	mouth.frequency.linearRampToValueAtTime(700, now + 0.5);
	mouth.frequency.linearRampToValueAtTime(300, now + 1.3);
	const gain = ac.createGain();
	gain.gain.setValueAtTime(0.0001, now);
	gain.gain.exponentialRampToValueAtTime(0.9 * volume, now + 0.12);
	gain.gain.setValueAtTime(0.9 * volume, now + 0.9);
	gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
	oscillator.connect(mouth).connect(gain).connect(ac.destination);
	for (const node of [oscillator, wobble]) { node.start(now); node.stop(now + 1.5); }
}

/** Boom: a burst of noise which gets duller, over a low thump which falls */
export function play_explosion() {
	const ac = audio();
	if (!ac) return;
	const now = ac.currentTime;
	const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.0), ac.sampleRate);
	const data = noise.getChannelData(0);
	for (let i = 0; i < data.length; ++i) data[i] = Math.random() * 2 - 1;
	const source = ac.createBufferSource();
	source.buffer = noise;
	const filter = ac.createBiquadFilter();
	filter.type = "lowpass";
	filter.frequency.setValueAtTime(2500, now);
	filter.frequency.exponentialRampToValueAtTime(120, now + 0.9);
	const burst = ac.createGain();
	burst.gain.setValueAtTime(0.6, now);
	burst.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
	source.connect(filter).connect(burst).connect(ac.destination);
	source.start(now);
	const thump = ac.createOscillator();
	thump.type = "sine";
	thump.frequency.setValueAtTime(110, now);
	thump.frequency.exponentialRampToValueAtTime(30, now + 0.5);
	const low = ac.createGain();
	low.gain.setValueAtTime(0.7, now);
	low.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
	thump.connect(low).connect(ac.destination);
	thump.start(now);
	thump.stop(now + 0.6);
}

/** Fssh: a rocket leaves, a burst of noise which rises then fades */
export function play_rocket() {
	const ac = audio();
	if (!ac) return;
	const now = ac.currentTime;
	const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
	const data = noise.getChannelData(0);
	for (let i = 0; i < data.length; ++i) data[i] = Math.random() * 2 - 1;
	const source = ac.createBufferSource();
	source.buffer = noise;
	const filter = ac.createBiquadFilter();
	filter.type = "bandpass";
	filter.frequency.setValueAtTime(600, now);
	filter.frequency.exponentialRampToValueAtTime(3000, now + 0.4);
	const volume = ac.createGain();
	volume.gain.setValueAtTime(0.35, now);
	volume.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
	source.connect(filter).connect(volume).connect(ac.destination);
	source.start(now);
}

/** Plouf : a burst of noise which gets duller, and a low drop in pitch */
export function play_splash() {
	const ac = audio();
	if (!ac) return;
	const now = ac.currentTime;

	const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
	const data = noise.getChannelData(0);
	for (let i = 0; i < data.length; ++i) data[i] = Math.random() * 2 - 1;
	const source = ac.createBufferSource();
	source.buffer = noise;
	const filter = ac.createBiquadFilter();
	filter.type = "lowpass";
	filter.frequency.setValueAtTime(3000, now);
	filter.frequency.exponentialRampToValueAtTime(250, now + 0.5);
	const splash = ac.createGain();
	splash.gain.setValueAtTime(0.5, now);
	splash.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
	source.connect(filter).connect(splash).connect(ac.destination);
	source.start(now);

	const drop = ac.createOscillator();
	drop.type = "sine";
	drop.frequency.setValueAtTime(260, now);
	drop.frequency.exponentialRampToValueAtTime(60, now + 0.3);
	const body = ac.createGain();
	body.gain.setValueAtTime(0.4, now);
	body.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
	drop.connect(body).connect(ac.destination);
	drop.start(now);
	drop.stop(now + 0.4);
}
