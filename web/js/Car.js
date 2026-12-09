// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Car.js
//  Description : Car Class
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { Vec2, Box, RevoluteJoint, PrismaticJoint } from "../vendor/planck.mjs";
import { CL_KEY_UP, CL_KEY_DOWN, CL_KEY_LEFT, CL_KEY_RIGHT } from "./clanlib.js";
import { TireTrack, TireTrackManager } from "./TireTrack.js";
import { SafePlaces } from "./SafePlaces.js";

/** 20 degrees in the C++ game, which turned too wide in the browser */
export const WHEEL_MAX_ROTATION = 22 * Math.PI / 180;

/** Slowly the wheels turn more: up to this much more than WHEEL_MAX_ROTATION when still, going down to nothing at SLOW_SPEED (m/s) */
const SLOW_LOCK_BONUS = 0.9;
const SLOW_SPEED = 22;

/** How much more the wheels turn at this speed (m/s): 1 at a good speed, up to 1 + SLOW_LOCK_BONUS when slow, so the turning circle is smaller */
export function steering_lock(speed) {
	const slow = Math.max(0, 1 - speed / SLOW_SPEED);
	return 1 + SLOW_LOCK_BONUS * slow * slow * (3 - 2 * slow);
}
// The car starts at 30 m, 30 m (y goes up in the physics world), facing the right of the screen
const START_POSITION = Vec2(30, -30);
const START_ANGLE = -Math.PI / 2;
const SEUIL_SENSIBILITE_JOYSTICK = 0.5;
const ENGINE_FORCE = 340;
/** The turbo: the engine pushes this many times harder, even with no gas */
const BOOST_FACTOR = 1.7;
const BRAKE_FORCE = 500;
/**
* Drifting: the rear wheels keep this part of their sideways speed at each step when the driver lets them slide
* (drift 1; the front wheels still grip), so the tail swings out and the car goes through the bend sideways.
*/
const DRIFT_SIDEWAYS_KEPT = 0.985;
/** Oil: a wheel keeps this part of its sideways speed at each step, instead of none (a tire grips) */
const OIL_SIDEWAYS_KEPT = 0.9995;
/** Oil: with every wheel on it the car coasts (the damping of its body is this part of the usual one), and the engine and the brakes bite this much */
const OIL_DAMPING = 0.08;
const OIL_TRACTION = 0.3;
/**
* As in the original game, oil makes the car spin: with every wheel on it nothing slows the turning down,
* and a car which comes in fast gets a kick (rad/s, in full at 40 m/s) which makes it go round, 360 degrees
* and more, while it slides. A car which comes in slowly (under 10 m/s) just slides: no spin.
*/
const OIL_SPIN_FROM = 4;
const OIL_SPIN_FULL = 25;
const OIL_ANGULAR_DAMPING = 0.05;
const OIL_SPIN = 12;
/** The tires stay slick this long after they leave the oil (s), as the oil is on them */
const OIL_SLICK_TIME = 0.9;
/** Spring: the car is thrown away from it, at this speed (m/s) at least or 1.2 times its own, and it can be thrown again after a moment */
const SPRING_SPEED = 34;
/** A tire starts to slide sideways above this speed (m/s), and leaves a trace when it slides sideways faster than SLIDE_TRACE (m/s, after the grip) */
const SLIDE_SPEED = 20;
const SLIDE_TRACE = 2;
const SPRING_PAUSE = 0.4;
const SPRING_SPIN = 7;
/** Mud: each wheel in it is pulled back with this force for each m/s of its speed */
const MUD_DRAG = 9;
/** A wheel which leaves the mud keeps it: it wears off after this many metres */
const MUD_CARRY_DISTANCE = 18;
/** A brown track every so many metres, with this opacity when the wheel is all dirty */
const MUD_TRACK_SPACING = 0.5;
const MUD_TRACK_ALPHA = 0.85;

export class Car {

