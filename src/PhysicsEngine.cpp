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

#include <cmath>
#include "PhysicsEngine.h"
#include "PhysicsEngine/Box.h"
#include "Memory.h"
#include "Car.h"
#include "Level.h"
#include "MapElement.h"

/************************************************************************/
/* Constants                                                            */
/************************************************************************/
static const int STREAMING_LIMIT = 5;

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

	_p_level = NULL;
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
void PhysicsEngine::_update(Screen & screen, float delta_time)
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
		_update(*_p_screen, 1/80.0f);
		_update_streaming();
		unsigned int t2 = CL_System::get_time();
	
		int tsleep = tn - (t2 - t1) - 1;
		if(tsleep>0)
		{
			CL_System::sleep(tsleep);
		}		
	}
}

/************************************************************************/
/* Update Streaming                                                     */
/************************************************************************/
void PhysicsEngine::_update_streaming()
{
	my_assert(_p_level != NULL, "Level should not be null");

	// Car position
	b2Vec2 car_pos = _p_car->get_position();
	int car_pos_c = (int) (car_pos.x * 10.f / _p_level->get_tiles_width());
	int car_pos_r = (int) (-car_pos.y * 10.f / _p_level->get_tiles_height());

	// Determining streaming limits
	int min_c = max(car_pos_c - STREAMING_LIMIT, 0);
	int max_c = min(car_pos_c + STREAMING_LIMIT, _p_level->get_nb_cols());

	int min_r = max(car_pos_r - STREAMING_LIMIT, 0);
	int max_r = min(car_pos_r + STREAMING_LIMIT, _p_level->get_nb_rows());

	
	// Delete what can be deleted
	std::list<MapElement*>::iterator it = _init_map_elements.begin();
	while(it != _init_map_elements.end())
	{
		MapElement * p_map_elem = *it;
		if(p_map_elem->get_col() < min_c || p_map_elem->get_col() > max_c ||
			p_map_elem->get_row() < min_r || p_map_elem->get_row() > max_r)
		{
			p_map_elem->term_physics(*this);
			it = _init_map_elements.erase(it);
		}
		else
		{
			it++;
		}
	}

	// Create what should be created
	for(int c = min_c; c<max_c; ++c)
	{
		for(int r=min_r; r<max_r; ++r)
		{
			MapElement & map_elem = _p_level->get_map_tile(c, r);
			if(!map_elem.is_physics_init())
			{
				map_elem.init_physics(*this,
					c*_p_level->get_tiles_width()/10.f, -r*_p_level->get_tiles_height()/10.f,
					_p_level->get_tiles_width(), _p_level->get_tiles_height());
				_init_map_elements.push_back(_p_level->get_map_tile_ptr(c, r));
			}
		}
	}

}

/************************************************************************/
/* Erase box from id                                                    */
/************************************************************************/
void PhysicsEngine::destroy_body(b2Body * p_body)
{
	bool done = false;
	std::vector<Box>::iterator it = _boxes.begin();
	while(it != _boxes.end() && !done)
	{
		Box box = *it;
		if(box.get_body() == p_body)
		{
			it = _boxes.erase(it);
			done = true;
		}
		else
		{
			it++;
		}
	}

	get_world()->DestroyBody(p_body);
}
