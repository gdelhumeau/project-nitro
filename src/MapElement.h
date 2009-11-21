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
	MapElement(int c, int r);

	~MapElement();

	void draw_ground(Screen & screen, float x, float y);

	void add_ground(MapTile * p_tile);

	void init_physics(PhysicsEngine & physics_engine, float x, float y,
		int tile_width, int tile_height);

	void term_physics(PhysicsEngine & physics_engine);

	inline bool is_physics_init() const { return _is_physics_init; }

	inline int get_col() const { return _c; }

	inline int get_row() const { return _r; }

private:
	std::list<MapTile*> _ground;

	std::list<MapTile*> _bridge;

	bool _is_physics_init;

	int _c;

	int _r;

};

#endif