	constructor() {
		this._p_car_resources = null;
		this._viewpoint = () => this.get_position();
		this._hidden = false;
		this._alpha = 1;
		this._traction = 0;
		this._brake = 0;
		this._wheel_rotation = 0;
		this._turn = 0;
		this._is_turning = false;
		/** How long the turbo goes on (s) */
		this._boost = 0;
		/** How long the tires are still slick from the oil (s) */
		this._slick = 0;
		/** How much the rear wheels slide, 0 to 1 (see drive) */
		this._drift = 0;
		this.tire_tracks_fl = new TireTrackManager();
		this.tire_tracks_fr = new TireTrackManager();
		this.tire_tracks_rl = new TireTrackManager();
		this.tire_tracks_rr = new TireTrackManager();
		this._engine = null;
		this._in_water = false;
		this._safe_places = new SafePlaces();
		/** How dirty each wheel is, from 0 to 1, and the distance it ran since its last brown track */
		this._mud = [0, 0, 0, 0];
		this._mud_run = [0, 0, 0, 0];
		this._spring_pause = 0;
		this._bounce = null;
		this._on_oil = false;
	}

	_tire_tracks() {
		return [this.tire_tracks_fl, this.tire_tracks_fr, this.tire_tracks_rl, this.tire_tracks_rr];
	}

	init(trace_sprite) {
		for (const manager of this._tire_tracks()) manager.init(trace_sprite);
	}

	set_resources(resources) { this._p_car_resources = resources; }

	/**
	* Where the tracks of this car are looked at from, as a function which gives a point of the physics world: they are
	* forgotten and not drawn when they are far from it. The screen follows one car, so the other cars give the position of
	* that one: their tracks stay as long as the player can see them, wherever they are now. By default it is the car itself.
	*/
	set_viewpoint(viewpoint) { this._viewpoint = viewpoint; }

	/** Wipe the tracks of the car (it starts again) */
	clear_tracks() {
		for (const manager of this._tire_tracks()) manager.tracks = [];
	}

	/** start : where the car starts and where it goes back to ({ position, angle }, the usual start by default) */
	init_physics(physics_engine, { position = START_POSITION, angle = START_ANGLE } = {}) {
		this._start = { position: Vec2.clone(position), angle };
		this._engine = physics_engine;
		const world = physics_engine.get_world();

		// CAR BODY
		const body = world.createBody({
			type: "dynamic", position: Vec2.clone(position), angle,
			angularDamping: 1, linearDamping: 1
		});
		body.createFixture({ shape: new Box(1.7, 2.5), density: 1, friction: 1 });
		physics_engine.add_box(body, 1.7, 2.5, "red");
		this._p_body = body;

		// WHEELS
		this._wheels = [];
		const wheel = (x, y, half_width) => {
			const result = world.createBody({
				type: "dynamic", position: Vec2.clone(body.getWorldPoint(Vec2(x, y))), angle
			});
			this._wheels.push({ body: result, offset: Vec2(x, y) });
			result.createFixture({ shape: new Box(half_width, 0.5), density: 1 });
			physics_engine.add_box(result, half_width, 0.5, "red");
			return result;
		};

		// FRONT WHEELS : a motor turns them
		const steering = { enableMotor: true, maxMotorTorque: 100, enableLimit: false };
		const front = (p_wheel) =>
			world.createJoint(new RevoluteJoint(steering, body, p_wheel, p_wheel.getWorldCenter()));
		// -1.7 and 1.6 in the C++ game : the car turned more to the right
		this._p_wheel_front_left = wheel(-1.65, 1.1, 0.2);
		this._p_joint_left = front(this._p_wheel_front_left);
		this._p_wheel_front_right = wheel(1.65, 1.1, 0.2);
		this._p_joint_right = front(this._p_wheel_front_right);

		// REAR WHEELS : fixed
		const fixed = { enableLimit: true, lowerTranslation: 0, upperTranslation: 0 };
		const rear = (p_wheel) =>
			world.createJoint(new PrismaticJoint(fixed, body, p_wheel, p_wheel.getWorldCenter(), Vec2(1, 0)));
		this._p_wheel_rear_left = wheel(-2.0, -1.6, 0.3);
		rear(this._p_wheel_rear_left);
		this._p_wheel_rear_right = wheel(2.0, -1.6, 0.3);
		rear(this._p_wheel_rear_right);
	}

	/** Put the car somewhere (the start by default) : still, with the wheels at their place */
	reset(position = this._start.position, angle = this._start.angle) {
		this._p_body.setTransform(Vec2.clone(position), angle);
		this._safe_places.clear();
		this._in_water = false;
		this._spring_pause = 0;
		this._bounce = null;
		this._on_oil = false;
		this._mud = [0, 0, 0, 0];
		this._mud_run = [0, 0, 0, 0];
		const bodies = [this._p_body, ...this._wheels.map(({ body }) => body)];
		for (const body of bodies) {
			body.setLinearVelocity(Vec2(0, 0));
			body.setAngularVelocity(0);
		}
		for (const { body, offset } of this._wheels) body.setTransform(this._p_body.getWorldPoint(offset), angle);
	}

