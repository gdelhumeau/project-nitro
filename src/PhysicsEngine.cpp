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
#include "Car.h"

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
void PhysicsEngine::update(Screen & screen, float delta_time)
{
	int32 iterations = 10;
	_p_world->Step(delta_time, iterations);
}

/************************************************************************/
/* Run                                                                  */
/************************************************************************/
void PhysicsEngine::run()
{
	static const int tn = 1000 / 80;
	_is_thread_running = true;
	while(_is_thread_running)
	{
		unsigned int t1 = CL_System::get_time();
		//_p_car->events(*_p_screen);	
		_p_car->update_physics(1/80.0f);			
		update(*_p_screen, 1/80.0f);
		unsigned int t2 = CL_System::get_time();
	
		int tsleep = tn - (t2 - t1) - 1;
		if(tsleep>0)
		{
			CL_System::sleep(tsleep);
		}		
	}
}