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
static const float SCROLLING_LIMIT = 0.45f;

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
WorldDisplay::WorldDisplay(Screen & screen):
_screen(screen)
{
	_scroll_x = 0;
	_scroll_y = 0;
	_screen_width = 0;
	_screen_height = 0;
	
// 	for(int x=10; x<800; x+=10)
// 	{
// 		float y = sin( (float)x * b2_pi/180.f) * 100.f + 400;
// 		b2Vec2 newp(x, y);
// 		if(pos.size()>1)
// 		{		
// 			b2Vec2 oldpos = pos[pos.size()-1];
// 			b2Vec2 d = oldpos - newp;
// 			if(d.Length() > 20)
// 				pos.push_back(newp);
// 		}
// 		else
// 		{
// 			pos.push_back(newp);
// 		}
// 	}
}

/************************************************************************/
/* Draw                                                                 */
/************************************************************************/
void WorldDisplay::draw()
{
	_compute_scrolling();

	const b2Vec2 car_position = _p_main_car->get_position();

	float car_on_screen_x = car_position.x * 10 - _scroll_x;
	float car_on_screen_y = -car_position.y * 10 - _scroll_y;

	_screen.clear();
	_p_level->draw(_screen, (float)_scroll_x, (float)_scroll_y);
	_p_main_car->draw_tire_tracks(_screen, (float)_scroll_x, (float)_scroll_y);
	_p_main_car->draw(_screen, (float)car_on_screen_x, (float)car_on_screen_y);
	

// 	float old_angle = 0;
// 	for(int i=1; i<pos.size(); ++i)
// 	{
// 		b2Vec2 oldpos = pos[i-1];
// 		b2Vec2 newpos = pos[i];
// 		b2Vec2 d = newpos - oldpos;
// 	
// 		float rho = d.Length();
// 		float alpha = acos(d.x / rho);
// 		if(abs(newpos.y - (oldpos.y + sin(alpha)* rho))>1)
// 		{
// 			alpha = -alpha;
// 		}
// 
// 		float w = 5;
// 		float cos_old = cosf(old_angle);
// 		float sin_old = sinf(old_angle);
// 		float cos_a = cosf(alpha);
// 		float sin_a = sinf(alpha);
// 
// 		//CL_Draw::texture(_screen.get_gc(), CL_Rectf(oldpos.x, oldpos.y, newpos.x, newpos.y), CL_Colorf::gray40);
// 		CL_Draw::triangle(_screen.get_gc(),
// 			CL_Pointf(oldpos.x, oldpos.y), 
// 			CL_Pointf(newpos.x, newpos.y),
// 			CL_Pointf(oldpos.x+w*cos_old, oldpos.y-w*sin_old),
// 			CL_Colorf::gray30);
// 		CL_Draw::triangle(_screen.get_gc(),
// 			CL_Pointf(oldpos.x+w*cos_old,oldpos.y-w*sin_old), 
// 			CL_Pointf(newpos.x, newpos.y),
// 			CL_Pointf(newpos.x+w*cos_a,newpos.y-w*sin_a),
// 			CL_Colorf::gray30);
// 
// 		old_angle = alpha;
// 
// 
// // 		CL_Draw::line(_screen.get_gc(), oldpos.x, oldpos.y, newpos.x, newpos.y, CL_Colorf::black);
// // 		CL_Draw::line(_screen.get_gc(), oldpos.x, oldpos.y+1, newpos.x, newpos.y+1, CL_Colorf::black);
// // 		CL_Draw::line(_screen.get_gc(), oldpos.x, oldpos.y+2, newpos.x, newpos.y+2, CL_Colorf::black);
// // 		CL_Draw::line(_screen.get_gc(), oldpos.x, oldpos.y+3, newpos.x, newpos.y+3, CL_Colorf::black);
// // 		CL_Draw::line(_screen.get_gc(), oldpos.x, oldpos.y+4, newpos.x, newpos.y+4, CL_Colorf::black);
// 	}
	

}

/************************************************************************/
/* Compute scrolling                                                    */
/************************************************************************/
void WorldDisplay::_compute_scrolling()
{
	_compute_scrolling_if_screen_resized();

	const b2Vec2 car_position = _p_main_car->get_position();

	// Scrolling on X axis
	_compute_scrolling_axis(_screen.get_gc().get_width(), _scroll_x,
		car_position.x * 10 - _scroll_x, _p_level->get_map_width());

	// Scrolling on Y axis (Z for car)
	_compute_scrolling_axis(_screen.get_gc().get_height(), _scroll_y,
		-car_position.y * 10 - _scroll_y, _p_level->get_map_height());
}

/************************************************************************/
/* If the screen has been resized, we have to update scrolling          */
/************************************************************************/
void WorldDisplay::_compute_scrolling_if_screen_resized()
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
		_screen_height = height;
	}
}

/************************************************************************/
/* Compute scrolling on a the desired axis                              */
/************************************************************************/
void WorldDisplay::_compute_scrolling_axis(int screen_size,
										   float & scroll_axis,
										   float car_pos_on_screen,
										   int map_size)
{
	
	if(car_pos_on_screen < screen_size * SCROLLING_LIMIT)
	{
		float d = car_pos_on_screen - screen_size * SCROLLING_LIMIT;
		scroll_axis += d;
	}
	else if(car_pos_on_screen > screen_size * (1.0f - SCROLLING_LIMIT))
	{
		float d = car_pos_on_screen - screen_size * (1.0f - SCROLLING_LIMIT);
		scroll_axis += d;
	}	

	if(scroll_axis < 0)
	{
		scroll_axis = 0;
	}
	else if(scroll_axis + screen_size >=	map_size)
	{
		scroll_axis = (float)map_size - screen_size;
	}
	
}