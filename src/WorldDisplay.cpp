// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : WorldDisplay.cpp
//  Description : Display world (level, cars, ...)
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "WorldDisplay.h"
#include "Screen.h"
#include "Car.h"
#include "Level.h"

/************************************************************************/
/* Constants                                                            */
/************************************************************************/
static const float SCROLLING_LIMIT = 0.4f;

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
WorldDisplay::WorldDisplay(Screen & screen):
_screen(screen)
{
	_scroll_x = 0;
	_scroll_y = 0;
}

/************************************************************************/
/* Draw                                                                 */
/************************************************************************/
void WorldDisplay::draw()
{
	_compute_scrolling();

	int car_on_screen_x = _p_main_car->get_matrix().GetX() - _scroll_x;
	int car_on_screen_y = - _p_main_car->get_matrix().GetZ() - _scroll_y;

	_screen.clear();
	_p_level->draw(_screen, _scroll_x, _scroll_y);
	_p_main_car->draw(_screen, car_on_screen_x, car_on_screen_y);
	_screen.display();
}

/************************************************************************/
/* Compute scrolling                                                    */
/************************************************************************/
void WorldDisplay::_compute_scrolling()
{
	int width = _screen.get_gc().get_width();
	int height = _screen.get_gc().get_height();	

	if(width != _screen_width)
	{
		int dx = width - _screen_width;
		_scroll_x += dx / 2;
		_screen_width = width;
	}
	if(height != _screen_height)
	{
		int dy = height - _screen_height;
		_scroll_y += dy / 2;
		if(_scroll_y < 0)
		{
			_scroll_y = 0;
		}
		_screen_height = height;
	}


	float car_on_screen_x = _p_main_car->get_matrix().GetX() - _scroll_x;
	float car_on_screen_y = -_p_main_car->get_matrix().GetZ() - _scroll_y;

	if(car_on_screen_x < width * SCROLLING_LIMIT)
	{
		float dx = car_on_screen_x - width * SCROLLING_LIMIT;
		_scroll_x += dx;
	}
	else if(car_on_screen_x > width * (1.0f - SCROLLING_LIMIT))
	{
		float dx = car_on_screen_x - width * (1.0f - SCROLLING_LIMIT);
		_scroll_x += dx;
	}

	if(car_on_screen_y < height * SCROLLING_LIMIT)
	{
		float dy = car_on_screen_y - height * SCROLLING_LIMIT;
		_scroll_y += dy;
	}
	else if(car_on_screen_y > height * (1.0f - SCROLLING_LIMIT))
	{
		float dy = car_on_screen_y - height * (1.0f - SCROLLING_LIMIT);
		_scroll_y += dy;
	}

	if(_scroll_x < 0)
		_scroll_x = 0;
	if(_scroll_y < 0)
		_scroll_y = 0;
	if(_scroll_x + width >=	_p_level->get_nb_cols() * _p_level->get_tiles_width())
	{
		_scroll_x = _p_level->get_nb_cols() * _p_level->get_tiles_width() - width;
	}
	if(_scroll_y + height >= _p_level->get_nb_rows() * _p_level->get_tiles_height())
	{
		_scroll_y = _p_level->get_nb_rows() * _p_level->get_tiles_height() - height;
	}
}