	/** A car which is not active is not in the world: nothing hits it, it does not move (a car which is only there when it is asked for) */
	/** A hidden car is not drawn (it blew up); alpha, from 0 to 1, makes it transparent (it comes back) */
	set_hidden(hidden) { this._hidden = hidden; }

	get hidden() { return this._hidden; }

	set_alpha(alpha) { this._alpha = alpha; }

	set_active(active) {
		for (const body of [this._p_body, ...this._wheels.map(({ body }) => body)]) body.setActive(active);
	}

	/** True when the middle of the car is in the water (as of the last step) */
	is_in_water() { return this._in_water; }

	/**
	* The car fell in the water : it goes back where it was a moment ago, still.
	* Returns the place where it fell, in the physics world.
	*/
	recover() {
		const fell_at = Vec2.clone(this._p_body.getPosition());
		const place = this._safe_places.oldest();
		this.reset(place ? Vec2(place.x, place.y) : this._start.position, place ? place.angle : this._start.angle);
		return fell_at;
	}

	/** The speed of the car to its side, in m/s : what slides */
	get_sideways_speed() { return this._p_body.getLocalVector(this._p_body.getLinearVelocity()).x; }

	get_position() { return this._p_body.getPosition(); }

	get_angle() { return this._p_body.getAngle(); }

	get_speed() { return this._p_body.getLinearVelocity().length(); }

	/** The velocity of the car in the physics world, in m/s: { x, y } */
	get_velocity() { return this._p_body.getLinearVelocity(); }

	/** How fast the car turns, in radians a second, anticlockwise */
	get_angular_velocity() { return this._p_body.getAngularVelocity(); }

	/** Car events (inputs) */
	events(ic) {
		const keyboard = ic.get_keyboard();
		let key_left = keyboard.get_keycode(CL_KEY_LEFT);
		let key_right = keyboard.get_keycode(CL_KEY_RIGHT);
		let key_up = keyboard.get_keycode(CL_KEY_UP);
		let key_down = keyboard.get_keycode(CL_KEY_DOWN);

		// MANAGING JOYSTICK
		if (ic.get_joystick_count() > 0) {
			const joystick = ic.get_joystick();
			key_left = key_left || joystick.get_axis(0) < -SEUIL_SENSIBILITE_JOYSTICK;
			key_right = key_right || joystick.get_axis(0) > SEUIL_SENSIBILITE_JOYSTICK;
			key_up = key_up || joystick.get_keycode(1);
			key_down = key_down || joystick.get_keycode(0);
		}

		// ENGINE : the keys give everything, the stick of a touch screen as much as
		// it is pushed up (forward) or down (brake, then reverse)
		const throttle = ic.get_throttle();
		// TURNING : the keys turn fully, the stick of a touch screen as far as it
		// is pushed. 1 is full left.
		let steering = -ic.get_stick();
		if (key_left) steering = 1;
		else if (key_right) steering = -1;
		this.drive({
			gas: key_up ? 1 : Math.max(0, throttle),
			brake: key_down ? 1 : Math.max(0, -throttle),
			steering
		});
	}

	/**
	* The controls, from a keyboard or a stick (see events) or from a driver which is not a person (see
	* Driver.js): gas and brake from 0 to 1 (the brake backs the car up once it is still), steering from -1
	* (full right) to 1 (full left).
	*/
	drive({ gas = 0, brake = 0, steering = 0, drift = 0 }) {
		this._drift = Math.max(0, Math.min(1, drift));
		this._traction = ENGINE_FORCE * Math.max(0, Math.min(1, gas));
		this._brake = BRAKE_FORCE * Math.max(0, Math.min(1, brake));
		const turn = Math.max(-1, Math.min(1, steering));
		this._turn = turn;
		this._wheel_rotation = turn * WHEEL_MAX_ROTATION;
		this._is_turning = turn !== 0;
	}

