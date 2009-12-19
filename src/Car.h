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

	void init_physics(PhysicsEngine & physics_engine);

	void set_resources(CarResources & resources);

	void draw(Screen & screen, float x, float y);

	void update(float delta_time);

	void events(Screen & screen);

	inline b2Vec2 get_position() const { return _p_body->GetPosition(); }

private:

	CarResources * _p_car_resources;

	CL_Font	* _p_font;
	
	b2Body * _p_body;

	b2Body * _p_wheel_front_left;
	b2Body * _p_wheel_front_right;
	b2Body * _p_wheel_rear_left;
	b2Body * _p_wheel_rear_right;

	b2RevoluteJoint * _p_joint_left;
	b2RevoluteJoint * _p_joint_right;
	
	float _traction;
	float _brake;
	float _grip;

	CL_Angle _wheel_rotation;

	bool _is_turning;


};

#endif
