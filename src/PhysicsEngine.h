// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : PhysicsEngine.h
//  Description : 
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#ifndef _PHYSICS_ENGINE_H_
#define _PHYSICS_ENGINE_H_

#include <ClanLib/core.h>
#include <Box2D.h>
#include <vector>
#include "Screen.h"
#include "PhysicsEngine/Box.h"

class Car;

class PhysicsEngine : public CL_Runnable{

public:

	/** Constructor */
	PhysicsEngine();

	/** Destructor */
	~PhysicsEngine();

	/** Runnable function */
	void run();

	/** Draw the physics engine */
	void draw(Screen & screen, float scroll_x, float scroll_y);

	/** Update */
	void update(Screen & screen, float delta_time);

	/** Get world */
	inline b2World * get_world(){ return _p_world; }

	/** Add a box */
	inline void add_box(const Box b){ _boxes.push_back(b); }

	inline void set_car(Car * p_car){ _p_car = p_car; }

	inline void set_screen(Screen * p_screen){ _p_screen = p_screen; }

	inline void stop() { _is_thread_running = false; }

private:

	b2World * _p_world;

	Car * _p_car;

	Screen * _p_screen;

	std::vector<Box> _boxes;

	bool _is_thread_running;

};

#endif
