/// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Car.cpp
//  Description : Car Class
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "Car.h"
#include "Tools.h"
#include "PhysicsEngine/Box.h"
#include "Memory.h"
#include <cmath>

/************************************************************************/
/* Constants                                                            */
/************************************************************************/
static const double PI =         3.1415926535897932f;
static const double DEG_TO_RAD = 0.01745329251994329576923f;
static const double RAD_TO_DEG = 57.29577951308232087679815481f;
static const CL_Angle WHEEL_MAX_ROTATION(25.0f, cl_degrees);
static const double WHEEL_ROTATION_SPEED = 90.0f;
static const double WHEEL_RETOR = 1000.0f;
static const double CAR_ROTATION_SPEED = 0.5f;
static const double MINIMUM_VELOCITY = 35;
static const float SEUIL_SENSIBILITE_JOYSTICK = 0.5f;

static const double AIR_RESISTANCE = 0.42f;
static const double WHEEL_RESISTANCE = 12.6f;
static const double ENGINE_FORCE = 1000;
static const double BRAKE_FORCE = 600.0f;

static const int L = 17; // 27

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
Car::Car():
_brake(0)
{
	_gear = Car::NONE;
	_car_rotation.set_degrees(0);
	_wheel_rotation.set_degrees(0);
// 	_car_matrix.SetIdentity();
// 	_car_matrix.SetPos(400, 0, -300, 1);
// 	_v_velocity.Set(0, 0, 0, 0);
	_velocity = 0;
}

/************************************************************************/
/* Init                                                                 */
/************************************************************************/
void Car::init(PhysicsEngine & physics_engine)
{
	b2BodyDef body_def;
	body_def.position.Set(30, -30);	
	body_def.angle = -b2_pi / 2;
	body_def.angularDamping = 1;
	body_def.linearDamping = 1;
	_p_body = physics_engine.get_world()->CreateBody(&body_def);
	b2PolygonDef shape_def;
	shape_def.SetAsBox(2, 3);
	shape_def.density = 1;
	shape_def.friction = 0.3;
	_p_body->CreateShape(&shape_def);
	_p_body->SetMassFromShapes();
	physics_engine.add_box(Box(_p_body, 2, 3, CL_Colorf::red));

	// LEFT FRONT WHEEL
	b2BodyDef wheel_def;
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(-17.0/10.0, 11.0/10.0));
	wheel_def.angle = -b2_pi / 2;
	_p_wheel_front_left = physics_engine.get_world()->CreateBody(&wheel_def);
	b2PolygonDef wheel_shape_def;	
	wheel_shape_def.SetAsBox(0.2, 0.5);
	wheel_shape_def.density = 1;
	_p_wheel_front_left->CreateShape(&wheel_shape_def);
	_p_wheel_front_left->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_front_left, 0.2, 0.5, CL_Colorf::red));

	b2RevoluteJointDef wheel_joint_def;
	wheel_joint_def.Initialize(_p_body, _p_wheel_front_left, _p_wheel_front_left->GetWorldCenter());	
	wheel_joint_def.enableMotor = true;
	wheel_joint_def.maxMotorTorque = 100;
	wheel_joint_def.enableLimit = true;
	wheel_joint_def.lowerAngle = -WHEEL_MAX_ROTATION.to_radians();
	wheel_joint_def.upperAngle = WHEEL_MAX_ROTATION.to_radians();

	_p_joint_left = (b2RevoluteJoint*)physics_engine.get_world()->
		CreateJoint(&wheel_joint_def);

	// RIGHT FRONT WHEEL
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(16.0/10.0, 11.0/10.0));
	_p_wheel_front_right = physics_engine.get_world()->CreateBody(&wheel_def);
	wheel_shape_def.SetAsBox(0.2, 0.5);
	wheel_shape_def.density = 1;
	_p_wheel_front_right->CreateShape(&wheel_shape_def);
	_p_wheel_front_right->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_front_right, 0.2, 0.5, CL_Colorf::red));

	wheel_joint_def.Initialize(_p_body, _p_wheel_front_right, _p_wheel_front_right->GetWorldCenter());	
	wheel_joint_def.enableMotor = true;
	wheel_joint_def.maxMotorTorque = 100;

	_p_joint_right = (b2RevoluteJoint*)physics_engine.get_world()->
		CreateJoint(&wheel_joint_def);

	// LEFT REAR WHEEL
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(-20.0/10, -16.0/10));
	_p_wheel_rear_left = physics_engine.get_world()->CreateBody(&wheel_def);
	wheel_shape_def.SetAsBox(0.3, 0.5);
	wheel_shape_def.density = 1;
	_p_wheel_rear_left->CreateShape(&wheel_shape_def);
	_p_wheel_rear_left->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_rear_left, 0.3, 0.5, CL_Colorf::red));	
	
	b2PrismaticJointDef rear_joint_def;
	rear_joint_def.Initialize(_p_body, _p_wheel_rear_left, _p_wheel_rear_left->GetWorldCenter(),
		b2Vec2(1,0));
	rear_joint_def.enableLimit = true;
	rear_joint_def.lowerTranslation = rear_joint_def.upperTranslation = 0;
	physics_engine.get_world()->CreateJoint(&rear_joint_def);

	// RIGHT REAR POSITION
	wheel_def.position = _p_body->GetWorldPoint(b2Vec2(20.0/10, -16.0/10));
	_p_wheel_rear_right = physics_engine.get_world()->CreateBody(&wheel_def);
	wheel_shape_def.SetAsBox(0.3, 0.5);
	wheel_shape_def.density = 1;
	_p_wheel_rear_right->CreateShape(&wheel_shape_def);
	_p_wheel_rear_right->SetMassFromShapes();
	physics_engine.add_box(Box(_p_wheel_rear_right, 0.3, 0.5, CL_Colorf::red));	

	rear_joint_def.Initialize(_p_body, _p_wheel_rear_right, _p_wheel_rear_right->GetWorldCenter(),
		b2Vec2(1,0));
	rear_joint_def.enableLimit = true;
	rear_joint_def.lowerTranslation = rear_joint_def.upperTranslation = 0;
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

	// Set rotations
	CL_Angle car_angle(-_p_body->GetAngle(), cl_radians);
	_p_car_resources->get_body().set_angle(car_angle);
	CL_Angle wheel_angle(-_p_body->GetAngle()- _wheel_rotation.to_radians(), cl_radians);
	_p_car_resources->get_wheel().set_angle(wheel_angle);

	// Draw
	screen.draw(_p_car_resources->get_body(), x, y);

	// Draw wheels
	b2Vec2 wheel_pos_left = _p_body->GetWorldVector(b2Vec2(-17, 11));
	screen.draw(_p_car_resources->get_wheel(), x + wheel_pos_left.x, y - wheel_pos_left.y);
	b2Vec2 wheel_pos_right = _p_body->GetWorldVector(b2Vec2(16, 11));
	screen.draw(_p_car_resources->get_wheel(), x + wheel_pos_right.x, y - wheel_pos_right.y);
		
}

