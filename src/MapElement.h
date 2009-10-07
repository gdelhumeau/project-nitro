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

class Screen;
class MapTile;

class MapElement{

public:
	MapElement();

	void draw_ground(Screen & screen, float x, float y);

	void add_ground(MapTile tile);

private:
	std::list<MapTile> _ground;

	std::list<MapTile> _bridge;

};

#endif