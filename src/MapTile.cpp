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
		_p_tile->create_physics(physics_engine, _physics_bodies, 
			x, y, tile_width, tile_height, _angle);
	}
}

void MapTile::term_physics(PhysicsEngine & physics_engine)
{
	while(!_physics_bodies.empty())
	{
		b2Body * p_body = _physics_bodies.at(0);
		physics_engine.destroy_body(p_body);
		_physics_bodies.erase(_physics_bodies.begin());
	}
}