void killOrthogonalVelocity(b2Body * p_body, float delta_time)
{
	b2Vec2 local_velocity = p_body->GetLocalVector(p_body->GetLinearVelocity());
	local_velocity.x = 0 ;//*= (delta_time / 4.0);
	p_body->SetLinearVelocity(p_body->GetWorldVector(local_velocity));
}

/************************************************************************/
/* Update Car                                                           */
/************************************************************************/
void Car::update(Screen & screen)
{
	float time_elapsed = screen.get_time_elapsed();

	if(time_elapsed > 1)
		time_elapsed = 1;
	if(time_elapsed < 0)
		time_elapsed = 0;


	b2Vec2 velocity_frame = _p_body->GetLocalVector(_p_body->GetLinearVelocity());
	
	double direction = (_gear==FORWARD) ? 1 : -1;
	
	b2Vec2 ftraction;
	ftraction.y = direction * _traction - _brake;
	ftraction.x = 0;

	b2Vec2 resistance;
	resistance.x = - WHEEL_RESISTANCE * velocity_frame.x - AIR_RESISTANCE * velocity_frame.x * velocity_frame.x;
	resistance.y = - WHEEL_RESISTANCE * velocity_frame.y - AIR_RESISTANCE * velocity_frame.y * velocity_frame.y;

	b2Vec2 force;
	force.y = ftraction.y;// + resistance.y;
	force.x = ftraction.x;// + resistance.x;

	//force.y = 1000000;

	double torque = 0;

	_p_wheel_front_left->ApplyForce(_p_wheel_front_left->GetWorldVector(force), _p_wheel_front_left->GetWorldCenter());
	_p_wheel_front_right->ApplyForce(_p_wheel_front_right->GetWorldVector(force), _p_wheel_front_right->GetWorldCenter());

	killOrthogonalVelocity(_p_wheel_front_left, time_elapsed);
	killOrthogonalVelocity(_p_wheel_front_right, time_elapsed);
	killOrthogonalVelocity(_p_wheel_rear_left, time_elapsed);
	killOrthogonalVelocity(_p_wheel_rear_right, time_elapsed);

	// STEERING
	double speed;
	speed = (double)_wheel_rotation.to_radians() - _p_joint_left->GetJointAngle();
	_p_joint_left->SetMotorSpeed(speed * 10);
	_p_joint_right->SetMotorSpeed(speed * 10);

}

