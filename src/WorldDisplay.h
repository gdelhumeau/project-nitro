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
	WorldDisplay(Screen & screen);

	inline void set_level(Level * p_level){_p_level = p_level;}

	inline void set_main_car(Car * p_main_car){_p_main_car = p_main_car;}

	void draw();

	inline double get_scroll_x() const { return _scroll_x; }

	inline double get_scroll_y() const { return _scroll_y; }

private:
	Screen & _screen;
	Level * _p_level;
//	std::list<Car*>	_cars;
	Car * _p_main_car;
/*	Vector4f _main_car_pos;*/

	double _scroll_x;
	double _scroll_y;

	int _screen_width;
	int _screen_height;

	void _compute_scrolling();

	void _compute_scrolling_if_screen_resized();

	void _compute_scrolling_axis(int screen_size,
		double & scroll_axis,
		double car_pos,
		int map_size);

};

#endif