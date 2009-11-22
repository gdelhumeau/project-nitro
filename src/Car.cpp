// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Car.cpp
//  Description : Car Class
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include <Box2D.h>
#include "Car.h"
#include "Tools.h"
#include "PhysicsEngine/Box.h"
#include "Memory.h"
#include <cmath>

/************************************************************************/
/* Constants                                                            */
/************************************************************************/
static const CL_Angle WHEEL_MAX_ROTATION(20.0f, cl_degrees);
static const float SEUIL_SENSIBILITE_JOYSTICK = 0.5f;
static const float ENGINE_FORCE = 700.0f;
static const float BRAKE_FORCE = 500.0f;

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
Car::Car()
{
	_wheel_rotation.set_degrees(0);
	_p_body = NULL;
	_p_car_resources = NULL;
	_p_joint_left = NULL;
	_p_joint_right = NULL;
	_p_wheel_front_left = NULL;
	_p_wheel_front_right = NULL;
	_p_wheel_rear_left = NULL;
	_p_wheel_rear_right = NULL;
	_p_font = NULL;
	_brake = 0;
	_traction = 0;
	_is_turning = false;
}

/************************************************************************/
/* Destructor                                                           */
/************************************************************************/
Car::~Car()
{
	if(_p_font)
	{
		my_delete(_p_font);
	}
}

/************************************************************************/
/* Init                                                                 */
/************************************************************************/
void Car::init(Screen & screen)
{
	_tire_tracks_fl.init(screen);
	_tire_tracks_fr.init(screen);
	_tire_tracks_rl.init(screen);
	_tire_tracks_rr.init(screen);
}

/************************************************************************/
/* Init Physics                                                         */
/************************************************************************/
void Car::init_physics(PhysicsEngine & physics_engine)
{
	// CAR BODY
	b2BodyDef body_def;
	body_def.position.Set(30, -30);	
	body_def.angle = -b2_pi / 2;
	body_def.angularDamping = 1;
	body_def.linearDamping = 1;
	_p_body = physics_engine.get_world()->CreateBody(&body_def);
	
	b2PolygonDef shape_def;
	shape_def.SetAsBox(1.7f, 2.5f);
	shape_def.density = 1.0f;
	shape_def.friction = 1.0f;

	_p_body->CreateShape(&shape_def);
	_p_body->SetMassFromShapes();
	physics_engine.add_box(Box(_p_body, 1.7f, 2.5f, CL_Colorf::red));

	// WHEELS
	b2BodyDef wheel_def;
	b2PolygonDef wheel_shape_def;	
	b2RevoluteJointDef wheel_joint_def;
	wheel_def.angle = -b2_pi / 2.0f;
	wheel_shape_def.SetAsBox(0.2f, 0.5f);
	wheel_shape_def.density = 1;
	wheel_joint_def.enableMotor = true;
	wheel_joint_def.maxMotorTorque = 100;
	wheel_joint_def.enableLimit = false;
	wheel_joint_def.lowerAngle = -WHEEL_MAX_ROTATION.to_radians();
	wheel_joint_def.upperAngle = WHEEL_MAX_ROTATION.to_radians();

	// LEFT FRONT WHEEL
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(-17.0f/10.0f, 11.0f/10.0f));	
	_p_wheel_front_left = physics_engine.get_world()->CreateBody(&wheel_def);	
	_p_wheel_front_left->CreateShape(&wheel_shape_def);
	_p_wheel_front_left->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_front_left, 0.2f, 0.5f, CL_Colorf::red));	
	wheel_joint_def.Initialize(_p_body, _p_wheel_front_left, _p_wheel_front_left->GetWorldCenter());	
	_p_joint_left = (b2RevoluteJoint*)physics_engine.get_world()->
		CreateJoint(&wheel_joint_def);

	// RIGHT FRONT WHEEL
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(16.0f/10.0f, 11.0f/10.0f));
	_p_wheel_front_right = physics_engine.get_world()->CreateBody(&wheel_def);
	_p_wheel_front_right->CreateShape(&wheel_shape_def);
	_p_wheel_front_right->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_front_right, 0.2f, 0.5f, CL_Colorf::red));
	wheel_joint_def.Initialize(_p_body, _p_wheel_front_right, _p_wheel_front_right->GetWorldCenter());	
	_p_joint_right = (b2RevoluteJoint*)physics_engine.get_world()->
		CreateJoint(&wheel_joint_def);

	// REAR WHEELS
	b2PrismaticJointDef rear_joint_def;
	wheel_shape_def.SetAsBox(0.3f, 0.5f);
	wheel_shape_def.density = 1;
	rear_joint_def.enableLimit = true;
	rear_joint_def.lowerTranslation = rear_joint_def.upperTranslation = 0;

	// LEFT REAR WHEEL
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(-20.0f/10.f, -16.0f/10.f));
	_p_wheel_rear_left = physics_engine.get_world()->CreateBody(&wheel_def);	
	_p_wheel_rear_left->CreateShape(&wheel_shape_def);
	_p_wheel_rear_left->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_rear_left, 0.3f, 0.5f, CL_Colorf::red));		
	rear_joint_def.Initialize(_p_body, _p_wheel_rear_left, _p_wheel_rear_left->GetWorldCenter(),
		b2Vec2(1,0));	
	physics_engine.get_world()->CreateJoint(&rear_joint_def);

	// RIGHT REAR POSITION
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(20.0f/10.f, -16.0f/10.f));
	_p_wheel_rear_right = physics_engine.get_world()->CreateBody(&wheel_def);
	_p_wheel_rear_right->CreateShape(&wheel_shape_def);
	_p_wheel_rear_right->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_rear_right, 0.3f, 0.5f, CL_Colorf::red));	
	rear_joint_def.Initialize(_p_body, _p_wheel_rear_right, _p_wheel_rear_right->GetWorldCenter(),
		b2Vec2(1,0));
	physics_engine.get_world()->CreateJoint(&rear_joint_def);
	
}

