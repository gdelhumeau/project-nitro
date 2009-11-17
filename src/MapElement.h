// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : MapElement.h
//  Description : A map segment
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#ifndef _MAP_ELEMENT_H_
#define _MAP_ELEMENT_H_

#include <list>
#include "PhysicsEngine.h"

class Screen;
class MapTile;

class MapElement{

public:
	MapElement();

	void draw_ground(Screen & screen, float x, float y);

	void add_ground(MapTile tile);

	void init_physics(PhysicsEngine & physics_engine, float x, float y,
		int tile_width, int tile_height);

private:
	std::list<MapTile> _ground;

	std::list<MapTile> _bridge;

};

#endif