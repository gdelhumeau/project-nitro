// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : MapTile.cpp
//  Description : 
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "MapTile.h"

void MapTile::init_physics(PhysicsEngine & physics_engine, float x, float y,
						   int tile_width, int tile_height)
{
	if(_p_tile)
	{
		_p_tile->init_physics(physics_engine, x, y, tile_width, tile_height, _angle);
	}
}