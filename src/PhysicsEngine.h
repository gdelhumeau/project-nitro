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

#include <Box2D.h>
#include <vector>
#include "Screen.h"
#include "PhysicsEngine/Box.h"

class PhysicsEngine{

public:

	/** Constructor */
	PhysicsEngine();

	/** Destructor */
	~PhysicsEngine();

	/** Draw the physics engine */
	void draw(Screen & screen, float scroll_x, float scroll_y);

	/** Update */
	void update(Screen & screen);

	/** Get world */
	inline b2World * get_world(){ return _p_world; }

	/** Add a box */
	inline void add_box(const Box b){ _boxes.push_back(b); }

private:

	b2World * _p_world;

	std::vector<Box> _boxes;

};

#endif
