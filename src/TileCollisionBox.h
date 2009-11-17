// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : TileCollisionBox.h
//  Description : 
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#ifndef _TILE_COLLISION_BOX_H_
#define _TILE_COLLISION_BOX_H_

#include <ClanLib/core.h>

class TileCollisionBox{

public:
	int x;
	int y;
	int width;
	int height;
	CL_Angle angle;

};

#endif