/************************************************************************/
/* Car events (inputs)                                                  */
/************************************************************************/
void Car::events(Screen & screen)
{
	const CL_InputDevice & keyboard = screen.get_ic().get_keyboard();

	bool key_left = keyboard.get_keycode(CL_KEY_LEFT);
	bool key_right = keyboard.get_keycode(CL_KEY_RIGHT);
	bool key_up = keyboard.get_keycode(CL_KEY_UP);
	bool key_down = keyboard.get_keycode(CL_KEY_DOWN);
	
	if(screen.get_ic().get_joystick_count()>0)
	{
		const CL_InputDevice & joystick = screen.get_ic().get_joystick();

		key_left = key_left || joystick.get_axis(0)<-SEUIL_SENSIBILITE_JOYSTICK;
		key_right = key_right || joystick.get_axis(0)>SEUIL_SENSIBILITE_JOYSTICK;
		key_up = key_up || joystick.get_keycode(1);
		key_down = key_down || joystick.get_keycode(0);
	}

	if(keyboard.get_keycode(CL_KEY_RETURN))
	{
		_car_rotation.set_degrees(0);
		_wheel_rotation.set_degrees(0);
		_traction = 0;
		_velocity = 0;
		_brake = 0;
		_gear = FORWARD;
/*		_v_velocity.Set(0, 0, 0, 0);*/
	}

	if(key_up)
	{
		switch(_gear)
		{
		case FORWARD:
			_traction = ENGINE_FORCE;
			break;
		case NONE:
			_traction = ENGINE_FORCE;
			_gear = FORWARD;
			break;
		case BACKWARD:
			_brake = BRAKE_FORCE;
			break;
		}	
	}	
	else
	{
		switch(_gear)
		{
		case FORWARD:
			_traction = 0;
			break;
		case NONE:
			_traction = 0;
			break;
		case BACKWARD:
			_brake = 0;
// 			if(_p_body->GetLinearVelocity().Length() < 0.2)
// 				_gear = NONE;
			break;
		}	
	}

	if(key_down)
	{
		switch(_gear)
		{
		case FORWARD:
			_brake = BRAKE_FORCE;
			break;
		case NONE:
			_traction = ENGINE_FORCE;
			_gear = BACKWARD;
			break;
		case BACKWARD:
			_traction = ENGINE_FORCE;
			break;
		}	
	}	
	else
	{
		switch(_gear)
		{
		case FORWARD:
			_brake = 0;
//  			if(_p_body->GetLinearVelocity().Length() < 0.2)
//  				_gear = NONE;
			break;
		case NONE:
			_brake = 0;
			break;
		case BACKWARD:
			_traction = 0;
			break;
		}	
	}

	double truc = 35;

	if(key_left)
	{
		CL_Angle alpha(WHEEL_ROTATION_SPEED * screen.get_time_elapsed(), cl_degrees);		
		_wheel_rotation += alpha;
		if(_wheel_rotation.to_degrees() > WHEEL_MAX_ROTATION.to_degrees() / _p_body->GetLinearVelocity().Length() * truc)
			_wheel_rotation.set_degrees(WHEEL_MAX_ROTATION.to_degrees() / _p_body->GetLinearVelocity().Length() * truc);		
		_last_turning = LEFT;
	}
	else if(_wheel_rotation.to_degrees() > 0)
	{
		CL_Angle alpha(-WHEEL_RETOR * screen.get_time_elapsed(), cl_degrees);		
		_wheel_rotation += alpha;
		if(_wheel_rotation.to_degrees() < 0)
			_wheel_rotation.set_degrees(0);		
	}

	if(key_right)
	{
		CL_Angle alpha(-WHEEL_ROTATION_SPEED * screen.get_time_elapsed(), cl_degrees);
		_wheel_rotation += alpha;
		if(_wheel_rotation.to_degrees() < -WHEEL_MAX_ROTATION.to_degrees() / _p_body->GetLinearVelocity().Length() * truc)
			_wheel_rotation.set_degrees(-WHEEL_MAX_ROTATION.to_degrees() / _p_body->GetLinearVelocity().Length()* truc);
		_last_turning = RIGHT;
	}
	else if(_wheel_rotation.to_degrees() < 0)
	{
		CL_Angle alpha(WHEEL_RETOR * screen.get_time_elapsed(), cl_degrees);
		_wheel_rotation += alpha;
		if(_wheel_rotation.to_degrees() > 0)
			_wheel_rotation.set_degrees(0);		
	}
}
