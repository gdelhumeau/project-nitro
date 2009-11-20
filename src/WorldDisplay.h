// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : WorldDisplay.h
//  Description : Display world (level, cars, ...)
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#ifndef _WORLD_DISPLAY_H_
#define _WORLD_DISPLAY_H_

/************************************************************************/
/* Includes                                                             */
/************************************************************************/
#include <list>
#include <vector>
#include <Box2D.h>

/************************************************************************/
/* Class used (not included since we just use them with pointers        */
/* to avoid too much .h dependencies)                                   */
/************************************************************************/
class Level;
class Car;
class Screen;

/************************************************************************/
/* Class                                                                */
/************************************************************************/
class WorldDisplay{

public:

	/** Constructor */
	WorldDisplay(Screen & screen);

	/** Set current level */
	inline void set_level(Level * p_level){_p_level = p_level;}

	/** Set main car */
	inline void set_main_car(Car * p_main_car){_p_main_car = p_main_car;}

	/** Draw the world */
	void draw();

	/** Returning scroll x */
	inline float get_scroll_x() const { return _scroll_x; }

	/** Returning scroll y */
	inline float get_scroll_y() const { return _scroll_y; }

private:

	/** Screen output */
	Screen & _screen;

	/** Current level */
	Level * _p_level;

	/** Main car */
	Car * _p_main_car;

	/** Scroll state */
	float _scroll_x;
	float _scroll_y;

	/** Screen size */
	int _screen_width;
	int _screen_height;

	/** Wheel traces */
	std::vector<b2Vec2> pos;

	/** Update scrolling */
	void _compute_scrolling();

	/** Update scrolling when the screen is resized */
	void _compute_scrolling_if_screen_resized();

	/** Update scrolling upon the desired axis */
	void _compute_scrolling_axis(int screen_size,
		float & scroll_axis,
		float car_pos,
		int map_size);

};

#endif
