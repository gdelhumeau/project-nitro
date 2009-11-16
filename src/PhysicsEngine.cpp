// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : PhysicsEngine.cpp
//  Description : 
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "PhysicsEngine.h"
#include "PhysicsEngine/Box.h"
#include "Memory.h"

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
PhysicsEngine::PhysicsEngine()
{
	b2AABB worldAABB;
	worldAABB.lowerBound.Set(-100000.0f, -100000.0f);
	worldAABB.upperBound.Set(10000.0f, 10000.0f);

	// Define the gravity vector.
	b2Vec2 gravity(0.0f, 0.0f);

	// Do we want to let bodies sleep?
	bool doSleep = false;

	_p_world = my_new b2World(worldAABB, gravity, doSleep);


}

/************************************************************************/
/* Destructor                                                           */
/************************************************************************/
PhysicsEngine::~PhysicsEngine()
{
	my_delete(_p_world);
}

/************************************************************************/
/* Draw                                                                 */
/************************************************************************/
void PhysicsEngine::draw(Screen & screen, float scroll_x, float scroll_y)
{

	for(unsigned int i=0; i<_boxes.size(); ++i)	
	{
		_boxes[i].draw(screen, scroll_x, scroll_y);
	}

}

/************************************************************************/
/* Update                                                               */
/************************************************************************/
void PhysicsEngine::update(Screen & screen)
{
	int32 iterations = 10;
	_p_world->Step(screen.get_time_elapsed(), iterations);
}