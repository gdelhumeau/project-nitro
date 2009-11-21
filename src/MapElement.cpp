// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : MapElement.cpp
//  Description : A map segment
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "MapElement.h"
#include "Screen.h"
#include "MapTile.h"
#include "Memory.h"

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
MapElement::MapElement(int c, int r)
{
	_c = c;
	_r = r;
	_is_physics_init = false;
}

/************************************************************************/
/* Destructor                                                           */
/************************************************************************/
MapElement::~MapElement()
{
	std::list<MapTile*>::iterator it = _ground.begin();
	while(it != _ground.end())
	{
		MapTile * p_map_tile = *it;
		my_delete(p_map_tile);
		it++;
	}

	it = _bridge.begin();
	while(it != _bridge.end())
	{
		MapTile * p_map_tile = *it;
		my_delete(p_map_tile);
		it++;
	}
}

/************************************************************************/
/* Draw ground                                                          */
/************************************************************************/
void MapElement::draw_ground(Screen & screen, float x, float y)
{
	std::list<MapTile*>::iterator it = _ground.begin();
	while(it != _ground.end())
	{
		MapTile * p_tile = *it;
		p_tile->draw(screen, x, y);
		it++;
	}
}

/************************************************************************/
/* Add ground                                                           */
/************************************************************************/
void MapElement::add_ground(MapTile * p_tile)
{
	_ground.push_back(p_tile);
}

void MapElement::init_physics(PhysicsEngine & physics_engine, float x, float y,
							  int tile_width, int tile_height)
{
	std::list<MapTile*>::iterator it = _ground.begin();
	while(it != _ground.end())
	{
		MapTile * p_tile = *it;
		p_tile->init_physics(physics_engine, x, y, tile_width, tile_height);
		it++;
	}
	_is_physics_init = true;
}

/************************************************************************/
/* Term Physics                                                         */
/************************************************************************/
void MapElement::term_physics(PhysicsEngine & physics_engine)
{
	std::list<MapTile*>::iterator it = _ground.begin();
	while(it != _ground.end())
	{
		MapTile * p_tile = *it;
		p_tile->term_physics(physics_engine);
		it++;
	}
	_is_physics_init = false;
}