/************************************************************************/
/* Set resources                                                        */
/************************************************************************/
void Car::set_resources(CarResources & resources)
{
	my_assert(resources.is_loaded(), "Car resources must be loaded");
	_p_car_resources = & resources;
}

/************************************************************************/
/* Draw                                                                 */
/************************************************************************/
void Car::draw(Screen & screen, float x, float y)
{
	my_assert(_p_car_resources != NULL, "Car Resources must be not null.");

	if(!_p_font)
	{
		_p_font = my_new CL_Font(screen.get_gc(), "Verdana", 20);
	}

	// Set rotations
	CL_Angle car_angle(-_p_body->GetAngle(), cl_radians);
	_p_car_resources->get_body().set_angle(car_angle);
	CL_Angle wheel_angle(-_p_wheel_front_left->GetAngle(), cl_radians);
	_p_car_resources->get_wheel().set_angle(wheel_angle);

	// Draw
	screen.draw(_p_car_resources->get_body(), x, y);

	// Draw wheels
	b2Vec2 wheel_pos_left = _p_body->GetWorldVector(b2Vec2(-17, 11));
	screen.draw(_p_car_resources->get_wheel(), x + wheel_pos_left.x, y - wheel_pos_left.y);
	b2Vec2 wheel_pos_right = _p_body->GetWorldVector(b2Vec2(16, 11));
	screen.draw(_p_car_resources->get_wheel(), x + wheel_pos_right.x, y - wheel_pos_right.y);

	// Debug information
	_p_font->draw_text(screen.get_gc(), 10, 30, CL_StringHelp::int_to_text(
		screen.get_framerate()), CL_Colorf::red);
	
	_p_font->draw_text(screen.get_gc(), 10, 60, CL_StringHelp::float_to_text(
		_p_body->GetLinearVelocity().Length()), CL_Colorf::red);
		
}

/************************************************************************/
/* Draw tire tracks                                                     */
/************************************************************************/
void Car::draw_tire_tracks(Screen & screen, float scroll_x, float scroll_y)
{
	b2Vec2 position = _p_body->GetPosition();
	_tire_tracks_fl.draw(screen, scroll_x, scroll_y, position);
	_tire_tracks_fr.draw(screen, scroll_x, scroll_y, position);
	_tire_tracks_rl.draw(screen, scroll_x, scroll_y, position);
	_tire_tracks_rr.draw(screen, scroll_x, scroll_y, position);
}

