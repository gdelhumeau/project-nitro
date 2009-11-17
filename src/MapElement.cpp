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

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
MapElement::MapElement()
{
}

/************************************************************************/
/* Draw ground                                                          */
/************************************************************************/
void MapElement::draw_ground(Screen & screen, float x, float y)
{
	std::list<MapTile>::iterator it = _ground.begin();
	while(it != _ground.end())
	{
		MapTile tile = *it;
		tile.draw(screen, x, y);
		it++;
	}
}

/************************************************************************/
/* Add ground                                                           */
/************************************************************************/
void MapElement::add_ground(MapTile tile)
{
	_ground.push_back(tile);
}

void MapElement::init_physics(PhysicsEngine & physics_engine, float x, float y,
							  int tile_width, int tile_height)
{
	std::list<MapTile>::iterator it = _ground.begin();
	while(it != _ground.end())
	{
		MapTile tile = *it;
		tile.init_physics(physics_engine, x, y, tile_width, tile_height);
		it++;
	}
}