	update_physics(delta_time) {
		// WHAT EACH WHEEL RUNS ON: with oil under them the engine and the brakes bite less, and the car coasts
		const surfaces = this._wheels.map(({ body }) => this._engine.surface_at(body.getPosition()));
		const oil = surfaces.filter((surface) => surface === "oil").length / surfaces.length;
		this._p_body.setLinearDamping(1 - (1 - OIL_DAMPING) * oil);
		this._p_body.setAngularDamping(1 - (1 - OIL_ANGULAR_DAMPING) * oil);
		this._spin_on_oil(oil >= 0.5);
		this._slick = oil >= 0.5 ? OIL_SLICK_TIME : Math.max(0, this._slick - delta_time);
		this._boost = Math.max(0, this._boost - delta_time);
		const traction = this._boost > 0 ? ENGINE_FORCE * BOOST_FACTOR : this._traction;
		const force = Vec2(0, (traction - this._brake) * (1 - (1 - OIL_TRACTION) * oil));
		const front_wheels = [this._p_wheel_front_left, this._p_wheel_front_right];

		// APPLYING FORCE WITH DIFFERENTIAL
		const angle = this._p_joint_left.getJointAngle();
		if (this._is_turning && angle !== 0) {
			for (const wheel of front_wheels) {
				wheel.applyForce(wheel.getWorldVector(force), wheel.getWorldCenter(), true);
			}
		} else {
			// FORWARD
			this._p_body.applyForce(Vec2.mul(this._p_body.getWorldVector(force), 2),
				this._p_body.getWorldCenter(), true);
		}

		// WHAT THE CAR RUNS ON : each wheel has its own zone ; the car falls when its middle is in the water
		const tracks = [this.tire_tracks_fl, this.tire_tracks_fr, this.tire_tracks_rl, this.tire_tracks_rr];
		this._wheels.forEach(({ body }, i) => {
			const surface = surfaces[i];
			if (surface === "mud") {
				body.applyForce(Vec2.mul(body.getLinearVelocity(), -MUD_DRAG), body.getWorldCenter(), true);
			}
			this._dirty_wheel(i, body, surface === "mud", delta_time, tracks[i]);
			// TIRE GRIP
			this._kill_orthogonal_velocity(body, delta_time, tracks[i], surface === "oil" || this._slick > 0, i >= 2 ? this._drift : 0);
		});
		this._check_spring(delta_time);
		this._in_water = this._engine.surface_at(this._p_body.getPosition()) === "water";
		if (!this._in_water) {
			const { x, y } = this._p_body.getPosition();
			this._safe_places.update(delta_time, { x, y, angle: this._p_body.getAngle() });
		}

		// TIRE TRACES
		for (const manager of this._tire_tracks()) manager.update(this._viewpoint());

		// STEERING
		// The slower the car, the more the wheels turn
		this._wheel_rotation = this._turn * WHEEL_MAX_ROTATION * steering_lock(this.get_speed());
		for (const joint of [this._p_joint_left, this._p_joint_right]) {
			joint.setMotorSpeed((this._wheel_rotation - joint.getJointAngle()) * 10);
		}
	}

	/** The car gets on the oil: if it is going fast it is set spinning, the way it was turning (or sliding) */
	_spin_on_oil(on_oil) {
		const entering = on_oil && !this._on_oil;
		this._on_oil = on_oil;
		const speed = this.get_speed();
		if (!entering || speed <= OIL_SPIN_FROM) return;
		const turning = Math.sign(this._wheel_rotation);
		const way = turning || Math.sign(-this.get_sideways_speed()) || 1;
		this._p_body.setAngularVelocity(this._p_body.getAngularVelocity() + way * OIL_SPIN * Math.min(1, (speed - OIL_SPIN_FROM) / (OIL_SPIN_FULL - OIL_SPIN_FROM)));
	}

	/** The car hits a spring: it is thrown away from it, hard, and spins */
	_check_spring(delta_time) {
		this._spring_pause = Math.max(0, this._spring_pause - delta_time);
		if (this._spring_pause > 0) return;
		const parts = [this._p_body, ...this._wheels.map(({ body }) => body)];
		const hit = parts.map((body) => this._engine.zone_hit_at(body.getPosition())).find((found) => found?.type === "spring");
		if (hit) this.throw_from(hit.x, hit.y);
	}