/************************************************************************/
/* Update Car                                                           */
/************************************************************************/
void Car::update_physics(float delta_time)
{
	// DELTA TIME
	float time_elapsed = delta_time;
	if(time_elapsed > 0.9f)
		time_elapsed = 0.9f;
	if(time_elapsed < 0)
		time_elapsed = 0;

	// TRACTION
	b2Vec2 ftraction;
	ftraction.y =  _traction - _brake;
	ftraction.x = 0;

	// FORCE
	b2Vec2 force;
	force.y = ftraction.y;
	force.x = ftraction.x;

	// APPLYING FORCE WITH DIFFERENTIAL
	float angle = _p_joint_left->GetJointAngle();
	// RIGHT
	if(angle < 0 && _is_turning)
	{
		_p_wheel_front_left->ApplyForce(_p_wheel_front_left->GetWorldVector(force),
			_p_wheel_front_left->GetWorldCenter());

		_p_wheel_front_right->ApplyForce(_p_wheel_front_right->GetWorldVector(force),
			_p_wheel_front_right->GetWorldCenter());
	}
	// LEFT
	else if(angle > 0 && _is_turning)
	{
		_p_wheel_front_right->ApplyForce(_p_wheel_front_right->GetWorldVector(force),
			_p_wheel_front_right->GetWorldCenter());

		_p_wheel_front_left->ApplyForce(_p_wheel_front_left->GetWorldVector(force),
			_p_wheel_front_left->GetWorldCenter());
	}
	// FORWARD
	else
	{
		_p_body->ApplyForce(2*_p_body->GetWorldVector(force),
			_p_body->GetWorldCenter());
	}

	// TIRE GRIP	
	_kill_orthogonal_velocity(_p_wheel_front_left, time_elapsed, _tire_tracks_fl);
	_kill_orthogonal_velocity(_p_wheel_front_right, time_elapsed, _tire_tracks_fr);
	_kill_orthogonal_velocity(_p_wheel_rear_left, time_elapsed, _tire_tracks_rl);
	_kill_orthogonal_velocity(_p_wheel_rear_right, time_elapsed, _tire_tracks_rr);
	
	// TIRE TRACES
	b2Vec2 pos = _p_body->GetPosition();
	_tire_tracks_fr.update(pos, delta_time);
	_tire_tracks_fl.update(pos, delta_time);
	_tire_tracks_rr.update(pos, delta_time);
	_tire_tracks_rl.update(pos, delta_time);


	// STEERING
	float speed;
	speed = (float)_wheel_rotation.to_radians() - _p_joint_left->GetJointAngle();
	_p_joint_left->SetMotorSpeed(speed * 10.0f);
	speed = (float)_wheel_rotation.to_radians() - _p_joint_right->GetJointAngle();
	_p_joint_right->SetMotorSpeed(speed * 10.0f);
}

/************************************************************************/
/* Kill orthogonal velocity                                             */
/************************************************************************/
void Car::_kill_orthogonal_velocity(b2Body * p_body, float delta_time,
									TireTrackManager & man)
{
	b2Vec2 local_velocity = p_body->GetLocalVector(p_body->GetLinearVelocity());
	if(local_velocity.Length()>30 && delta_time > 0)
	{
		local_velocity.x *= 35.0f * delta_time;
		if(abs(local_velocity.x)>10)
			man.add(TireTrack(p_body->GetPosition(), abs(local_velocity.x)/30.0f));
	}	
	else
	{
		local_velocity.x = 0;
	}
	p_body->SetLinearVelocity(p_body->GetWorldVector(local_velocity));
}

/************************************************************************/
/* Car events (inputs)                                                  */
/************************************************************************/
void Car::events(Screen & screen)
{
	// INPUTS
	const CL_InputDevice & keyboard = screen.get_ic().get_keyboard();
	bool key_left = keyboard.get_keycode(CL_KEY_LEFT);
	bool key_right = keyboard.get_keycode(CL_KEY_RIGHT);
	bool key_up = keyboard.get_keycode(CL_KEY_UP);
	bool key_down = keyboard.get_keycode(CL_KEY_DOWN);
	
	// MANAGING JOYSTICK
	if(screen.get_ic().get_joystick_count()>0)
	{
		const CL_InputDevice & joystick = screen.get_ic().get_joystick();

		key_left = key_left || joystick.get_axis(0)<-SEUIL_SENSIBILITE_JOYSTICK;
		key_right = key_right || joystick.get_axis(0)>SEUIL_SENSIBILITE_JOYSTICK;
		key_up = key_up || joystick.get_keycode(1);
		key_down = key_down || joystick.get_keycode(0);
	}

	// UP
	if(key_up)
	{
		_traction = ENGINE_FORCE;		
	}	
	else
	{
		_traction = 0;			
	}

	// DOWN
	if(key_down)
	{		
		_brake = BRAKE_FORCE;			
	}	
	else
	{		
		_brake = 0;		
	}

	// TURNING
	// LEFT
	if(key_left)
	{
		_wheel_rotation.set_degrees(WHEEL_MAX_ROTATION.to_degrees());
		_is_turning = true;
	}
	else if(key_right)
	{
		_wheel_rotation.set_degrees(-WHEEL_MAX_ROTATION.to_degrees());
		_is_turning = true;
	}
	else
	{
		_wheel_rotation.set_degrees(0);
		_is_turning = false;
	}

}
