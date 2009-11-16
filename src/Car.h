// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Car.h
//  Description : Car Class
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#ifndef _CAR_H_
#define _CAR_H_

#include <ClanLib/display.h>
#include <Box2D.h>
#include "Screen.h"
#include "CarResources.h"
#include "PhysicsEngine.h"

class Car{

public:

	Car();

	void init(PhysicsEngine & physics_engine);

	void set_resources(CarResources & resources);

	void draw(Screen & screen, float x, float y);

	void update(Screen & screen);

	void events(Screen & screen);

	inline b2Vec2 get_position() const { return _p_body->GetPosition(); }

private:

	enum Turning{
		LEFT,
		RIGHT
	};

	enum Gear{
		FORWARD,
		BACKWARD,
		NONE
	};

	CarResources * _p_car_resources;
	
	b2Body * _p_body;

	b2Body * _p_wheel_front_left;
	b2Body * _p_wheel_front_right;
	b2Body * _p_wheel_rear_left;
	b2Body * _p_wheel_rear_right;

	b2RevoluteJoint * _p_joint_left;
	b2RevoluteJoint * _p_joint_right;
	


// 	Matrix4f _car_matrix;
// 	
// 	Vector4f _v_velocity;

	double _velocity;
	double _traction;
	double _brake;
	double _grip;

	CL_Angle _car_rotation;
	CL_Angle _wheel_rotation;
	Turning _last_turning;


	Gear _gear;

	void _compute_velocity(float time_elapsed);

	//void _turn(Turning turning, real time_elapsed);

	//void _go_straight(real time_elapsed);


};

#endif