	/** Thrown away from a point (physics world), as by a spring: hard, spinning; not again for a moment. A dog does it too. */
	throw_from(hit_x, hit_y) {
		if (this._spring_pause > 0) return false;
		const parts = [this._p_body, ...this._wheels.map(({ body }) => body)];
		const hit = { x: hit_x, y: hit_y };
		const { x, y } = this._p_body.getPosition();
		let [dx, dy] = [x - hit.x, y - hit.y];
		const length = Math.hypot(dx, dy);
		// In the middle of the spring: back where it came from
		if (length < 1e-6) [dx, dy] = [-Math.sin(this._p_body.getAngle()), -Math.cos(this._p_body.getAngle())];
		else [dx, dy] = [dx / length, dy / length];
		const speed = Math.max(SPRING_SPEED, this.get_speed() * 1.2);
		const away = Vec2(dx * speed, dy * speed);
		for (const body of parts) body.setLinearVelocity(away);
		// It spins, one way or the other according to the side which was hit
		const spin = SPRING_SPIN * Math.sign(Math.sin(this._p_body.getAngle()) * dx + Math.cos(this._p_body.getAngle()) * dy || 1);
		this._p_body.setAngularVelocity(spin);
		this._spring_pause = SPRING_PAUSE;
		this._bounce = { x: hit.x, y: hit.y };
		return true;
	}

	/** The turbo for so many seconds */
	boost(seconds) { this._boost = Math.max(this._boost, seconds); }

	get boosting() { return this._boost > 0; }

	/** Added to the speed of the car (m/s, physics world): a harpoon pulls with it */
	add_velocity(dx, dy) {
		for (const body of [this._p_body, ...this._wheels.map(({ body: wheel }) => wheel)]) {
			const v = body.getLinearVelocity();
			body.setLinearVelocity(Vec2(v.x + dx, v.y + dy));
		}
	}

	/** Where the car was thrown by a spring since this was last asked (physics world), or null */
	take_bounce() {
		const bounce = this._bounce;
		this._bounce = null;
		return bounce;
	}

	/** A wheel in the mud gets dirty, one which has left it gets clean along the road; a dirty wheel leaves brown tracks */
	_dirty_wheel(i, body, in_mud, delta_time, tracks) {
		const speed = body.getLinearVelocity().length();
		this._mud[i] = in_mud ? 1 : Math.max(0, this._mud[i] - speed * delta_time / MUD_CARRY_DISTANCE);
		if (this._mud[i] <= 0 || speed < 1) return;
		this._mud_run[i] += speed * delta_time;
		if (this._mud_run[i] < MUD_TRACK_SPACING) return;
		this._mud_run[i] = 0;
		tracks.add(new TireTrack(body.getPosition(), MUD_TRACK_ALPHA * this._mud[i], true));
	}

	/** A tire doesn't slide sideways, except at high speed */
	_kill_orthogonal_velocity(body, delta_time, tracks, on_oil = false, drift = 0) {
		const local_velocity = Vec2.clone(body.getLocalVector(body.getLinearVelocity()));
		if (drift > 0 && !on_oil) {
			// A rear wheel which slides: the sideways speed fades slowly, and the tire leaves its mark
			local_velocity.x *= 1 - drift * (1 - DRIFT_SIDEWAYS_KEPT);
			if (Math.abs(local_velocity.x) > 4) tracks.add(new TireTrack(body.getPosition(), Math.min(1, Math.abs(local_velocity.x) / 12)));
		} else if (on_oil) {
			// A tire doesn't grip: the sideways speed fades slowly, and it leaves no trace
			local_velocity.x *= OIL_SIDEWAYS_KEPT;
		} else if (local_velocity.length() > SLIDE_SPEED && delta_time > 0) {
			local_velocity.x *= 35 * delta_time;
			if (Math.abs(local_velocity.x) > SLIDE_TRACE) {
				tracks.add(new TireTrack(body.getPosition(), Math.min(1, Math.abs(local_velocity.x) / (3 * SLIDE_TRACE))));
			}
		} else {
			local_velocity.x = 0;
		}
		body.setLinearVelocity(body.getWorldVector(local_velocity));
	}

	draw_tire_tracks(gc, scroll_x, scroll_y) {
		for (const manager of this._tire_tracks()) manager.draw(gc, scroll_x, scroll_y, this._viewpoint());
	}

	/** x, y : position of the car on the screen */
	draw(gc, x, y) {
		if (this._hidden) return;
		const { body, wheel } = this._p_car_resources;
		body.set_alpha(this._alpha);
		wheel.set_alpha(this._alpha);
		body.set_angle(-this._p_body.getAngle());
		body.draw(gc, x, y);

		wheel.set_angle(-this._p_wheel_front_left.getAngle());
		for (const offset of [Vec2(-17, 11), Vec2(16, 11)]) {
			const position = this._p_body.getWorldVector(offset);
			wheel.draw(gc, x + position.x, y - position.y);
		}
	}
}
